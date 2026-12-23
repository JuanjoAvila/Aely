/* La 344 sobre la 343: cierra el registro, construye public/ con él, mide el peso y pasa las pruebas de versión. Una máquina. */
import { execSync, spawnSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path";
const S = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, SH = { shell: "/bin/bash", stdio: "inherit" }; fs.mkdirSync(S, { recursive: true }); let mal = 0;
const di = l => { console.log(l); fs.appendFileSync(path.join(S, "salida.txt"), l + "\n"); };
const n = (...a) => { const r = spawnSync("node", a, { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, TZ: "Europe/Madrid", GITHUB_REF_NAME: "beta" } }); return { s: r.status, t: r.stdout + r.stderr }; };
execSync("git checkout -q -- public", SH);
let r = n(".github/nube/cierre-registro.mjs", process.cwd(), "scripts/beta-sources.json", path.join(S, "registro.json")); di(r.t); if (r.s) { di("REGISTRO EXIT " + r.s); process.exit(1); }
if (!fs.readFileSync(path.join(S, "registro.json")).equals(fs.readFileSync("scripts/beta-sources.json"))) { r = n(".github/nube/sello.mjs", process.cwd(), path.join(S, "registro.json"), "de prueba"); di("SELLO " + r.s + " " + r.t); if (r.s) mal++; } else di("REGISTRO IGUAL");
execSync("GITHUB_SHA= node scripts/build-app.mjs", SH);
for (const l of execSync("git status --porcelain -uall -- public").toString().split("\n").filter(Boolean)) { const f = l.slice(3), d = path.join(S, "arbol", f); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(f, d); di("CAMBIA " + l); }
r = n(".github/nube/metodos.mjs", process.cwd(), path.join(S, "metodos.json")); di("METODOS " + r.s + " " + r.t);
const F = "tests/presupuesto-rendimiento.test.mjs", a = "const gz = zlib.gzipSync(min, { level: 9 });", t = fs.readFileSync(F, "utf8"); if (t.split(a).length !== 2) throw Error("ancla");
fs.writeFileSync(F, t.replace(a, a + '\nconsole.log("BYTES", min.length, gz.length);')); r = n(F); di("PESO EXIT " + r.s + " " + r.t); if (r.s) mal++; fs.writeFileSync(F, t);
execSync("git checkout -q -B beta", SH);
for (const x of "docs-frescura release-notes-max notas-sin-duplicados relevant-tests ci-reparto-e2e beta-rapida i18n-keys inicio-deps-ajustes budget-notis-deps security gastos-active-bus calendario-subs help-assistant auth-disposal auth-disposal-fit".split(" ")) {
  r = n("tests/" + x + ".test.mjs"); di(x + " EXIT " + r.s); if (r.s) { mal++; console.log(r.t.slice(-3000)); fs.writeFileSync(path.join(S, "rojo-" + x + ".txt"), r.t); } }
fs.copyFileSync(T + "/min.html", "public/index.html"); process.exit(mal ? 1 : 0);
