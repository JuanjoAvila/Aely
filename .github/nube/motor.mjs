import fs from "node:fs"; import path from "node:path"; import vm from "node:vm"; import mod from "node:module";
import { fileURLToPath } from "node:url"; import os from "node:os";
process.env.TZ = "Europe/Madrid";
// Todo guion que cargue este arnes corre en prioridad baja: el PC es de su dueno, no de la auditoria.
try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) {}
export const AQUI = path.dirname(fileURLToPath(import.meta.url));
const nada = () => {};
// Navegador de mentira: cualquier propiedad o llamada devuelve otro doble, sin pantalla ni red.
const doble = () => new Proxy(function () {}, {
  get: (t, k) => k === Symbol.toPrimitive ? () => "" : k === Symbol.iterator ? function* () {} : (k === "then" || k === "length") ? undefined : doble(),
  apply: () => doble(), construct: () => doble(), set: () => true, has: () => true });
function relojDe(ms0) {
  const r = { T: ms0 };
  class Reloj extends Date {
    constructor(...a) { if (a.length) super(...a); else super(r.T); }
    static now() { return r.T; }
  }
  r.Date = Reloj;
  return r;
}
const aMs = v => typeof v === "number" ? v : Date.parse(v);

/** Carga la app de una copia. `ahora` = ISO o ms. Devuelve el contexto con TODAS las funciones de verdad. */
export function cargar(copia, ahora) {
  const raiz = path.isAbsolute(copia)?copia:path.join(AQUI, copia), dir = path.join(raiz, "src/modules");
  const r = relojDe(aMs(ahora || "2026-12-22T11:00:00Z"));
  const almacen = {};
  const ls = { getItem: k => k in almacen ? almacen[k] : null, setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }, key: () => null, length: 0 };
  const ctx = vm.createContext({ Date: r.Date, console: { log: nada, warn: nada, error: nada, info: nada, debug: nada },
    setTimeout: () => 0, clearTimeout: nada, setInterval: () => 0, clearInterval: nada, requestAnimationFrame: () => 0, cancelAnimationFrame: nada, queueMicrotask: nada,
    performance: { now: () => 0 }, crypto: globalThis.crypto, TextEncoder, TextDecoder, URL, URLSearchParams, AbortController, fetch: () => new Promise(nada),
    localStorage: ls, sessionStorage: ls, navigator: { language: "es-ES", userAgent: "node", onLine: true },
    location: { href: "https://x.invalid/", search: "", hash: "", pathname: "/", origin: "https://x.invalid" },
    document: doble(), React: doble(), ReactDOM: doble(), addEventListener: nada, removeEventListener: nada, dispatchEvent: nada,
    matchMedia: () => ({ matches: false, addEventListener: nada, addListener: nada }) });
  ctx.window = ctx; ctx.self = ctx;
  const orden = JSON.parse(fs.readFileSync(path.join(raiz, "src/build-order.json"), "utf8")).filter(f => !/^(11|12)-/.test(f));
  const avisos = [];
  for (const f of orden) {
    try { vm.runInContext(fs.readFileSync(path.join(dir, f), "utf8"), ctx, { filename: copia + "/" + f }); }
    catch (e) { avisos.push(f + ": " + String(e && e.message).slice(0, 120)); }
  }
  // El total de Inicio vive dentro de App (11-app-main.js): se ejecuta SU texto, no una copia.
  const app = fs.readFileSync(path.join(dir, "11-app-main.js"), "utf8");
  const fin = app.indexOf("const netWorth=activos-debtTotal;"), ini = app.lastIndexOf("const ins=insumosSaldoGasto(state);", fin);
  if (ini < 0 || fin < 0) throw new Error("No encuentro el bloque de totals en 11-app-main.js de " + copia);
  const totales = vm.runInContext("(function(state){" + app.slice(ini, fin) + "const netWorth=activos-debtTotal;" +
    "return {liquid,obLiquid,invested,assetsTotal,debtTotal,netWorth,paidNetByBank,spentByBank,injTR,roundupThisMonth,monthlyInvestThisMonth,thisMonthSpent,curMonth,curYear,today," +
    "sinLeer:(typeof saldosSinLeer==='function'?saldosSinLeer(state):null),ningunSaldo:(typeof ningunSaldoLeido==='function'?ningunSaldoLeido(state):null)};})", ctx, { filename: copia + "/totals" });
  const J = vm.runInContext("JSON", ctx);
  return { copia, ctx, avisos, totales, de: o => J.parse(JSON.stringify(o)), val: expr => vm.runInContext(expr, ctx),
    pon(v) { r.T = aMs(v); return r.T; }, ahora: () => r.T };
}

/** Ejecuta `fn` con la zona horaria del proceso cambiada (el servidor de produccion corre en UTC). */
export function enZona(tz, fn) {
  const antes = process.env.TZ; process.env.TZ = tz;
  try { return fn(); } finally { process.env.TZ = antes; }
}

/** Carga presupuesto.ts + widget.ts de una copia del servidor (por defecto la DESPLEGADA, srv). */
export function servidor(copia = "srv", ahora) {
  const base = path.join(AQUI, copia, "supabase/functions");
  const r = relojDe(aMs(ahora || "2026-12-22T11:00:00Z"));
  const ctx = vm.createContext({ Date: r.Date, console: { log: nada, warn: nada, error: nada }, setTimeout, clearTimeout });
  for (const f of ["_shared/presupuesto.ts", "ingest/widget.ts"]) {
    let js = mod.stripTypeScriptTypes(fs.readFileSync(path.join(base, f), "utf8"));
    js = js.replace(/^import\s[\s\S]*?from\s+"[^"]+";\s*$/gm, "").replace(/^export\s+(?=(async\s+)?function|const|let|var|class)/gm, "");
    vm.runInContext(js, ctx, { filename: copia + "/" + f });
  }
  const api = vm.runInContext("({widgetSnapshot,widgetStart,statsDelMes,inicioDeMesMs,filasComoLaApp,claveComoLaApp,reservadoDeudas,reservadoDesde,bancosDeGastoDiario})", ctx);
  // Toda llamada al servidor corre en UTC, que es donde corre de verdad.
  const enUtc = {};
  for (const k of Object.keys(api)) enUtc[k] = (...a) => enZona("UTC", () => api[k](...a));
  return Object.assign(enUtc, { copia, ctx, pon(v) { r.T = aMs(v); return r.T; } });
}

/** Azar con semilla (mulberry32, periodo 2^32). El LCG de los arneses viejos, `(s*1103515245+12345)&0x7fffffff`,
 *  pierde precision en JS (el producto pasa de 2^53) y cae en un bucle de unas 10.000 tiradas: las «miles de
 *  carteras» eran las mismas ~150 repetidas (22/12/2026, se ve con p-azar-viejo-repite.mjs). */
export function azar(semilla) {
  let a = (Number(semilla) || 1) >>> 0;
  const u = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { u, n: k => Math.floor(u() * k), de: a => a[Math.floor(u() * a.length)], si: p => u() < p,
    eur: (lo, hi) => Math.round((lo + u() * (hi - lo)) * 100) / 100 };
}
export const c2 = v => v == null ? null : Math.round(Number(v) * 100);
