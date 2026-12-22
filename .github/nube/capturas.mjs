// Por cada arreglo: se quita SOLO ese, se construye y su prueba tiene que fallar.
import { spawnSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path"; import casos from "./casos.mjs";
const sal = path.resolve(process.argv[2]), tmp = process.env.RUNNER_TEMP, res = {}; let mal = 0;
const c = (a, i) => spawnSync(a[0], a.slice(1), { encoding: "utf8", input: i, timeout: 420000, maxBuffer: 1 << 28 });
for (const [n, parche, orden] of casos) {
  const q = c(["git", "apply", "-R"], parche), b = c(["npm", "run", "build"]), r = c(orden), p = c(["git", "apply"], parche);
  res[n] = "=== " + n + ": quitar " + q.status + ", build " + b.status + ", prueba " + r.status + ", poner " + p.status + "\n" + q.stderr + (b.status ? b.stderr : "") + r.stdout + r.stderr;
  console.log(res[n].slice(0, 6000)); if (q.status || b.status || p.status || r.status === 0 || r.status === null) mal++;
}
fs.mkdirSync(sal, { recursive: true }); for (const n in res) fs.writeFileSync(path.join(sal, "rojo-" + n + ".txt"), res[n]);
process.exit(mal ? 1 : 0);
