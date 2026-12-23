// Sin capturas: solo mide el presupuesto de descarga, que en el PC no se puede (falta esbuild).
import { spawnSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path";
const sal = process.argv[2]; fs.mkdirSync(sal, { recursive: true });
const r = spawnSync("node", ["tests/presupuesto-rendimiento.test.mjs"], { encoding: "utf8" });
fs.writeFileSync(path.join(sal, "presupuesto.txt"), (r.stdout || "") + (r.stderr || "") + "\nexit " + r.status);
console.log(r.stdout, r.stderr); process.exit(r.status || 0);
