/* Bytes del paquete tal como lo mide tests/presupuesto-rendimiento.test.mjs, pero sin redondear a KB. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"), t = fs.readFileSync("tests/presupuesto-rendimiento.test.mjs", "utf8");
const de = '(b / 1024).toFixed(0) + " KB"'; if (!t.includes(de)) throw new Error("cambio la prueba del peso");
fs.writeFileSync("tests/_bytes.test.mjs", t.replace(de, 'b + " B"'));
const r = spawnSync(process.execPath, ["tests/_bytes.test.mjs"], { encoding: "utf8" });
fs.mkdirSync(SAL, { recursive: true }); fs.writeFileSync(path.join(SAL, "bytes.txt"), r.stdout + r.stderr + "\nEXIT " + r.status + "\n"); console.log(r.stdout, r.stderr);
process.exit(r.status);
