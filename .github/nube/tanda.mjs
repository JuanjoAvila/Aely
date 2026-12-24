// Lanza casos A LA VEZ, cada uno con su puerto; con la CPU a 85 % o mas espera. node tanda.mjs <carpeta de salida> <primer puerto> <desde_hasta_modo[_control]> ...
import { spawn } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import { fileURLToPath } from "node:url";
const [SAL, P0, ...cola] = process.argv.slice(2), AQUI = fileURLToPath(new URL(".", import.meta.url)); fs.mkdirSync(SAL, { recursive: true });
const espera = (ms) => new Promise((k) => setTimeout(k, ms)); const cpu = async () => { const f = () => os.cpus().reduce((a, c) => [a[0] + c.times.idle, a[1] + Object.values(c.times).reduce((x, y) => x + y)], [0, 0]); const a = f(); await espera(1200); const b = f(); return 100 - (100 * (b[0] - a[0])) / (b[1] - a[1]); };
await Promise.all(cola.map(async (n, i) => { await espera(i * 1300); while ((await cpu()) >= 85) await espera(4000); const x = n.split("_"), t = Date.now();
  const cod = await new Promise((k) => { const h = spawn(process.execPath, [AQUI + "red.mjs", x[0], x[1], x[2], SAL + "/" + n, String(+P0 + i), x[3] || ""], { windowsHide: true }), f = fs.createWriteStream(SAL + "/" + n + ".txt"); h.stdout.pipe(f); h.stderr.pipe(f); h.on("close", (c, s) => k(c ?? s)); });
  const l = `${n} EXIT ${cod} (${Math.round((Date.now() - t) / 1000)} s)`; console.log(l); fs.appendFileSync(SAL + "/exits.txt", l + "\n"); }));
