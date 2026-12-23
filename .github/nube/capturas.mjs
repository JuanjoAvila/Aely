// Unitarias de scripts/run-tests.mjs en 4 trozos (sin beta-sources, que tarda una hora). Cada rojo se repite en la base 957ccdaf9 para saber si ya venia.
// Al final, el banco de reloj: las cifras de la rama con sus memos llenos contra la base recien abierta, y un mutante que tiene que salir rojo.
import fs from "node:fs"; import path from "node:path"; import { spawnSync, execSync } from "node:child_process";
const S = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, R = process.cwd(), yo = +process.env.SPEC, di = (x) => { console.log(x); fs.appendFileSync(S + "/salida.txt", x + "\n"); };
const env = { ...process.env, TZ: "Europe/Madrid" }; for (const k of ["SPEC", "MODO"]) delete env[k];
const pasos = [...fs.readFileSync("scripts/run-tests.mjs", "utf8").matchAll(/^  \["([\w-]+)", \["node", (.+?)\](?:,.*)?\],?\s*$/gm)].map((m) => [m[1], JSON.parse("[" + m[2] + "]")]).filter(([n]) => n !== "beta-sources");
const mios = pasos.filter((_, i) => i % 4 === yo - 1); di("pasos " + pasos.length + ", aqui " + mios.length);
execSync("npm run build", { stdio: "ignore" });   // las unitarias leen la pagina sin minificar
const corre = (args, cwd) => { const r = spawnSync("node", args, { cwd, env, encoding: "utf8", timeout: 5 * 6e4, maxBuffer: 1e8 }); return { e: r.status ?? "TIEMPO", t: (r.stdout || "") + (r.stderr || "") }; };
const b = T + "/beta"; execSync(`git worktree add --detach ${b} 957ccdaf9`); fs.symlinkSync(R + "/node_modules", b + "/node_modules"); execSync("npm run build", { cwd: b, stdio: "ignore" });
const rojos = []; for (const [n, a] of mios) { const t = Date.now(), r = corre(a, R); if (r.e !== 0) { rojos.push([n, a]); fs.writeFileSync(`${S}/rojo-${n}.txt`, r.t); } di(`${r.e === 0 ? "ok  " : "ROJO"} ${n} EXIT ${r.e} ${Date.now() - t} ms`); }
let mal = 0; for (const [n, a] of rojos) { const r = corre(a, b); if (r.e === 0) mal++; else fs.writeFileSync(`${S}/base-${n}.txt`, r.t); di(`ROJO ${n}: en la base EXIT ${r.e} ${r.e === 0 ? "NUEVO" : "ya venia"}`); }
const reloj = (nueva, n, z) => { const r = corre([".github/nube/reloj.mjs", b, nueva, n, z], R); di(`RELOJ ${z} ${nueva === R ? "rama" : "mutante"} EXIT ${r.e}\n${r.t.slice(0, 3000)}`); return r.e; };
if (yo < 4) { if (reloj(R, "30", ["Europe/Madrid", "Atlantic/Canary", "America/New_York"][yo - 1]) !== 0) mal++; }
else { const m = T + "/mutante"; execSync(`mkdir ${m} && cp -r src scripts package.json ${m}/`); const f = m + "/src/modules/08-motor-bank.js", t = fs.readFileSync(f, "utf8"), x = "if(!c || c.h!==h || "; if (t.split(x).length !== 2) { di("MUTANTE SIN SITIO"); mal++; } else { fs.writeFileSync(f, t.replace(x, "if(!c || ")); if (reloj(m, "10", "Europe/Madrid") !== 1) mal++; } }
di(`TOTAL ${mios.length} rojos ${rojos.length} nuevos o mal ${mal}`); fs.copyFileSync(T + "/min.html", "public/index.html"); process.exit(mal ? 1 : 0);
