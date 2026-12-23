// Control del banco de reloj (i34): la rama y la rama con un fallo metido, el mismo tramo contra la base 957ccdaf9. Sin unitarias.
// En unit2 el mutante dio EXIT 1 por faltarle public/import-hoja.js: aqui solo cuenta si compara y da distintas que NO sean errores.
import fs from "node:fs"; import path from "node:path"; import { spawnSync, execSync } from "node:child_process";
const S = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, R = process.cwd(), di = (x) => { console.log(x); fs.appendFileSync(S + "/salida.txt", x + "\n"); };
const env = { ...process.env, TZ: "Europe/Madrid" }; for (const k of ["SPEC", "MODO"]) delete env[k];
execSync("npm run build", { stdio: "ignore" });
const b = T + "/beta"; execSync(`git worktree add --detach ${b} 957ccdaf9`); fs.symlinkSync(R + "/node_modules", b + "/node_modules"); execSync("npm run build", { cwd: b, stdio: "ignore" });
const m = T + "/mutante"; execSync(`mkdir ${m} && cp -r src scripts public package.json ${m}/`);
const f = m + "/src/modules/08-motor-bank.js", t = fs.readFileSync(f, "utf8"), x = "if(!c || c.h!==h || ";
if (t.split(x).length !== 2) { di("MUTANTE SIN SITIO"); process.exit(1); } fs.writeFileSync(f, t.replace(x, "if(!c || "));
const reloj = (nom, donde) => {
  const t0 = Date.now(), r = spawnSync("node", [".github/nube/reloj.mjs", b, donde, "30", "Europe/Madrid"], { cwd: R, env, encoding: "utf8", timeout: 7 * 6e4, maxBuffer: 1e8 }), s = (r.stdout || "") + (r.stderr || "");
  di(`RELOJ ${nom} EXIT ${r.status ?? "TIEMPO"} ${Date.now() - t0} ms\n${s.slice(0, 6000)}`);
  const n = s.match(/comparadas (\d+) distintas (\d+) por error (\d+)/); return n ? { comp: +n[1], dist: +n[2], err: +n[3], limpio: s.includes("sin poder calcular: ninguna") } : null;
};
const rama = reloj("rama", R), mut = reloj("mutante", m);
const okR = !!rama && rama.limpio && rama.comp > 0 && rama.dist === 0, okM = !!mut && mut.limpio && mut.comp === rama?.comp && mut.dist > 0 && mut.err === 0;
di("RAMA " + (okR ? "OK, 0 distintas" : "MAL") + " " + JSON.stringify(rama)); di("MUTANTE " + (okM ? "DETECTADO" : mut && mut.dist === 0 ? "NO DETECTADO: el banco no sirve" : "SIN RESULTADO") + " " + JSON.stringify(mut));
fs.copyFileSync(T + "/min.html", "public/index.html"); process.exit(okR && okM ? 0 : 1);
