// Peso (tope de gzip) y sintaxis, con public/ ya construido.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
let mal = 0, sal = "";
for (const f of ["scripts/check-syntax.mjs", "tests/presupuesto-rendimiento.test.mjs"]) {
  const r = spawnSync("node", [f], { encoding: "utf8" }); sal += `## ${f} EXIT ${r.status}\n${r.stdout}${r.stderr}\n`; if (r.status) mal = 1;
}
fs.writeFileSync(process.argv[2] + "/peso.txt", sal); console.log(sal); process.exit(mal);
