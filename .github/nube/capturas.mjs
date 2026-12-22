// Un trozo de ocho de beta-sources, como en la CI, con el registro de la junta puesto.
import { spawnSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path";
const sal = path.resolve(process.argv[2]), reg = spawnSync("node", [".github/nube/i34-registro.mjs"], { encoding: "utf8" });
const r = spawnSync("node", ["scripts/run-tests.mjs", "--part", "beta-sources", "--shard", "7/8"], { encoding: "utf8", timeout: 1260000, maxBuffer: 1 << 28 });
const txt = "registro EXIT " + reg.status + " " + reg.stdout + reg.stderr + "\n" + r.stdout + r.stderr + "\nEXIT " + r.status;
fs.mkdirSync(sal, { recursive: true }); fs.writeFileSync(path.join(sal, "salida.txt"), txt); console.log(txt.slice(-60000));
process.exit(reg.status || (r.status === null ? 124 : r.status));
