// Unidad (con la pagina legible) y la prueba nueva contra el codigo de antes, que tiene que fallar.
import fs from "node:fs"; import path from "node:path"; import { execSync, spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"), T = process.env.RUNNER_TEMP; let out = "", mal = 0;
const corre = (n, c, rojo) => { const r = spawnSync("bash", ["-c", "set -o pipefail; " + c + " 2>&1"], { encoding: "utf8", maxBuffer: 1 << 28 });
  out += "\n== " + n + " EXIT " + r.status + "\n" + r.stdout.slice(rojo ? -12000 : -30000); console.log(n, "EXIT", r.status); if ((r.status === 0) === !!rojo) mal = 1; };
fs.copyFileSync("public/index.html", T + "/min-c.html");
corre("build", "npm run build");
for (const f of execSync("grep -lE 'paneles|avisos|01-i18n|04-tab-gastos|10-app-components' tests/*.test.mjs", { encoding: "utf8" }).trim().split("\n")) corre("unidad " + f, "timeout -k 5 240 node " + f);
execSync("git fetch -q origin caf110c855a720cde03666639648bc58dd356012 && git checkout -q caf110c855a720cde03666639648bc58dd356012 -- src scripts/avisos.mjs && npm run build");
corre("ROJO unidad", "node tests/avisos.test.mjs", true);
corre("ROJO e2e", "npx playwright test e2e/avisos.spec.mjs -g 'aprobadas' --project=chromium --workers=2 --retries=0 --output=/tmp/rojo", true);
fs.copyFileSync(T + "/min-c.html", "public/index.html");
fs.mkdirSync(SAL, { recursive: true }); fs.writeFileSync(path.join(SAL, "salida.txt"), out); process.exit(mal);
