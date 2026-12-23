/* Rendimiento, un worker, SIN reconstruir: public/ es la pagina minificada. Detras, con la pagina legible, las cinco
   pruebas que reescriben el texto del HTML al servirlo (sobre la minificada la politica de seguridad no las deja). */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"), T = process.env.RUNNER_TEMP; let mal = 0;
const TEXTO = ["dashboard-memo-profile", "tr-emparejado-rendimiento", "inicio-v42", "inicio-grafica-reservas", "fixtures-news"].map(x => `e2e/${x}.spec.mjs`);
const lista = spawnSync("node", ["scripts/run-tests.mjs", "--part", "e2e-perf", "--list"], { encoding: "utf8", env: { ...process.env, GITHUB_REF_NAME: "beta" } });
const perf = JSON.parse(lista.stdout.match(/\{.*\}/s)[0]).e2e.filter(x => !TEXTO.includes(x));
const corre = (nombre, specs) => { console.log(nombre, specs.length, "ficheros");
  const r = spawnSync("bash", ["-c", `set -o pipefail; npx playwright test ${specs.join(" ")} --project=chromium --workers=1 --retries=0 2>&1 | tee '${T}/${nombre}.txt'`], { stdio: "inherit" });
  console.log(nombre, "EXIT", r.status); if (r.status !== 0) mal = 1; };
if (perf.length < 5) { console.log("lista de rendimiento corta"); process.exit(3); }
corre("minificada", perf);
fs.copyFileSync("public/index.html", T + "/min-e2e.html"); fs.copyFileSync(T + "/legible/index.html", "public/index.html");
corre("legible", TEXTO);
fs.copyFileSync(T + "/min-e2e.html", "public/index.html");
fs.mkdirSync(SAL, { recursive: true }); fs.writeFileSync(path.join(SAL, "salida.txt"), ["minificada", "legible"].map(n => "== " + n + "\n" + fs.readFileSync(`${T}/${n}.txt`, "utf8")).join("\n"));
process.exit(mal);
