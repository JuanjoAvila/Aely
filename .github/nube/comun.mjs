// Banco de la primera apertura (i8). Todo inventado.
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
export const RAIZ = process.env.RAIZ || process.cwd();
export const { chromium } = await import(pathToFileURL(path.join(RAIZ, "node_modules/@playwright/test/index.mjs")).href);
export const { nubeFalsa } = await import(pathToFileURL(path.join(RAIZ, "e2e/helpers/nube-falsa.mjs")).href);
export const duerme = (ms) => new Promise((r) => setTimeout(r, ms));
const TIPO = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
export function sirve(dir, cambia) {
  const mem = new Map();
  const lee = (f) => { if (!mem.has(f)) { let b = fs.readFileSync(f); if (cambia && /index\.html$/.test(f)) b = Buffer.from(cambia(b.toString("utf8"))); mem.set(f, { b, etag: '"' + b.length + "-" + fs.statSync(f).mtimeMs + '"' }); } return mem.get(f); };
  const s = http.createServer((q, r) => {
    let u = decodeURIComponent(q.url.split("?")[0]); if (u.endsWith("/")) u += "index.html";
    const f = path.join(dir, u);
    try { const { b, etag } = lee(f), h = { "Content-Type": TIPO[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-cache", ETag: etag };
      if (q.headers["if-none-match"] === etag) { r.writeHead(304, h); return r.end(); }
      r.writeHead(200, { ...h, "Content-Length": b.length }); r.end(b);
    } catch { r.writeHead(404); r.end(); }
  });
  return new Promise((ok) => s.listen(+process.env.PUERTO || 0, "127.0.0.1", () => ok({ url: "http://127.0.0.1:" + s.address().port + "/", cierra: () => s.close() })));
}
const uuid = (i) => `550e8400-e29b-41d4-a716-44665544${String(i).padStart(4, "0")}`;
export const YO = { id: "00000000-0000-4000-8000-000000000001", email: "prueba@example.com", clave: "inventada-1" };
export function cartera(N = 5000, hoy = Date.now()) {
  const D = 864e5, dia = (n) => new Date(hoy - n * D), iso = (d) => d.toISOString(), ymd = (d) => iso(d).slice(0, 10);
  const com = ["Supermercado Uno", "Bar Dos", "Gasolinera Tres", "Tienda Cuatro", "Farmacia Cinco", "Cine Seis", "Panaderia Siete", "Metro Ocho", "Libreria Nueve", "Ropa Diez"];
  const cat = ["super", "bares", "transporte", "compras", "salud", "ocio", "super", "transporte", "compras", "ropa"], ent = ["sabadell", "caixabank", "revolut", "trade_republic"];
  const expenses = [], cloud = [];
  for (let i = 0; i < N; i++) {
    const n = N - i, d = new Date(hoy - (i * 1000 / N) * D - 36e5), sueldo = i % 150 === 60, amount = sueldo ? -2100 : +(((i * 37) % 9000) / 100 + 1.2).toFixed(2);
    const e = { id: uuid(n), date: iso(d), amount, merchant: sueldo ? "Nomina inventada" : com[i % 10] + (i % 4 ? "" : " " + (i % 17)), category: sueldo ? "ingreso" : cat[i % 10], ent: sueldo ? "sabadell" : ent[i % 4], source: "manual" };
    if (i % 9 === 0) e.note = "Concepto inventado " + i;
    expenses.push(e);
    cloud.push({ id: e.id, user_id: YO.id, fecha: e.date, importe: amount, comercio: e.merchant, cat: e.category, nota: e.note || null, source: "manual:" + e.ent, no_card: false, created_at: e.date });
  }
  const [y, m] = ymd(new Date(hoy)).split("-").map(Number), mes = y * 12 + m - 1;
  const hist = (v, paso) => Array.from({ length: 400 }, (_, i) => ({ day: ymd(dia(399 - i)), value: v + i * paso }));
  return { cloud, state: {
    budget: 1400, onboarded: true, tourSeen: true, setupHint: false, _dataVer: 6, _savedAt: hoy - 6e4, _historyOwner: YO.id, settings: { autoPrices: false, theme: "green", lang: "es", budgetCycle: true, globito: true },
    accounts: [["sab", "sabadell", "Cuenta corriente", 3200.5, "diario"], ["cx", "caixabank", "Cuenta comun", 1850, "fijos"], ["rv", "revolut", "Viajes", 420, "diario"], ["ah", "myinvestor", "Ahorro", 12500, "ahorro"], ["cash", "efectivo", "Efectivo", 90, "diario"]]
      .map(([id, ent, name, value, role]) => ({ id, ent, name, value, role, spendFrom: role === "diario" })),
    obAccounts: [["o1", "caixabank", 1800], ["o2", "revolut", 900], ["o3", "sabadell", 5400], ["o4", "trade_republic", 2100]].map(([id, ent, value]) => ({ id, ent, name: "Cuenta de banco " + id, value, cur: "EUR" })),
    accountBalanceHistory: { "acc:sab": hist(2000, 3), "acc:cx": hist(900, 2.4), "acc:ah": hist(8000, 11) },
    history: Array.from({ length: 365 }, (_, i) => ({ d: ymd(dia(364 - i)), v: 90000 + i * 41 })),
    invHistory: Array.from({ length: 365 }, (_, i) => ({ d: ymd(dia(364 - i)), v: 20000 + i * 17 })),
    investments: Array.from({ length: 10 }, (_, i) => ({ id: "i" + i, ent: ["trade_republic", "myinvestor", "degiro"][i % 3], name: "Fondo inventado " + i, value: 1500 + i * 420, cost: 1300 + i * 400 })),
    assets: [{ id: "piso", name: "Piso inventado", kind: "piso", value: 180000 }, { id: "coche", name: "Coche inventado", kind: "coche", value: 12000 }],
    debts: Array.from({ length: 6 }, (_, i) => ({ id: "d" + i, ent: "familia", name: "Deuda inventada " + i, value: [146000, 9800, 1200, 640, 2300, 380][i], original: [180000, 15000, 2400, 900, 4000, 760][i], monthly: [612, 210, 100, 80, 120, 38][i], day: 1 + i * 4, asOf: mes, account: "sab" })),
    fixed: Array.from({ length: 14 }, (_, i) => ({ id: "f" + i, name: ["Luz", "Agua", "Gas", "Internet", "Movil", "Comunidad", "Seguro casa", "Seguro coche", "Gimnasio", "Musica", "Series", "Colegio", "Parking", "Alarma"][i], amount: 12 + i * 7.5, freq: "mes", day: 1 + (i * 2) % 27, account: i % 2 ? "sabadell" : "caixabank" })),
    goals: Array.from({ length: 5 }, (_, i) => ({ id: "g" + i, name: "Meta inventada " + i, emoji: "🎯", target: 1000 * (i + 1), saved: 220 * (i + 1), done: false, createdAt: iso(dia(200 - i * 10)) })),
    flows: [], oneoffs: [], aportaciones: [], shared: [], budgetByMonth: {}, catOverrides: {}, obLabels: {}, verNotes: [], trAnchor: ymd(new Date(hoy)).slice(0, 7), reservaLog: [],
    expenses, lastBackup: ymd(new Date(hoy)),
  } };
}
export const MOVIL = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "es-ES", timezoneId: "Europe/Madrid",
  userAgent: "Mozilla/5.0 (Linux; Android 16; CPH2653) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36" };
/* La red de un movil con buena cobertura: cada peticion tarda, y la espera ocurre FUERA de la pagina. */
export async function red(ctx, nube, version) {
  const n = await nubeFalsa(ctx, nube); n.pedidas = [];
  await ctx.route((u) => /^https?:$/.test(u.protocol) && u.hostname !== "127.0.0.1", async (r) => {
    const u = new URL(r.request().url()); n.pedidas.push(r.request().method() + " " + u.hostname.split(".")[0] + u.pathname);
    await duerme(/app_state/.test(u.pathname) ? 220 : /expenses/.test(u.pathname) ? 260 : 130);
    const h = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    try {
      if (/frankfurter/.test(u.hostname)) return await r.fulfill({ headers: h, json: { amount: 1, base: "EUR", date: "2026-12-21", rates: { USD: 1.08, GBP: 0.86 } } });
      if (/version\.json$/.test(u.pathname)) return await r.fulfill({ headers: h, json: { version } });
      if (/apk\.json$/.test(u.pathname)) return await r.fulfill({ headers: h, json: { versionCode: 1, versionName: "1", url: "https://example.com/x.apk" } });
      return await r.fallback();
    } catch (e) {}
  });
  return n;
}
/* La APK por dentro: sin service worker y con los plugins puestos (contestan vacio). */
export function apk() {
  const oyen = (window.__oyen = {}), hueco = (extra) => new Proxy(Object.assign({ addListener: (k, f) => { (oyen[k] = oyen[k] || []).push(f); return Promise.resolve({ remove() {} }); } }, extra), { get: (t, k) => k === "then" ? undefined : t[k] || (() => Promise.resolve({})) });
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => "android", isPluginAvailable: () => true, Plugins: {
    App: hueco({ getLaunchUrl: () => Promise.resolve(null), getInfo: () => Promise.resolve({ version: "1", build: "999" }) }),
    MiCartera: hueco({ appInfo: () => Promise.resolve({ versionCode: 999, versionName: "9" }) }), CapacitorUpdater: hueco({ getNext: () => Promise.resolve(null) }) } };
}
