/* ¿La roja de dos-moviles-relojes (a) es de la despensa? Doce pasadas del árbol nuevo y doce de la beta 4736607c5 en la misma máquina. */
import fs from "node:fs"; import path from "node:path"; import { execSync, spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2]), SP = process.env.SPEC, T = process.env.RUNNER_TEMP; fs.mkdirSync(SAL, { recursive: true });
const out = [], di = (s) => { console.log(s); out.push(s); fs.writeFileSync(SAL + "/salida.txt", out.join("\n") + "\n"); };
if (SP.startsWith("beta")) execSync("git checkout -q 4736607c50aa982377d0fb98ad192713830fb79a -- src public e2e tests", { stdio: "inherit" });
const b = spawnSync("node", ["scripts/build-app.mjs"], { encoding: "utf8" }); di(`${SP}: build exit ${b.status} · despAhora ${fs.readFileSync("public/index.html", "utf8").includes("despAhora")}`);
const r = spawnSync("npx", ["playwright", "test", "e2e/dos-moviles-relojes.spec.mjs", "-g", "atrasado", "--repeat-each=12", "--project=chromium", "--workers=2", "--retries=0", "--reporter=list", "--output=" + T + "/pw"], { encoding: "utf8", maxBuffer: 1 << 28, timeout: 15 * 60e3 });
const t = (r.stdout || "") + (r.stderr || ""); di(`exit ${r.status}`); di((t.match(/^\s*(?:[✓✘]|ok|x|-)\s+\d+ .*$|^\s*\d+ (?:passed|failed|did not run).*$|^\s*(?:Error|Expected|Received): ?.*$/gm) || [t.slice(-1500)]).join("\n"));
process.exit(0);
