/* Construye la app como en el PC (modo ocio: allí no se compila), guarda lo que cambia en public/ y pasa las pruebas afectadas. */
import fs from "node:fs"; import path from "node:path"; import { execSync, spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP; fs.mkdirSync(SAL, { recursive: true });
const di = l => { console.log(l); fs.appendFileSync(path.join(SAL, "salida.txt"), l + "\n"); };
for (const f of ["index.html", "sw.js"]) fs.copyFileSync(T + "/legible/" + f, "public/" + f);
const lista = execSync("git status --porcelain -uall -- public").toString().split("\n").filter(Boolean); di("CAMBIA " + lista.join(" | "));
for (const l of lista) { const f = l.slice(3), d = path.join(SAL, "arbol", f); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(f, d); }
execSync("git checkout -q -B beta"); let mal = 0;
for (const x of "inicio-deps-ajustes budget-notis-deps ios-nativa cuotas-deudas despensa recibo-sin-marca-cache dashboard-memo-instrument relevant-tests gastado-paridad docs-frescura check-syntax beta-rapida".split(" ")) {
  const a = x === "check-syntax" ? ["scripts/check-syntax.mjs"] : ["tests/" + x + ".test.mjs"];
  const r = spawnSync("node", a, { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, TZ: "Europe/Madrid", GITHUB_REF_NAME: "beta" } });
  di(x + " EXIT " + r.status); if (r.status !== 0) { mal++; console.log((r.stdout + r.stderr).slice(-3000)); fs.writeFileSync(path.join(SAL, "rojo-" + x + ".txt"), r.stdout + r.stderr); } }
fs.copyFileSync(T + "/min.html", "public/index.html"); process.exit(mal ? 1 : 0);
