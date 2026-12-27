// Arranque de dos betas, alternadas, con un control (la primera contra sí misma). Uso: node mide.mjs <vueltas> <carpeta A> <carpeta B>
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import zlib from "node:zlib";
import { chromium, devices } from "@playwright/test"; import { seedLoggedInDashboard } from "./e2e/fixtures.mjs";
const [N, dA, dB] = [+process.argv[2], process.argv[3], process.argv[4]];
const TIPO = { html: "text/html", js: "text/javascript", css: "text/css", json: "application/json", svg: "image/svg+xml", png: "image/png", woff2: "font/woff2" };
const sirve = (dir, puerto) => new Promise((r) => { const c = new Map(); http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = path.join(dir, p);
  if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  if (!c.has(f)) c.set(f, zlib.gzipSync(fs.readFileSync(f), { level: 6 }));
  s.writeHead(200, { "content-type": TIPO[f.split(".").pop()] || "application/octet-stream", "content-encoding": "gzip", "cache-control": "max-age=600" }); s.end(c.get(f));
}).listen(puerto, "127.0.0.1", r); });
await sirve(dA, 5101); await sirve(dB, 5102); await sirve(dA, 5103);
const V = { "386": 5101, "390": 5102, "386bis": 5103 };
const t0 = Date.now(), gastos = Array.from({ length: 2000 }, (_, i) => ({ id: "x" + i, date: new Date(t0 - i * 18e6).toISOString(), amount: (i % 7) + 1.5, merchant: "Comercio " + (i % 9), category: ["super", "bares", "transporte", "compras", "otros"][i % 5], source: "manual" }));
const b = await chromium.launch(); const R = {};
async function una(v, cuenta) {
  const cx = await b.newContext({ ...devices["Pixel 5"], locale: "es-ES", serviceWorkers: "block" }); const p = await cx.newPage();
  await seedLoggedInDashboard(p, { expenses: gastos });
  await p.addInitScript(() => { const m = () => { if (document.querySelector(".botnav") && !document.getElementById("mc-load")) window.__listo = performance.now(); else requestAnimationFrame(m); }; requestAnimationFrame(m); });
  const s = await cx.newCDPSession(p); await s.send("Performance.enable"); await s.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const guion = async () => (await s.send("Performance.getMetrics")).metrics.find((x) => x.name === "ScriptDuration").value * 1000;
  for (const k of ["frio", "caliente"]) {
    const a = k === "frio" ? 0 : await guion(); await p.goto("http://127.0.0.1:" + V[v] + "/", { waitUntil: "commit" });
    await p.waitForFunction(() => window.__listo, null, { timeout: 90000, polling: 250 });
    const listo = await p.evaluate(() => window.__listo); let g = await guion(); if (g >= a && k !== "frio") g -= a;
    if (cuenta) { (R[v + " " + k] ||= []).push(listo); (R[v + " guion " + k] ||= []).push(g); }
    if (k === "frio") await p.goto("about:blank");
  }
  await cx.close();
}
for (const v in V) await una(v, false);
const L = Object.keys(V); for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) await una(L[(i + j) % 3], true);
await b.close();
const med = (l) => { const o = [...l].sort((x, y) => x - y), n = o.length; return n % 2 ? o[(n - 1) / 2] : (o[n / 2 - 1] + o[n / 2]) / 2; };
// Intervalo del 95 % de la diferencia de medianas, por remuestreo.
const dif = (x, y) => { const m = (l) => med(l.map(() => l[Math.floor(Math.random() * l.length)])), d = Array.from({ length: 2000 }, () => (m(y) / m(x) - 1) * 100).sort((p, q) => p - q); return ((med(y) / med(x) - 1) * 100).toFixed(1) + " % [" + d[50].toFixed(1) + ", " + d[1949].toFixed(1) + "]"; };
for (const k in R) console.log("MED", k, "n=" + R[k].length, "mediana", med(R[k]).toFixed(0), "min", Math.min(...R[k]).toFixed(0), "max", Math.max(...R[k]).toFixed(0));
for (const k of ["frio", "caliente", "guion frio", "guion caliente"]) { console.log("DIF 390/386", k, dif(R["386 " + k], R["390 " + k])); console.log("CONTROL 386bis/386", k, dif(R["386 " + k], R["386bis " + k])); }
console.log("CRUDO " + JSON.stringify(R)); process.exit(0);
