/* Las pruebas de Node de la 339 (asociadas, las de la 338 y paquete fijo), sobre la pagina legible. SPEC = trozo k/n. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process"; import { pathToFileURL } from "node:url";
const SAL = path.resolve(process.argv[2] || "test-results"); fs.mkdirSync(SAL, { recursive: true });
const [k, n] = process.env.SPEC.split("/").map(Number), T = process.env.RUNNER_TEMP;
const apunta = l => { console.log(l); fs.appendFileSync(path.join(SAL, "salida.txt"), l + "\n"); };
fs.copyFileSync(T + "/legible/index.html", "public/index.html");
const txt = fs.readFileSync("scripts/run-tests.mjs", "utf8"), m = await import(pathToFileURL(path.resolve("scripts/beta-rapida.mjs")).href);
const de = v => JSON.parse(fs.readFileSync("pruebas-beta/" + v + ".json", "utf8")).node;
const noms = ["auth-disposal","auth-disposal-fit","beta-source-parse","relevant-tests","docs-frescura"];
const cmd = x => { const r = txt.match(new RegExp('\\["' + x + '",\\s*\\["node",\\s*([^\\]]+)\\]')); if (r) return JSON.parse("[" + r[1] + "]"); const f = "tests/" + x + ".test.mjs"; return fs.existsSync(f) ? [f] : null; };
const mal = []; let hechas = 0;
for (const x of noms.filter((_, i) => i % n === k - 1)) { const a = cmd(x); hechas++;
  if (!a) { mal.push(x); apunta(x + " NO EXISTE"); continue; }
  const r = spawnSync("node", a, { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, TZ: "Europe/Madrid", GITHUB_REF_NAME: "beta" } });
  apunta(x + " EXIT " + r.status); if (r.status !== 0) { mal.push(x); fs.writeFileSync(path.join(SAL, "rojo-" + x + ".txt"), r.stdout + r.stderr); console.log((r.stdout + r.stderr).slice(-3000)); } }
fs.copyFileSync(T + "/min.html", "public/index.html");
apunta("NODE " + k + "/" + n + ": " + hechas + " de " + noms.length + " ficheros; rojos: " + (mal.join(",") || "ninguno")); process.exit(mal.length ? 1 : 0);
