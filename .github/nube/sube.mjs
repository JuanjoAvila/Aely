import { test, expect } from "@playwright/test";
import { dismissNews } from "./fixtures.mjs";
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
import { sellarCsp } from "../scripts/csp-sellar.mjs";
import { nube, filas, dif, vaciadas, copia, LISTAS } from "../.github/nube/nubefalsa.mjs";
const T = process.env.RUNNER_TEMP, SAL = process.env.SALIDA;
const R = { p330: T + "/p330/public", esta: path.resolve("public") };
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
async function servidor(v, raiz) {
  const s = { v, raiz, corta: () => false, dadas: [], cortadas: [], urls: [] };
  const srv = http.createServer((req, res) => {
    let ruta = decodeURIComponent(new URL(req.url, "http://x").pathname); if (ruta.endsWith("/")) ruta += "index.html";
    if (ruta === "/__ls.html") { res.writeHead(200, { "content-type": "text/html", "cache-control": "no-store" }); res.end("<!doctype html><title>ls</title>"); return; }
    if (s.corta(ruta)) { s.cortadas.push(ruta); req.socket.destroy(); return; }
    const f = path.join(s.raiz, ruta);
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
    let c = fs.readFileSync(f);
    if (ruta === "/sw.js" || ruta === "/index.html") {
      c = c.toString("utf8").replace(/const VERSION ?= ?"[^"]+";/, `const VERSION = "${s.v}-2026-12-24-abc123def";`).replace(/APP_VERSION: ?"[^"]*"/, `APP_VERSION: "${s.v}"`);
      if (ruta === "/index.html") c = sellarCsp(c).html;
    }
    s.dadas.push(ruta); s.urls.push(new URL(req.url, "http://x").pathname); res.writeHead(200, { "content-type": TIPOS[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" }); res.end(c);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  s.url = `http://127.0.0.1:${srv.address().port}/`; s.cierra = () => { srv.closeAllConnections(); return new Promise((ok) => srv.close(ok)); };
  return s;
}
const duerme = (ms) => new Promise((ok) => setTimeout(ok, ms));
const linea = (e) => String(e && e.message || e).replace(/\u001b\[[0-9;]*m/g, "").split("\n")[0].slice(0, 160);
const sha = (b) => crypto.createHash("sha1").update(b).digest("hex");
// ---- Datos, todos inventados ----
const YO = "22222222-2222-4222-8222-222222222222", OTRA = "33333333-3333-4333-8333-333333333333", HID = "44444444-4444-4444-8444-444444444444";
const uu = (n) => "55555555-5555-4555-8555-" + String(n).padStart(12, "0"), DIA = 864e5, AH = Date.now(), dias = (n) => new Date(AH - n * DIA).toISOString().slice(0, 10) + "T12:00:00Z";
const GAS = [];
for (let i = 0; i < 12; i++) GAS.push({ id: uu(i), date: dias(i * 2 + 1), amount: 5 + i, merchant: "Sintetico " + i, category: "super", ent: "sabadell", source: "manual" });
["Musica Ejemplo", "Series Ejemplo", "Nube Ejemplo"].forEach((m, j) => { for (let k = 0; k < 5; k++) GAS.push({ id: uu(100 + j * 10 + k), date: dias(4 + j * 3 + k * 30), amount: 7.99 + j, merchant: m, category: "suscripciones", ent: "sabadell", source: "manual" }); });
const REC = (id, name, amount, day, category) => ({ id, name, amount, freq: "mes", day, account: "sabadell", category });
const GRUPO = (id, name, n) => ({ id, name, emoji: "🧳", people: ["Yo", "Ana"], expenses: Array.from({ length: n }, (_, i) => ({ id: id + "-e" + i, desc: "Gasto " + i, amount: 20 + i, payer: i % 2 ? "Ana" : "Yo", parts: ["Yo", "Ana"], date: dias(3 + i) })) });
const VIAJE = { ...GRUPO("g-viaje", "Viaje sintetico", 3), viaje: { desde: dias(9).slice(0, 10), hasta: dias(2).slice(0, 10), yo: "Yo", pagos: [{ id: "pg1", de: "Ana", a: "Yo", amount: 10, date: dias(2) }, { id: "pg2", de: "Yo", a: "Ana", amount: 4, date: dias(1) }], descartados: [], cerrado: null } };
const E0 = { fx: 1, budget: 500, monthStartNet: 3000,
  accounts: [{ id: "x", name: "Cuenta X", ent: "sabadell", value: 1000, role: "diario", spendFrom: true }, { id: "y", name: "Cuenta Y", ent: "caixa", value: 300, role: "fijos" }],
  investments: [], assets: [], debts: [], flows: [], oneoffs: [], aportaciones: [], history: [], catOverrides: {}, obAccounts: [], obLabels: {}, verNotes: [],
  goals: [{ id: "m1", name: "Meta sintetica", target: 500, saved: 50 }], expenses: GAS,
  fixed: [REC("r-movil", "Fibra Ejemplo", 45, 5, "telefonia"), REC("s-musica", "Musica Ejemplo", 7.99, 12, "suscripciones"), REC("s-series", "Series Ejemplo", 8.99, 15, "suscripciones"), REC("s-nube", "Nube Ejemplo", 9.99, 18, "suscripciones"), REC("s-borrada", "Revista Ejemplo", 3.5, 20, "suscripciones")],
  shared: [GRUPO("g-piso", "Piso sintetico", 4), VIAJE, GRUPO("g-borrado", "Grupo borrado", 2)],
  subsDentro: [{ id: "d-cine", nombre: "Cine Ejemplo", category: "suscripciones", recibo: "r-movil", en: AH - 9e6 }, { id: "d-tele", nombre: "Tele Ejemplo", category: "suscripciones", recibo: "r-movil", va: { ref: "d:d-cine", r: "r-movil" }, en: AH - 8e6 }, { id: "t-musica", fijo: "s-musica", tipo: "sub", en: AH - 7e6 }, { id: "t-series", fijo: "s-series", tipo: "sub", en: AH - 7e6 }, { id: "d-borrada", nombre: "Borrada Ejemplo", category: "suscripciones", recibo: "r-movil", en: AH - 7e6 }],
  subsBaja: {}, subsDismissed: [], deleted: ["2026-12-01|9.99|Borrado Ejemplo"], deletedAt: { "2026-12-01|9.99|Borrado Ejemplo": AH - 6e6 },
  settings: { autoPrices: false, theme: "green", lang: "es", reservaRules: [] }, onboarded: true, tourSeen: true, setupHint: false, _dataVer: 6, _savedAt: AH - 600000, lastBackup: AH, trAnchor: new Date(AH).toISOString().slice(0, 7), reservaLog: [], _historyOwner: YO };
// La baja ya hecha en cada cosa, como ultima edicion del movil A antes de la actualizacion.
const BAJAS = () => ({ fixed: E0.fixed.filter((f) => f.id !== "s-borrada"), shared: E0.shared.filter((g) => g.id !== "g-borrado"), subsDentro: E0.subsDentro.filter((d) => d.id !== "d-borrada"),
  subsBaja: { gimnasio: AH - 5e6 }, subsDismissed: ["parking ejemplo"], reciboBorrado: { "s-borrada": { d: AH - 2 * DIA, n: "Revista Ejemplo" } }, reciboBorradoAt: { "s-borrada": AH - 5e6 } });
const NOVUELVE = ["fixed:s-borrada", "shared:g-borrado", "subsDentro:d-borrada"];
const tablas = () => { const { expenses, ...d } = E0; return {
  app_state: [{ user_id: YO, data: copia(d), updated_at: new Date(AH - 600000).toISOString() }],
  expenses: GAS.map((g) => ({ id: g.id, user_id: YO, fecha: g.date, importe: g.amount, comercio: g.merchant, cat: g.category, ent: g.ent, source: g.source })),
  households: [{ id: HID, name: "Casa sintetica", invite_code: "ABCDEFGHJK", created_by: YO }],
  household_members: [{ household_id: HID, user_id: YO, role: "owner" }, { household_id: HID, user_id: OTRA, role: "member" }],
  household_snapshots: [YO, OTRA].map((u, i) => ({ household_id: HID, user_id: u, published_at: dias(1), payload: { displayName: i ? "Pareja" : "Titular", netWorth: 1000 + i, monthSpent: 50 + i, accounts: [{ name: "Cuenta " + i, ent: "sabadell", label: "Sabadell", value: 1000 + i }], fixedTop: [{ name: "Luz Ejemplo", amount: 60 }], expensesByCat: [{ id: "super", spent: 30 + i }] } })) }; };
// ---- Un movil ----
async function movil(browser, N, nombre, uid, s, opts) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true, timezoneId: "Europe/Madrid", locale: "es-ES", serviceWorkers: opts.sw ? "allow" : "block" });
  const M = { ctx, nombre, s, err: [], page: null };
  await ctx.route((u) => u.hostname !== "127.0.0.1", (r) => r.abort());
  await ctx.exposeBinding("__nube", (_, p) => N.pide(nombre, uid, p));
  await ctx.addInitScript(({ uid, local }) => {
    if (location.pathname === "/__ls.html") return;
    const f = async (u, o) => {
      o = o || {}; const cab = {}; new Headers(o.headers || {}).forEach((v, k) => { cab[k] = v; }); let cuerpo = null; if (typeof o.body === "string") try { cuerpo = JSON.parse(o.body); } catch (e) {}
      const r = await window.__nube({ url: String(u && u.url || u), metodo: (o.method || "GET").toUpperCase(), cuerpo, cab });
      if (r.red) throw new TypeError("Failed to fetch"); return new Response(r.cuerpo, { status: r.status, headers: { "content-type": "application/json" } });
    };
    let lib; const session = { access_token: "synthetic-only", expires_at: 4102444800, user: { id: uid } };
    Object.defineProperty(window, "supabase", { configurable: true, get: () => lib, set: (v) => { if (!v || !v.createClient) { lib = v; return; } lib = { ...v, createClient: (url, key) => { const c = v.createClient(url, key, { global: { fetch: f }, auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }); c.auth.getSession = async () => ({ data: { session }, error: null }); c.auth.onAuthStateChange = () => ({ data: { subscription: { unsubscribe() {} } } }); return c; } }; } });
    if (!localStorage.getItem("zz_sembrado")) { localStorage.setItem("micartera_v3", JSON.stringify(local)); localStorage.setItem("zz_sembrado", "1"); localStorage.setItem("zz_marca", "intacta"); ["dash", "metas", "gastos", "fijos", "inv"].forEach((k) => localStorage.setItem("_coach_" + k, "1")); }
    const p = localStorage.getItem("zz_parche"); if (p) { localStorage.removeItem("zz_parche"); const s = { ...JSON.parse(localStorage.getItem("micartera_v3")), ...JSON.parse(p), _savedAt: Date.now() }; localStorage.setItem("micartera_v3", JSON.stringify(s)); }
    const st = window.setTimeout.bind(window); window.setTimeout = (fn, d, ...a) => st(fn, d === 45000 ? 1500 : d, ...a);
  }, { uid, local: opts.local });
  M.abre = async (ruta = "") => {
    if (M.page) await M.cierra(); M.page = await ctx.newPage(); M.page.on("pageerror", (e) => M.err.push(linea(e)));
    try { await M.page.goto(s.url + ruta, { timeout: 30_000 }); await listo(M.page); return ""; } catch (e) { return "NO ABRE " + linea(e); }
  };
  M.cierra = async () => { if (M.page) { await M.page.close(); M.page = null; await duerme(1200); } };
  M.disco = async () => { const p = await ctx.newPage(); try { await p.goto(s.url + "__ls.html", { timeout: 15_000 }); return await p.evaluate(() => { const o = {}; for (const k of Object.keys(localStorage)) o[k] = localStorage.getItem(k); return o; }); } finally { await p.close(); } };
  M.parche = async (x) => { await M.cierra(); const p = await ctx.newPage(); await p.goto(s.url + "__ls.html"); await p.evaluate((x) => localStorage.setItem("zz_parche", JSON.stringify(x)), x); await p.close(); return M.abre(); };
  M.estado = async () => aEstado(await M.disco());
  // Al dia: lo ultimo que bajo o subio es la revision de la nube, y dos veces seguidas.
  M.aldia = async (ms = 25_000) => { const t0 = Date.now(); let bien = 0; while (Date.now() - t0 < ms) { const e = await M.estado(), r = N.t.app_state.find((x) => x.user_id === uid); if (r && e._stateSync && e._stateSync.revision === r.updated_at) { if (++bien >= 3) return "al dia"; } else bien = 0; await duerme(700); } return "SIN PONERSE AL DIA"; };
  return M;
}
const aEstado = (d) => { const s = JSON.parse(d.micartera_v3 || "{}"); try { const x = JSON.parse(d.micartera_v3_exp || "null"); s.expenses = Array.isArray(x) ? x : (x && x.expenses) || s.expenses; } catch (e) {} return s; };
async function listo(page) { await page.waitForFunction(() => !document.getElementById("mc-load") && document.querySelector(".botnav"), null, { timeout: 25_000 }); await dismissNews(page); await expect(page.locator(".botnav")).toBeVisible({ timeout: 8000 }); }
const version = (page) => page.evaluate(() => (document.documentElement.outerHTML.match(/APP_VERSION: ?"([^"]*)"/) || [])[1]).catch(() => "?");
function trozos(dir) { const sw = fs.readFileSync(path.join(dir, "sw.js"), "utf8"), l = sw.slice(sw.indexOf("const SHELL"), sw.indexOf("];", sw.indexOf("const SHELL"))); return [...l.matchAll(/"\.\/([^"]+\.(?:js|json))"/g)].map((m) => m[1]).filter((f) => /^(vendor\/|i18n\/)?[\w.-]+$/.test(f) && f !== "manifest.json" && !/^(release-notes|avisos)/.test(f) && fs.existsSync(path.join(dir, f))); }
async function guardado(page) {
  const lista = trozos(R.esta), hay = await page.evaluate(async (l) => { const o = {}; for (const f of l) { const r = await caches.match("./" + f); if (!r) { o[f] = "no"; continue; } const d = await crypto.subtle.digest("SHA-1", await r.arrayBuffer()); o[f] = [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join(""); } return o; }, lista);
  const no = lista.filter((f) => hay[f] === "no"), otra = lista.filter((f) => hay[f] !== "no" && hay[f] !== sha(fs.readFileSync(path.join(R.esta, f))));
  return { no, otra, x: "de " + lista.length + " faltan " + no.length + " (" + no.join(",") + ") de otra version " + otra.length };
}
// ---- Pantallas y toques ----
const tab = (p, k) => p.locator('.botnav-tab[data-tour="' + k + '"]').click({ timeout: 6000 });
const PANT = {
  suscripciones: async (p) => { await tab(p, "gastos"); await duerme(600); await p.locator('[role="tab"][data-gx-tab="subs"]').first().click({ timeout: 5000 }); await duerme(900); },
  compartido: async (p) => { await tab(p, "cartera"); await p.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-shared"))); await duerme(1500); },
  plan: async (p) => { await tab(p, "plan"); await duerme(900); },
};
const NOTOCA = /cerrar sesi|salir de la cuenta|borrar (todo|cuenta|mis datos)|captura|exporta|descarga/i;
const PIDEBORRAR = /borra|elimin|quitar|quita |baja|cancelad|no es|descart|salir|deshacer|separar|suelta/i;
const botones = (page) => page.evaluate(() => {
  const o = [], n = {}; const W = innerWidth, H = innerHeight;
  for (const b of document.querySelectorAll('button,a[href],[role="button"],[role="tab"],[role="switch"],label,input[type="checkbox"],select')) {
    if (b.closest("[inert],[aria-hidden='true']") || b.disabled) continue; let r = b.getBoundingClientRect(); if (!r.width || !r.height || r.right < 2 || r.left > W - 2) continue;
    if (r.top < 60 || r.bottom > H - 90) { b.scrollIntoView({ block: "center", behavior: "instant" }); r = b.getBoundingClientRect(); }
    const x = Math.min(W - 2, Math.max(2, r.left + r.width / 2)), y = r.top + r.height / 2, e = document.elementFromPoint(x, y); if (!e || !(b === e || b.contains(e) || e.contains(b) && e.tagName === "LABEL")) continue;
    let k = (b.getAttribute("data-act") || b.getAttribute("data-testid") || "") + "~" + (b.getAttribute("aria-label") || b.innerText || b.className || b.tagName).replace(/\s+/g, " ").trim().slice(0, 34); n[k] = (n[k] || 0) + 1; o.push(k + (n[k] > 1 ? "#" + n[k] : ""));
  }
  return o;
});
async function toca(page, clave) {
  const l = await page.evaluate((clave) => {
    const n = {}, W = innerWidth, H = innerHeight;
    for (const b of document.querySelectorAll('button,a[href],[role="button"],[role="tab"],[role="switch"],label,input[type="checkbox"],select')) {
      if (b.closest("[inert],[aria-hidden='true']") || b.disabled) continue; let r = b.getBoundingClientRect(); if (!r.width || !r.height || r.right < 2 || r.left > W - 2) continue;
      if (r.top < 60 || r.bottom > H - 90) { b.scrollIntoView({ block: "center", behavior: "instant" }); r = b.getBoundingClientRect(); }
      const x = Math.min(W - 2, Math.max(2, r.left + r.width / 2)), y = r.top + r.height / 2, e = document.elementFromPoint(x, y); if (!e || !(b === e || b.contains(e) || e.contains(b) && e.tagName === "LABEL")) continue;
      let k = (b.getAttribute("data-act") || b.getAttribute("data-testid") || "") + "~" + (b.getAttribute("aria-label") || b.innerText || b.className || b.tagName).replace(/\s+/g, " ").trim().slice(0, 34); n[k] = (n[k] || 0) + 1; if (k + (n[k] > 1 ? "#" + n[k] : "") === clave) return { x, y };
    } return null;
  }, clave);
  if (!l) return false; await page.touchscreen.tap(l.x, l.y); await duerme(750); return true;
}
// Campos vacios de una hoja, con algo escrito, para que «Guardar» se deje pulsar.
const rellena = (page) => page.evaluate(() => { for (const i of document.querySelectorAll("input:not([type=checkbox]):not([type=file]):not([type=date]):not([type=radio]):not([type=range])")) { if (i.value || i.closest("[inert],[aria-hidden='true']") || !i.getBoundingClientRect().width || i.type === "search" || /busca/i.test(i.placeholder || "")) continue; const n = /decimal|numeric/.test(i.inputMode) || i.type === "number"; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, n ? "7" : "Prueba"); i.dispatchEvent(new Event("input", { bubbles: true })); } }).catch(() => {});
async function recorre(M, di, que, tope) {
  const vistos = new Set(), cola = [[]], t0 = Date.now(), hechos = [], perdidas = [], otras = []; let ant = filas(await M.estado()), foto = false;
  const entra = async (camino) => { if (!M.page || M.page.isClosed()) await M.abre(); else { await M.page.reload({ timeout: 25_000 }); await listo(M.page); } await PANT[que](M.page); if (!foto) { foto = true; await M.page.screenshot({ path: path.join(SAL, (di.n + "-" + que).replace(/[^\w]+/g, "-") + ".jpg"), type: "jpeg", quality: 45 }).catch(() => {}); } for (const c of camino) { await toca(M.page, c); await rellena(M.page); } return botones(M.page); };
  while (cola.length && Date.now() - t0 < tope) {
    const camino = cola.shift(); let lista; try { lista = await entra(camino); } catch (e) { otras.push("NO ENTRA " + camino.join(" > ") + " " + linea(e)); continue; }
    const base = lista.join("|"); let limpio = true;
    for (const b of lista) {
      if (Date.now() - t0 >= tope) break; if (vistos.has(b) || NOTOCA.test(b)) continue; vistos.add(b);
      try {
        if (!limpio) { await entra(camino); limpio = true; }
        if (!await toca(M.page, b)) { limpio = false; await entra(camino); if (!await toca(M.page, b)) { otras.push("no se dejo: " + b); continue; } }
        const ruta = [...camino, b].join(" > "); hechos.push(b);
        const ya = filas(await M.estado()), d = dif(ant, ya); ant = ya;
        if (d.menos.length) { const ped = PIDEBORRAR.test(ruta); perdidas.push(...d.menos.map((k) => ({ k, ped, ruta }))); di("TOQUE", que, "|", ruta, "| QUITA", d.menos.join(","), ped ? "(pedido)" : "(SIN PEDIR)"); }
        if (d.mas.length || d.cambia.length) di("TOQUE", que, "|", ruta, "| anade", d.mas.join(",") || "-", "cambia", d.cambia.join(",") || "-");
        const l2 = await botones(M.page).catch(() => []); if (l2.join("|") !== base) { limpio = false; if (camino.length < 3 && l2.some((x) => !vistos.has(x) && !NOTOCA.test(x))) cola.push([...camino, b]); }
      } catch (e) { limpio = false; otras.push("FALLO " + b + " " + linea(e)); if (M.page && M.page.isClosed()) await M.abre(); }
    }
  }
  di("BOTONES", que, hechos.length, "pulsados", cola.length ? "| CORTADO POR TIEMPO, hojas sin abrir " + cola.length : "| entero", "|", hechos.join(" ; ").slice(0, 2600)); if (otras.length) di("BOTONES", que, "sin pulsar", otras.length, otras.slice(0, 6).join(" ; "));
  return perdidas;
}
async function apunta(M) {
  await M.abre(); const p = M.page; await p.locator(".botnav-fab").click({ timeout: 5000 }); await expect(p.locator(".v4-sheet")).toBeVisible(); await duerme(700);
  for (const n of ["7", "3"]) await p.locator(".v4-keys button").filter({ hasText: new RegExp("^" + n + "$") }).first().click();
  await p.locator(".v4-exp-sheet > .v4-cta").click({ timeout: 6000 }); await duerme(2500); for (const k of ["cartera", "plan", "gastos", "inicio"]) { await tab(p, k).catch(() => {}); await duerme(500); }
}
const CASOS = [
  { g: 0, n: "HUECO sinred", hueco: true, red: false }, { g: 1, n: "HUECO a-medias", hueco: true, red: true },
  { g: 2, n: "SANO sinred", hueco: false, red: false }, { g: 3, n: "SANO a-medias", hueco: false, red: true },
  { g: 2, n: "ROJA vaciado a proposito", hueco: true, red: true, roja: true },
];
const G = Number(String(process.env.SPEC).replace("g", ""));
for (const c of CASOS) if (c.g === G) test(c.n, async ({ browser }) => {
  test.setTimeout(1_140_000);
  const di = (...a) => { const l = "R|" + c.n + "|" + a.join(" "); console.log(l); }; di.n = c.n;
  const N = nube(tablas()), sA = await servidor(c.hueco ? "1.0.1" : "1.0.2", c.hueco ? R.p330 : R.esta), sB = await servidor("1.0.2", R.esta), sC = await servidor("1.0.1", R.p330), todos = [], malas = [];
  const { expenses, ...sin } = E0, nubeYo = () => ({ ...N.t.app_state.find((x) => x.user_id === YO).data, expenses: N.t.expenses.filter((x) => x.user_id === YO).map((x) => ({ id: x.id, amount: +x.importe, merchant: x.comercio })) });
  const hogar0 = JSON.stringify([N.t.households, N.t.household_members, N.t.household_snapshots]);
  try {
    const A = await movil(browser, N, "A", YO, sA, { sw: true, local: E0 }), B = await movil(browser, N, "B", YO, sB, { local: E0 }), C = await movil(browser, N, "C", YO, sC, { local: E0 }); todos.push(A, B, C);
    for (const M of [A, B, C]) { const f = await M.abre(); if (f) throw new Error("BANCO " + M.nombre + " " + f); di("BANCO", M.nombre, await version(M.page), "nube", await M.page.evaluate(() => cloud.enabled()), await M.aldia()); }
    if (A.page) await expect.poll(() => A.page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!(r && r.active && r.active.state === "activated"); }), { timeout: 30_000 }).toBe(true);
    const f0 = await A.parche(BAJAS()); if (f0) throw new Error("BANCO parche " + f0);
    di("BANCO baja hecha en A:", await A.aldia(), "B", await B.aldia(), "C", await C.aldia()); await duerme(3000);
    for (const M of [A, B, C]) await M.cierra();
    const D0 = await A.disco(), base = filas(aEstado(D0)), tec = (x, y) => { const d = dif(x, y); return "menos " + (d.menos.join(",") || "-") + " mas " + (d.mas.join(",") || "-"); };
    for (const k of NOVUELVE) if (k in base || k in filas(nubeYo())) throw new Error("BANCO: la baja no se hizo " + k);
    for (const k of ["lapida subsBaja:gimnasio", "lapida reciboBorrado:s-borrada", "lapida subsDismissed:parking ejemplo", "fixed:s-musica", "shared:g-viaje/pago:pg1", "subsDentro:d-tele"]) if (!(k in base) || !(k in filas(nubeYo()))) throw new Error("BANCO: falta de partida " + k);
    di("PARTIDA filas", Object.keys(base).length, "claves", Object.keys(D0).length, "| nube frente a A:", tec(base, filas(nubeYo())), "| B:", tec(base, filas(await B.estado())), "| C:", tec(base, filas(await C.estado())));
    const e0 = N.esc.length;
    // --- El hueco ---
    if (c.hueco) {
      sA.v = "1.0.2"; sA.raiz = R.esta; sA.dadas = []; sA.cortadas = []; sA.urls = []; sA.corta = (r) => r !== "/index.html";
      for (const e of ["", "index.html"]) { const u0 = sA.urls.length; const f = await A.abre(e); for (let k = 0; k < 30 && !sA.urls.slice(u0).includes("/" + e); k++) await duerme(500); await duerme(4000); di("HUECO abre ./" + e, f || await version(A.page)); await A.cierra(); }
    }
    if (!c.red) { N.fuera.add("A"); sA.corta = () => true; } else sA.corta = c.hueco ? (r) => r !== "/index.html" : () => true;
    const f1 = await A.abre(), g1 = await guardado(A.page); di("HUECO", c.hueco ? (g1.no.length && !sA.dadas.includes("/sw.js") ? "OCURRIO" : "NO OCURRIO") : (g1.no.length ? "FALTAN EN EL SANO" : "sano, no falta nada"), f1 || "ve " + await version(A.page), g1.x);
    // --- Mientras, el otro movil edita ---
    const eb = await B.estado(); await B.parche({ fixed: eb.fixed.concat([REC("r-otro", "Agua Ejemplo", 21, 9, "otros")]), shared: eb.shared.map((g) => g.id === "g-piso" ? { ...g, expenses: g.expenses.concat([{ id: "e-otro", desc: "Del otro movil", amount: 11, payer: "Ana", parts: ["Yo", "Ana"], date: dias(0) }]) } : g) });
    di("OTRO MOVIL edita", await B.aldia(), "en la nube", "fixed:r-otro" in filas(nubeYo()) && "shared:g-piso/gasto:e-otro" in filas(nubeYo())); await B.cierra(); if (c.red) di("A lo recibe en el hueco:", await A.aldia());
    // --- Tocarlo todo ---
    let perd = [];
    if (c.roja) { const f = await A.parche({ fixed: [], shared: [], subsDentro: [], subsBaja: {}, subsDismissed: [], reciboBorrado: {} }); di("ROJA vaciado metido en A", f || await A.aldia()); }
    else { for (const q of Object.keys(PANT)) perd = perd.concat(await recorre(A, di, q, 150_000)); try { await apunta(A); di("APUNTA 73 y cambia de pestanas: hecho"); } catch (e) { di("APUNTA NO SE PUDO", linea(e)); } }
    for (const n of [1, 2]) { await A.cierra(); const f = await A.abre(); await duerme(1500); di("EN EL HUECO cierra y reabre", n, f || "ve " + await version(A.page), "faltan", (await guardado(A.page)).no.length); }
    if (c.red) di("A en el hueco con la nube contestando:", await A.aldia());
    await A.cierra(); const D1 = await A.disco(), E1 = filas(aEstado(D1)), ped = new Set(perd.filter((p) => p.ped).map((p) => p.k));
    // Un grupo o recibo borrado a proposito se lleva sus filas de dentro.
    const pedida = (k) => [...ped].some((p) => k === p || k.startsWith(p + "/")), otroAlta = ["fixed:r-otro", "shared:g-piso/gasto:e-otro"];
    const dice = (que, x, ref) => { const d = dif(ref, x), m = d.menos.filter((k) => !pedida(k)), v = NOVUELVE.filter((k) => k in x), l = d.mas.filter((k) => k.startsWith("lapida")), ok = !m.length && !v.length; if (!ok) malas.push(que); di("FILAS", que, ok ? "ENTERO" : "PERDIDA", "| tiene", Object.keys(x).length, "| faltan sin pedir:", m.join(",") || "-", "| borradas a proposito:", d.menos.length - m.length, "| resucitan:", v.join(",") || "-", "| lapidas de mas:", l.join(",") || "-"); };
    dice("A al salir del hueco frente a la partida", E1, base);
    const claves = (a, b) => { const m = Object.keys(a).filter((k) => !(k in b)), y = Object.keys(b).filter((k) => !(k in a)), t = Object.keys(a).filter((k) => k in b && b[k].length < a[k].length); return "se van " + (m.join(",") || "-") + " | nacen " + (y.join(",") || "-") + " | encogen " + (t.map((k) => k + " " + a[k].length + ">" + b[k].length).join(",") || "-"); };
    di("CLAVES del movil en el hueco:", claves(D0, D1), "| marca", D1.zz_marca);
    // --- Vuelve la red ---
    N.fuera.delete("A"); const ref = { ...E1 }; for (const k of otroAlta) ref[k] = ref[k] || 1;
    sA.corta = c.red && c.hueco ? (r) => r !== "/index.html" : () => false;
    for (const n of [1, 2]) { const f = await A.abre(); di("VUELVE LA RED, abre", n, f || "ve " + await version(A.page), await A.aldia(), "faltan", (await guardado(A.page)).no.length); await duerme(3000); await A.cierra(); }
    dice("A con red", filas(await A.estado()), ref); dice("NUBE con red", filas(nubeYo()), ref);
    if (c.red && c.hueco) { sA.corta = () => false; for (const n of [1, 2]) { const f = await A.abre(); await duerme(8000); di("LLEGAN LOS TROZOS, abre", n, f || "ve " + await version(A.page), await A.aldia(), "faltan", (await guardado(A.page)).no.length); await A.cierra(); } dice("A ya entera", filas(await A.estado()), ref); dice("NUBE ya entera", filas(nubeYo()), ref); }
    // --- Los otros moviles, despues; y cada uno guarda algo ---
    for (const [M, que] of [[B, "B segundo movil, nuevo sano"], [C, "C segundo movil, en la 330"]]) {
      const f = await M.abre(); di(que, f || "ve " + await version(M.page), await M.aldia()); await M.cierra(); dice(que, filas(await M.estado()), ref);
      await M.parche({ budget: M === B ? 611 : 622 }); di(que, "guarda algo:", await M.aldia()); await M.cierra(); dice("NUBE tras guardar " + que, filas(nubeYo()), ref);
    }
    const fz = await A.abre(); di("A otra vez", fz || await A.aldia()); await PANT.compartido(A.page).catch(() => {}); await duerme(2500); const vA = await A.page.evaluate(() => document.body.innerText.replace(/\s+/g, " ")); di("A en Compartido ve: Piso", /Piso sintetico/.test(vA), "Viaje", /Viaje sintetico/.test(vA), "Hogar", /Casa sintetica/.test(vA)); await A.page.screenshot({ path: path.join(SAL, c.n.replace(/[^\w]+/g, "-") + "-final.jpg"), type: "jpeg", quality: 45 }).catch(() => {}); await A.cierra(); dice("A al final", filas(await A.estado()), ref);
    const D = await movil(browser, N, "D", OTRA, sB, { local: { ...copia(E0), fixed: [], shared: [], subsDentro: [], expenses: [], deleted: [], deletedAt: {}, _historyOwner: OTRA } }); todos.push(D);
    const fd = await D.abre(); await PANT.compartido(D.page).catch(() => {}); await duerme(2500); const vD = await D.page.evaluate(() => document.body.innerText.replace(/\s+/g, " ")); di("D, el otro miembro del hogar:", fd || "abre", "| ve la casa", /Casa sintetica/.test(vD), "| la foto del titular", /Titular/.test(vD), "| la suya", /Pareja/.test(vD)); await D.page.screenshot({ path: path.join(SAL, c.n.replace(/[^\w]+/g, "-") + "-miembro.jpg"), type: "jpeg", quality: 45 }).catch(() => {});
    di("HOGAR en la nube", JSON.stringify([N.t.households, N.t.household_members, N.t.household_snapshots]) === hogar0 ? "identico al de partida" : "CAMBIADO: " + N.esc.slice(e0).filter((x) => /^household/.test(x.tabla)).map((x) => x.movil + " " + x.metodo + " " + x.tabla).join(","));
    // --- Todas las escrituras, con su cuerpo ---
    const esc = N.esc.slice(e0), cu = {}; for (const x of esc) { const k = x.movil + " " + x.metodo + " " + x.tabla + (x.metodo === "PATCH" && x.n === 0 ? " (conflicto)" : ""); cu[k] = (cu[k] || 0) + 1; } di("ESCRITURAS", esc.length, JSON.stringify(cu)); if (N.raros.length) di("BANCO filtros sin simular", [...new Set(N.raros)].slice(0, 5).join(" ; "));
    const vac = esc.filter((x) => (x.vac || []).length), qui = esc.filter((x) => x.menos.length && x.menos.some((k) => !pedida(k) && !pedida(k.replace(/^expenses:/, "expenses:"))));
    for (const x of vac.slice(0, 5)) di("ESCRITURA VACIA", x.movil, x.metodo, x.tabla, x.vac.join(",")); for (const x of qui.slice(0, 8)) di("ESCRITURA QUE QUITA SIN PEDIR", x.movil, x.metodo, x.tabla, x.menos.filter((k) => !pedida(k)).slice(0, 12).join(","));
    di("ESCRITURAS de estado con lista vacia o sin la clave:", vac.length, "| que quitan sin pedir:", qui.length, "| copias diarias:", esc.filter((x) => x.tabla === "state_backups").length);
    fs.writeFileSync(path.join(SAL, c.n.replace(/[^\w]+/g, "-") + "-escrituras.json"), JSON.stringify(esc)); di("ERRORES de pagina", todos.map((M) => M.nombre + ":" + [...new Set(M.err)].slice(0, 2).join(" ~ ")).join(" | "));
    if (c.roja) {
      di("ROJA cadena", malas.length && vac.length ? "CANTA en " + malas.length + " comparaciones y " + vac.length + " escrituras" : "NO CANTA: el banco no vale");
      const x = aEstado(D0), prueba = (n, f) => { const y = copia(x); f(y); const d = dif(base, filas(y)); di("ROJA comparador,", n, d.menos.length || vaciadas(x, y).length ? "CANTA " + d.menos.join(",") + " " + vaciadas(x, y).join(",") : "NO CANTA"); };
      prueba("quitar un gasto del grupo", (y) => y.shared[0].expenses.pop()); prueba("quitar un pago", (y) => y.shared.find((g) => g.viaje).viaje.pagos.pop()); prueba("quitar una lapida", (y) => { delete y.reciboBorrado["s-borrada"]; }); prueba("sin la clave subsDentro", (y) => { delete y.subsDentro; }); prueba("shared vacia", (y) => { y.shared = []; });
    }
    di("VEREDICTO", malas.length || vac.length || qui.length ? "HAY PERDIDA: " + malas.join(" ; ") : "nada perdido", "| perdidas de toques sin pedir:", perd.filter((p) => !p.ped).map((p) => p.k + " <- " + p.ruta).join(" ; ") || "-");
  } catch (e) { di("BANCO ROTO", linea(e)); throw e; }
  finally { for (const M of todos) await M.ctx.close().catch(() => {}); for (const s of [sA, sB, sC]) await s.cierra(); }
});
