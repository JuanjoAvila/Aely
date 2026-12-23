// Reloj aparte de la maquina: un hilo que solo cuenta. Si se para a la vez que el fotograma, el parado es el equipo y no la app.
import fs from "node:fs"; import { parentPort } from "node:worker_threads";
const cpu = () => { try { const v = fs.readFileSync("/proc/stat", "utf8").split("\n")[0].trim().split(/\s+/).slice(1).map(Number); return { total: v.slice(0, 8).reduce((a, b) => a + b, 0), libre: v[3] + v[4], robado: v[7] }; } catch { return { total: 0, libre: 0, robado: 0 }; } };
let antes = Date.now(), l = [], c0 = cpu(), k = 0;
setInterval(() => { const t = Date.now(), d = t - antes; if (d > 60) l.push({ t: antes, para: d }); antes = t;
  if (++k % 5 === 0) { const c = cpu(); l.push({ t, total: c.total - c0.total, libre: c.libre - c0.libre, robado: c.robado - c0.robado }); c0 = c; } }, 10);
parentPort.on("message", () => { parentPort.postMessage(l); l = []; });
