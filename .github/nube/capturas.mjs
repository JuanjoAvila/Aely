// Unitarias de scripts/run-tests.mjs en 4 trozos (sin beta-sources, que tarda una hora). Cada rojo se repite en la beta (HEAD^) para saber si ya venia.
import fs from "node:fs"; import path from "node:path"; import { spawnSync, execSync } from "node:child_process";
const S = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, R = process.cwd(), yo = +process.env.SPEC, di = (x) => { console.log(x); fs.appendFileSync(S + "/salida.txt", x + "\n"); };
const env = { ...process.env, TZ: "Europe/Madrid" }; for (const k of ["SPEC", "MODO"]) delete env[k];
const pasos = [...fs.readFileSync("scripts/run-tests.mjs", "utf8").matchAll(/^  \["([\w-]+)", \["node", (.+?)\](?:,.*)?\],?\s*$/gm)].map((m) => [m[1], JSON.parse("[" + m[2] + "]")]).filter(([n]) => n !== "beta-sources");
const mios = pasos.filter((_, i) => i % 4 === yo - 1); di("pasos " + pasos.length + ", aqui " + mios.length);
execSync("npm run build", { stdio: "ignore" });   // las unitarias leen la pagina sin minificar
const corre = (args, cwd) => { const r = spawnSync("node", args, { cwd, env, encoding: "utf8", timeout: 5 * 6e4, maxBuffer: 1e8 }); return { e: r.status ?? "TIEMPO", t: (r.stdout || "") + (r.stderr || "") }; };
const rojos = []; for (const [n, a] of mios) { const t = Date.now(), r = corre(a, R); if (r.e !== 0) { rojos.push([n, a]); fs.writeFileSync(`${S}/rojo-${n}.txt`, r.t); } di(`${r.e === 0 ? "ok  " : "ROJO"} ${n} EXIT ${r.e} ${Date.now() - t} ms`); }
let mal = 0; if (rojos.length) { const b = T + "/beta"; execSync(`git worktree add --detach ${b} HEAD^`); fs.symlinkSync(R + "/node_modules", b + "/node_modules"); execSync("npm run build", { cwd: b, stdio: "ignore" });
  for (const [n, a] of rojos) { const r = corre(a, b); if (r.e === 0) mal++; di(`ROJO ${n}: en la beta EXIT ${r.e} ${r.e === 0 ? "NUEVO" : "ya venia"}`); } }
di(`TOTAL ${mios.length} rojos ${rojos.length} nuevos ${mal}`); fs.copyFileSync(T + "/min.html", "public/index.html"); process.exit(mal ? 1 : 0);
