/* 342: unitarias que el PC no puede correr ahora, sobre la página legible (como en la CI) y no sobre la minificada. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const S = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP; let e = 0, t = "";
fs.copyFileSync(T + "/legible/index.html", "public/index.html"); fs.copyFileSync(T + "/legible/sw.js", "public/sw.js");
for (const n of ["auth-disposal-fit", "auth-disposal", "security", "calendario-subs", "nueva-contrasena", "relevant-tests", "docs-frescura", "release-notes-max", "presupuesto-rendimiento"]) {
  const r = spawnSync("node", [`tests/${n}.test.mjs`], { encoding: "utf8", maxBuffer: 1 << 28 }); t += `== ${n} EXIT ${r.status}\n${(r.stdout + r.stderr).slice(-3000)}\n`; if (r.status !== 0) e = 1; console.log(n, r.status);
}
fs.writeFileSync(path.join(S, "salida.txt"), t); console.log(t); fs.copyFileSync(T + "/min.html", "public/index.html"); process.exit(e);
