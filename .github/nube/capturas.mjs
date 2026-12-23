/* Orden 130.4: el trozo «perf 2/2» de la CI en la rama y en la 337, a la vez. «min»: página minificada (como la tirada 51364660060).
   «legible»: página tal cual sale de npm run build, que es la que prueba la CI de beta. No toca ningún tope ni ninguna prueba. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, [QUE, COMO] = process.env.SPEC.split(" "); fs.mkdirSync(SAL, { recursive: true });
const corre = (c, a, o = {}) => spawnSync(c, a, { encoding: "utf8", maxBuffer: 1 << 28, ...o });
const ok = r => { if (r.status) { console.log(r.stdout.slice(-1500), r.stderr.slice(-1500)); process.exit(5); } };
let D = process.cwd();
if (QUE === "v337") {
  D = T + "/b337"; ok(corre("git", ["worktree", "add", "--detach", D, "eafaae5f9"])); fs.symlinkSync(path.resolve("node_modules"), D + "/node_modules");
  ok(corre("npm", ["run", "build"], { cwd: D }));
  if (COMO === "min") for (const f of ["minify-html", "csp-sellar"]) ok(corre("node", [`scripts/${f}.mjs`], { cwd: D }));
} else if (COMO === "legible") for (const f of ["index.html", "sw.js"]) { fs.copyFileSync("public/" + f, T + "/guarda-" + f); fs.copyFileSync(T + "/legible/" + f, "public/" + f); }
const e2e = JSON.parse(corre("node", ["scripts/run-tests.mjs", "--part", "e2e-perf", "--shard", "2/2", "--list"], { cwd: D }).stdout.trim().split("\n").pop()).e2e;
const r = corre("npx", ["playwright", "test", ...e2e, "--project=chromium", "--workers=1", "--retries=0"], { cwd: D, env: { ...process.env, MC_E2E_OUTPUT_DIR: T + "/o" } });
const s = `PERF 2/2 ${QUE} ${COMO}: ${e2e.length} ficheros, ${fs.statSync(D + "/public/index.html").size} B, EXIT ${r.status} · ${(r.stdout.match(/^\s+\d+ (passed|failed|skipped|did not run).*$/gm) || []).join(" ")}\n${e2e.join(" ")}\n${(r.stdout.match(/^\s+✘.*$/gm) || []).join("\n")}`;
console.log(s); fs.writeFileSync(SAL + "/salida.txt", s + "\n\n" + r.stdout.slice(-60000));
if (QUE === "rama" && COMO === "legible") for (const f of ["index.html", "sw.js"]) fs.copyFileSync(T + "/guarda-" + f, "public/" + f);
process.exit(r.status);
