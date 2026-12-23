/* PESO 3 (ayuda + informe): unitarias, trozo retardado en la candidata y en la 337, y paquete sin red coherente. SPEC = lote. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync, execSync } from "node:child_process";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, L = process.env.SPEC; fs.mkdirSync(SAL, { recursive: true });
const corre = (q, cmd, args, env = {}) => { const t0 = Date.now(), r = spawnSync(cmd, args, { env: { ...process.env, ...env }, encoding: "utf8", maxBuffer: 1e9 });
  fs.mkdirSync(SAL, { recursive: true }); fs.writeFileSync(path.join(SAL, q + ".txt"), r.stdout + r.stderr + "\nEXIT " + r.status); const l = `${q} EXIT ${r.status} ${Math.round((Date.now() - t0) / 1000)}s`; console.log(l); fs.appendFileSync(path.join(SAL, "resumen.txt"), l + "\n"); return r.status ? 1 : 0; };
console.log("src", execSync("git rev-parse HEAD:src").toString().trim()); let mal = 0;
if (L === "unit") {
  for (const f of ["index.html", "sw.js"]) fs.copyFileSync(T + "/legible/" + f, "public/" + f);
  mal += corre("syntax", "npm", ["run", "-s", "test:syntax"]);
  const re = /ayuda\.js|informe\.js|shareMonthReport|informeMes|monthBudgetStats|trozoToque|15-import-hoja|proyeccion\.js|16-help-assistant|06-sync-brokers|HelpAssistant|Projection\b|src\/lazy|HelpHost|PuertaTrozo/;
  for (const f of fs.readdirSync("tests").filter((f) => /\.test\.mjs$/.test(f) && !/^beta-sources/.test(f) && (/^(i18n|security|presupuesto-rendimiento|relevant|sw-|csp|seg-e2-h|web-vieja|aely-logo|puerta-trozo)/.test(f) || re.test(fs.readFileSync("tests/" + f, "utf8"))))) mal += corre(f.replace(".test.mjs", ""), "node", ["--test", "tests/" + f]);
} else if (L === "sw") {
  // Los dos paquetes por el mismo camino que deploy.yml. Rama temporal: su padre es la beta, así que la 337 se lee por su sha.
  fs.copyFileSync(".github/nube/coherencia.mjs", "e2e/zz-coherencia.spec.mjs"); let falta = 0;
  for (const [ref, dir, v] of [["eafaae5f9", ".pkg/a", "4.26.337"], ["eafaae5f9", ".pkg/a2", "4.26.338"], ["HEAD", ".pkg/b", "4.26.339"]]) falta += corre("paquete-" + v, "bash", ["-c", `set -e; mkdir -p ${dir}; git archive ${ref} src scripts public package.json VERSION | tar -x -C ${dir}; ${dir === ".pkg/a2" ? "git show HEAD:public/sw.js > .pkg/a2/public/sw.js; " : ""}cd ${dir}; node scripts/build-app.mjs; MC_STAMP_VERSION=${v} node scripts/stamp-version.mjs; node scripts/minify-html.mjs; node scripts/csp-sellar.mjs`]);
  // a2 = la 337 con el sw.js nuevo: el salto siguiente, cuando ya mande el worker de esta rama.
  mal += falta; if (!falta) for (const [SALTO, a] of [["real", "a"], ["siguiente", "a2"]]) mal += corre("coherencia-" + SALTO, "npx", ["playwright", "test", "e2e/zz-coherencia.spec.mjs", "--project=chromium", "--workers=2", "--retries=0"], { SALTO, PKG_A: `.pkg/${a}/public`, PKG_B: ".pkg/b/public", MC_E2E_OUTPUT_DIR: T + "/pw-" + SALTO, MC_E2E_REPORT: SAL + "/pw-" + SALTO + ".json" });
} else {
  if (L === "ret337") { execSync("git checkout eafaae5f9 -- src scripts public e2e && npm run build && node scripts/minify-html.mjs", { stdio: "inherit" }); }
  const base = fs.readFileSync("e2e/otra-cuenta.spec.mjs", "utf8").split("const sinSubir")[0];
  fs.writeFileSync("e2e/zz-retardo.spec.mjs", base + "\n" + fs.readFileSync(".github/nube/retardo.mjs", "utf8"));
  mal += corre("retardo", "npx", ["playwright", "test", "e2e/zz-retardo.spec.mjs", "--project=chromium", "--workers=2", "--retries=0"], { CUAL: L, MC_E2E_OUTPUT_DIR: T + "/pw", MC_E2E_REPORT: SAL + "/pw.json" });
}
fs.copyFileSync(T + "/min.html", "public/index.html"); process.exit(mal ? 1 : 0);
