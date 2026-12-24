/* SPEC = "<grande|vacia> [b=<sha>] [p=<modulo,...>] [solo] [traza] [n4] [x6] [c=paso,paso]".
   Un recorrido entero por la app con cartera INVENTADA, CPU x6: fotogramas de mas de 32 ms, el peor y la tarea mas larga de cada paso.
   A/B en la misma maquina: base = el sha de b=; rama = lo subido. p= aplica a la BASE cambios de prueba ([[fichero, de, a]]).
   Cada paso comprueba que aterriza; si no, se tira la muestra y se cuenta. */
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { execSync } from "node:child_process";
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const req = createRequire(path.resolve("package.json")), { chromium } = req("@playwright/test");
const { seedLoggedInDashboard, dismissNews } = await import(pathToFileURL(path.resolve("e2e/fixtures.mjs")));
const SAL = path.resolve(process.argv[2]), [TAM, ...OPC] = (process.env.SPEC || "grande solo").split(" "), T = process.env.RUNNER_TEMP || "/tmp", T0 = Date.now();
const op = (k, d) => (OPC.find((x) => x.startsWith(k + "=")) || k + "=" + d).slice(k.length + 1), num = (k, d) => +(OPC.find((x) => new RegExp("^" + k + "\\d").test(x)) || k + d).slice(1);
const N = num("n", 9), CPU = num("x", 6), SOLO = op("c", "").split(",").filter(Boolean), TRAZA = OPC.includes("traza"), GASTOS = TAM === "vacia" ? 40 : num("g", 6000), MINUTOS = num("m", 14), CTA = op("cta", "12m"); // cta=<12m|todas|ninguna>: que filas del banco saben su cuenta (en la app, solo las recientes)
fs.mkdirSync(SAL, { recursive: true }); const LOG = []; const di = (...a) => { const s = a.join(" "); console.log(s); LOG.push(s); fs.writeFileSync(path.join(SAL, "salida.txt"), LOG.join("\n")); };
const duerme = (ms) => new Promise((r) => setTimeout(r, ms)), largo = (min) => Date.now() - T0 > min * 6e4;
const TIPO = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const sirve = (dir) => new Promise((ok) => { const s = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split("?")[0]); if (u.endsWith("/")) u += "index.html";
  fs.readFile(path.join(dir, u), (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": TIPO[path.extname(u)] || "application/octet-stream" }); r.end(b); }); }).listen(0, "127.0.0.1", () => ok("http://127.0.0.1:" + s.address().port + "/")); });
const correr = (cmd) => { let o = "", e = 0; const a = Date.now(); try { o = execSync(cmd + " 2>&1", { encoding: "utf8", maxBuffer: 2e8 }); } catch (x) { e = x.status; o = String(x.stdout); } di("CMD", cmd, "salida", e, "seg", Math.round((Date.now() - a) / 1e3)); return [o, e]; };
if (op("unit", "")) correr("npm run build");
if (OPC.includes("rojo")) { execSync("git checkout -q 233ac98dfaa7822b93c202fb4d554495927fd4c2 -- src/modules/00-core.js"); di("SIN EL ARREGLO"); }
if (OPC.includes("todo")) { const r = correr("npm test"); di(r[0].slice(-6000)); }
for (const t of op("unit", "").split(",").filter(Boolean)) { let o = "", e = 0; const a = Date.now(); try { o = execSync("node tests/" + t + ".test.mjs 2>&1", { encoding: "utf8", maxBuffer: 5e7 }); } catch (x) { e = x.status; o = String(x.stdout); } di("UNIT", t, "salida", e, "seg", Math.round((Date.now() - a) / 1e3)); if (e) di(o.split("\n").filter((l) => /not ok|✖|Error|expected|actual|un trozo|la mezcla/.test(l)).slice(0, 30).join("\n").slice(0, 4000)); }
if (OPC.includes("solounit")) process.exit(0);
const LADOS = { rama: await sirve("public") };
if (!OPC.includes("solo")) { const B = path.join(T, "base"); execSync(`git worktree add --detach ${B} ${op("b", "HEAD^")} && cp -r node_modules ${B}/`, { stdio: "ignore" });
  for (const m of op("p", "").split(",").filter(Boolean)) for (const [f, de, a] of (await import(pathToFileURL(path.resolve(".github/nube", m + ".mjs")))).default) { const q = path.join(B, f), s = fs.readFileSync(q, "utf8"); if (s.split(de).length !== 2) throw new Error("parche " + m + ": " + (s.split(de).length - 1) + " veces en " + f); fs.writeFileSync(q, s.replace(de, () => a)); }
  execSync(`cd ${B} && npm run build && node scripts/minify-html.mjs && node scripts/csp-sellar.mjs`, { stdio: "ignore" }); LADOS.base = await sirve(path.join(B, "public")); }
function cartera(hoy = Date.now()) {
  const D = 864e5, iso = (d) => new Date(d).toISOString(), ymd = (n) => iso(hoy - n * D).slice(0, 10), uuid = (i) => `550e8400-e29b-41d4-a716-4466${String(i).padStart(8, "0")}`, G = TAM === "grande";
  const com = ["Supermercado", "Bar", "Gasolinera", "Tienda", "Farmacia", "Cine", "Panaderia", "Metro", "Libreria", "Ropa"], cat = ["super", "bares", "transporte", "compras", "salud", "ocio", "super", "transporte", "compras", "ropa"], ent = ["sabadell", "caixabank", "revolut", "trade_republic"];
  const expenses = [], cloud = []; let k = 0;
  const pon = (dia, amount, merchant, category, en, mano) => { const id = uuid(++k), ref = "ref" + k, e = { id, date: iso(dia), amount, merchant, category, ent: en, source: mano ? "manual" : "ob" }; const cta = !mano && (CTA === "todas" || (CTA === "12m" && dia > hoy - 365 * D)) ? "cuenta" + ent.indexOf(en) : ""; if (!mano) e.extId = ref; if (cta) e.obAcc = cta; if (!mano && k % 3) e.note = "Compra con tarjeta en " + merchant + " " + k; expenses.push(e);
    cloud.push({ id, user_id: "e2e-user", fecha: e.date, importe: amount, comercio: merchant, cat: category, nota: e.note || null, source: mano ? "manual:" + en : "ob:" + en + "#ref" + ref + (cta ? "#acc" + cta : ""), no_card: false, _e2ePullVisible: true }); };
  const S = G ? 15 : 0, M = G ? 24 : 0, sueltos = GASTOS - S * M - M;
  for (let i = 0; i < sueltos; i++) pon(hoy - (i * 730 / sueltos) * D - 36e5, +(((i * 37) % 9000) / 100 + 1.2).toFixed(2), com[i % 10] + " " + ((i * 7) % 311), cat[i % 10], ent[i % 4], i % 8 === 0);
  for (let m = 0; m < M; m++) { const f = new Date(hoy); f.setUTCHours(9, 0, 0, 0); f.setUTCDate(1); f.setUTCMonth(f.getUTCMonth() - m); const enDia = (d) => { const x = new Date(f); x.setUTCDate(d); return +x; };
    if (enDia(2) < hoy) pon(enDia(2), -2100, "Nomina inventada", "ingreso", "sabadell"); for (let s = 0; s < S; s++) if (enDia(2 + s) < hoy) pon(enDia(2 + s), 3.99 + s, "Servicio Digital " + "ABCDEFGHIJKLMNO"[s], "suscripciones", "trade_republic"); }
  expenses.sort((a, b) => (a.date < b.date ? 1 : -1));
  const [y, m] = ymd(0).split("-").map(Number), hist = (v, p) => Array.from({ length: G ? 400 : 5 }, (_, i, a) => ({ day: ymd((G ? 399 : 4) - i), value: v + i * p })), nn = (g) => (G ? g : 1);
  return { __seenVersion: "dev", __cloudRows: { expenses: cloud, bank_links: ent.slice(0, nn(4)).map((e, i) => ({ id: "enlace" + i, aspsp_name: ["Sabadell", "CaixaBank", "Revolut", "Trade Republic"][i], status: "active", valid_until: iso(hoy + 90 * D), accounts: [{ uid: "cuenta" + i }] })) }, __cloudDelays: { expenses: 80, bank_links: 80, app_state: 80 }, hasBankLink: true,
    budget: 1400, settings: { autoPrices: false, theme: "green", lang: "es", budgetCycle: true, globito: true, expenseBanks: ent },
    accounts: [["sab", "sabadell", "Cuenta corriente", 3200.5, "diario"], ["cx", "caixabank", "Cuenta comun", 1850, "fijos"], ["rv", "revolut", "Viajes", 420, "diario"], ["tr", "trade_republic", "Efectivo TR", 5400, "ambos"], ["ah", "myinvestor", "Ahorro", 12500, "ahorro"], ["cash", "efectivo", "Efectivo", 90, "diario"]].slice(0, nn(6)).map(([id, ent, name, value, role]) => ({ id, ent, name, value, role, spendFrom: role !== "ahorro" && role !== "fijos" })),
    accountBalanceHistory: { "acc:sab": hist(2000, 3), "acc:cx": hist(900, 2.4), "acc:ah": hist(8000, 11) }, history: Array.from({ length: nn(365) }, (_, i, a) => ({ d: ymd(nn(365) - 1 - i), v: 90000 + i * 41 })),
    investments: Array.from({ length: nn(12) }, (_, i) => ({ id: "i" + i, ent: ["trade_republic", "myinvestor", "degiro"][i % 3], name: "Fondo inventado " + i, value: 1500 + i * 420, cost: 1300 + i * 400 })),
    invHistory: Array.from({ length: nn(200) }, (_, i) => ({ d: ymd(nn(200) - 1 - i), v: 40000 + i * 25 })),
    debts: Array.from({ length: nn(6) }, (_, i) => ({ id: "d" + i, ent: "familia", name: "Deuda inventada " + i, value: [146000, 9800, 1200, 640, 2300, 380][i], original: [180000, 15000, 2400, 900, 4000, 760][i], monthly: [612, 210, 100, 80, 120, 38][i], day: 1 + i * 4, asOf: y * 12 + m - 1, account: "sab" })),
    fixed: Array.from({ length: nn(25) }, (_, i) => ({ id: "f" + i, name: i < 15 ? ["Luz", "Agua", "Gas", "Internet", "Movil", "Comunidad", "Seguro casa", "Seguro coche", "Gimnasio", "Musica", "Series", "Colegio", "Parking", "Alarma", "Basuras"][i] : "Servicio Digital " + "ABCDEFGHIJ"[i - 15], amount: i < 15 ? 12 + i * 7.5 : 3.99 + i - 15, freq: "mes", day: i < 15 ? 1 + (i * 2) % 27 : 2 + i - 15, account: i < 15 ? (i % 2 ? "sabadell" : "caixabank") : "trade_republic", category: i < 15 ? "otros" : "suscripciones", ...(i < 4 ? { paidYm: y * 12 + m + 1, paidDay: 1 + i * 2 } : {}) })),
    flows: [{ id: "nom", kind: "income", name: "Nomina", amount: 2100, to: "sabadell", day: 28 }],
    goals: Array.from({ length: nn(5) }, (_, i) => ({ id: "g" + i, name: "Meta inventada " + i, emoji: "🎯", target: 1000 * (i + 1), saved: 220 * (i + 1), done: false, createdAt: iso(hoy - (200 - i * 10) * D) })), expenses, lastBackup: ymd(0) };
}
const MOVIL = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "es-ES", timezoneId: "Europe/Madrid", serviceWorkers: "block" };
async function abre(url, trAbre, ojo) {
  const b = await chromium.launch(), c = await b.newContext(MOVIL), p = await c.newPage(); let cayo; const caida = new Promise((k) => { cayo = k; }); p.on("pageerror", (e) => di("PAGEERROR", e.message)); p.on("console", (m) => { if (/^SONDA/.test(m.text())) di(m.text()); if (m.text().startsWith("CAIDA")) cayo(JSON.parse(m.text().slice(5))); });
  await c.route((u) => !u.href.startsWith(url) && /^https?:/.test(u.protocol), (r) => r.abort());
  await seedLoggedInDashboard(p, cartera());
  await p.addInitScript(() => {
    const T = window.__todo = { cae: 0, lt: [], fr: [], exp: 0 }; let a = 0; const f = (t) => { if (!T.cae && window.__mcSplashGone && !document.getElementById("mc-load")) { T.cae = t; console.log("CAIDA" + JSON.stringify([...document.querySelectorAll(".botnav-tab")].map((e) => { const r = e.getBoundingClientRect(); return [e.dataset.tour, r.left + r.width / 2, r.top + r.height / 2]; }))); } if (a) T.fr.push([t, t - a]); a = t; requestAnimationFrame(f); }; requestAnimationFrame(f);
    new PerformanceObserver((l) => { for (const e of l.getEntries()) T.lt.push([e.startTime, e.duration]); }).observe({ entryTypes: ["longtask"] });
    const si = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (/_exp$/.test(k)) T.exp++; return si.apply(this, arguments); };
    window.__vis = "visible"; Object.defineProperty(document, "visibilityState", { configurable: true, get: () => window.__vis }); Object.defineProperty(document, "hidden", { configurable: true, get: () => window.__vis === "hidden" });
    window.__vuelve = (v) => { window.__vis = v; document.dispatchEvent(new Event("visibilitychange")); };
  });
  if (ojo) await p.addInitScript(ojo);
  const cdp = await c.newCDPSession(p); await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });
  let tra = null; if (trAbre) { await p.addInitScript(() => console.timeStamp("INI")); tra = traza(cdp); await tra.empieza(); }
  await p.goto(url, { waitUntil: ojo ? "commit" : "domcontentloaded" }); if (ojo) return { b, p, cdp, caida }; await p.waitForFunction(() => window.__mcSplashGone && !document.getElementById("mc-load"), null, { timeout: 90e3, polling: 250 });
  let ta = null; if (tra) { await p.evaluate(() => { console.timeStamp("CAE"); }); await duerme(4000); await p.evaluate(() => { console.timeStamp("FIN"); }); ta = await tra.acaba(); }
  return { b, p, cdp, ta };
}
const clic = (s) => `(()=>{const e=[...document.querySelectorAll(${JSON.stringify(s)})].find(e=>e.getClientRects().length);if(!e)throw new Error("FALTA "+${JSON.stringify(s)});e.click();})()`;
const tab = (t) => clic(`.botnav-tab[data-tour="${t}"]`), en = (t) => `(document.querySelector(".botnav-tab.active")||{dataset:{}}).dataset.tour===${JSON.stringify(t)}`, atras = "history.back()";
const HOST = `([...document.querySelectorAll(".page-scroll-host")].find((e)=>{const r=e.getBoundingClientRect();return r.left<187&&r.right>187&&r.height>300})||document.querySelector(".page-scroll-host"))`, PILA = `(typeof _mcBackStack!=="undefined"?_mcBackStack.length:-1)`;
const sig = { d: [302, 200, 20, 200, 170] }, ant = { d: [80, 200, 372, 200, 170] }, sigL = { d: [302, 200, 20, 200, 900] }, antL = { d: [80, 200, 372, 200, 900] };
const GX = ".page-scroll-host .gx-root ";
const seg = (s) => [`plan-${s}`, clic(`.v4-plan-tabs [data-seg="${s}"]`), 1300, `getComputedStyle(document.querySelector('.v4-screen > [data-seg="${s}"]')).contentVisibility!=="hidden"`];
const pasada = (n) => [[`${n} ini>gas`, sig, 1300, en("gastos")], [`${n} gas>plan`, sig, 1300, en("plan")], [`${n} plan>car`, sig, 1300, en("cartera")], [`${n} car>plan`, ant, 1300, en("plan")], [`${n} plan>gas`, ant, 1300, en("gastos")], [`${n} gas>ini`, ant, 1300, en("inicio")]];
const CAL = `document.querySelector('.page-scroll-host [data-cal]')`;
// [nombre, qué hace (js | {d:[x0,y0,x1,y1,ms]} | "CAL±"), ventana ms, comprobación, antes]
const PASOS = [
  ...pasada("1a"), ["reposo", "0", 6000, "true"], ["quieto", "0", 1300, "true"], ...pasada("2a"),
  ["toque ini>gas", tab("gastos"), 1300, en("gastos")], ["toque gas>car", tab("cartera"), 1300, en("cartera")], ["toque car>gas", tab("gastos"), 1300, en("gastos")],
  ...[1, 2, 3, 4].map((i) => ["lista baja" + i, { d: [187, 700, 187, 250, 180] }, 1500, `${HOST}.scrollTop>window.__antes+20`, `window.__antes=${HOST}.scrollTop`]),
  ...[1, 2].map((i) => ["lista sube" + i, { d: [187, 300, 187, 750, 180] }, 1500, `${HOST}.scrollTop<window.__antes-20`, `(${HOST}.scrollTop<1500&&(${HOST}.scrollTop=1500),window.__antes=${HOST}.scrollTop)`]),
  ["bajado gas>plan", sig, 1300, en("plan")], ["bajado plan>gas", ant, 1300, en("gastos")], ["lento gas>plan", sigL, 2000, en("plan")], ["lento plan>gas", antL, 2000, en("gastos")],
  ["ficha abre", clic(".page-scroll-host button.v4-mov"), 1300, PILA + ">0"], ["ficha cierra", atras, 1300, PILA + "===0"],
  ["categorias", clic(GX + '[data-gx-tab="cats"]'), 1500, "true"], ["susc entra", clic(GX + '[data-gx-tab="subs"]'), 2200, `!${CAL}||!!document.querySelector('.page-scroll-host [data-cal][data-listo="1"]')`],
  ["susc reposo", "0", 2500, "true"],
  ...[1, 2].flatMap((i) => [["cal flecha>" + i, clic('.page-scroll-host [data-cal] [aria-label="Mes siguiente"]'), 1300, `${CAL}.dataset.mes!==window.__mes`, `(${CAL}.scrollIntoView({block:"center"}),window.__mes=${CAL}.dataset.mes)`], ["cal dedo<" + i, "CAL-", 1500, `${CAL}.dataset.mes!==window.__mes`, `(${CAL}.scrollIntoView({block:"center"}),window.__mes=${CAL}.dataset.mes)`], ["cal dedo<<" + i, "CAL-", 1500, `${CAL}.dataset.mes!==window.__mes`, `(${CAL}.scrollIntoView({block:"center"}),window.__mes=${CAL}.dataset.mes)`], ["cal dedo>" + i, "CAL+", 1500, `${CAL}.dataset.mes!==window.__mes`, `(${CAL}.scrollIntoView({block:"center"}),window.__mes=${CAL}.dataset.mes)`]]),
  ...[1, 2, 3, 4].map((i) => ["cal dia" + i, `(()=>{const b=[...document.querySelectorAll('.page-scroll-host [data-cal] button[data-d]')].filter(e=>e.getAttribute("aria-pressed")!=="true"),e=b[${i}*2%b.length];if(!e)throw new Error("SIN DIAS");window.__dia=e.dataset.d;e.click();})()`, 1300, `(document.querySelector('.page-scroll-host [data-cal] button[data-d][aria-pressed="true"]')||{dataset:{}}).dataset.d===window.__dia`, `${CAL}.scrollIntoView({block:"center"})`]),
  ["susc vuelve", clic(GX + '[data-gx-tab="movs"]'), 1500, "true"],
  ["toque gas>plan", tab("plan"), 1300, en("plan")], seg("deudas"), seg("metas"), seg("recibos"), ["deudas otra", ...seg("deudas").slice(1)], ["recibos otra", ...seg("recibos").slice(1)],
  ["toque plan>car", tab("cartera"), 1300, en("cartera")], ["cartera baja", { d: [187, 700, 187, 250, 180] }, 1500, `${HOST}.scrollTop>window.__antes+20`, `window.__antes=${HOST}.scrollTop`],
  ["toque car>ini", tab("inicio"), 1300, en("inicio")], ["inicio baja", { d: [187, 700, 187, 250, 180] }, 1500, `${HOST}.scrollTop>window.__antes+20`, `window.__antes=${HOST}.scrollTop`],
  ...[1, 2].flatMap((i) => [["ajustes abre" + i, `window.dispatchEvent(new Event("mc-open-settings"))`, 1500, `!!document.querySelector(".settings-push.open")`], ["ajustes cierra" + i, atras, 1500, `!document.querySelector(".settings-push.open")`]]),
  ...[1, 2].flatMap((i) => [["apuntar abre" + i, clic(".botnav-fab"), 1500, `!!document.querySelector(".v4-exp-sheet")`], ["apuntar cierra" + i, atras, 1500, `!document.querySelector(".v4-exp-sheet")`]]),
  ...[1, 2].flatMap((i) => [["fondo" + i, `__vuelve("hidden")`, 1500, "true"], ["vuelve ini" + i, `__vuelve("visible")`, 4000, "true"]]),
  ["a gastos", tab("gastos"), 1300, en("gastos")], ["fondo3", `__vuelve("hidden")`, 1500, "true"], ["vuelve gas", `__vuelve("visible")`, 4000, "true"],
];
async function dedo(cdp, [x0, y0, x1, y1, ms]) {   const P = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] }).catch(() => {}); P("touchStart", x0, y0); const n = Math.round(ms / 16); let t = performance.now();
  for (let i = 1; i <= n; i++) { t += 16; await duerme(Math.max(0, t - performance.now())); P("touchMove", x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n); } await P("touchEnd"); }
async function una(s, paso, tr) {
  const [nom, hace, ms, ok, antes] = paso, { p, cdp } = s; if (antes) { await p.evaluate(antes); await duerme(300); } let gesto = typeof hace === "object" ? hace.d : null;
  if (String(hace).startsWith("CAL")) { const c = await p.evaluate(`(()=>{const q=${CAL}.getBoundingClientRect();return [q.y,q.height]})()`), y = c[0] + c[1] * 0.6; gesto = hace === "CAL+" ? [350, y, 110, y, 350] : [62, y, 302, y, 350]; }
  if (tr) await tr.empieza(); let t0;
  try { t0 = await p.evaluate(([f]) => { const hace = f ? (0, eval)("(function(){" + f + "\n})") : null; return new Promise((ok, no) => requestAnimationFrame(() => requestAnimationFrame(() => { const t = performance.now(); console.timeStamp("INI"); try { if (hace) hace(); } catch (e) { return no(e); } ok(t); }))); }, [gesto ? "" : hace]);
    if (gesto) await dedo(cdp, gesto); await duerme(ms - (gesto ? gesto[4] : 0)); await p.evaluate(() => { console.timeStamp("FIN"); }); } catch (e) { if (tr) await tr.acaba().catch(() => {}); throw e; }
  const t = tr ? await tr.acaba() : null; await duerme(120);
  const r = await p.evaluate(([t0, ms, ok]) => { const T = window.__todo, fin = t0 + ms, d = T.fr.filter((x) => x[0] > t0 && x[0] - x[1] < fin).map((x) => x[1]), l = T.lt.filter((x) => x[0] + x[1] > t0 && x[0] < fin).map((x) => x[1]); return { ok: !!(0, eval)(ok), n: d.length, malos: d.filter((x) => x > 32).length, peor: Math.round(Math.max(0, ...d)), perd: Math.round(d.reduce((a, x) => a + Math.max(0, x - 16.7), 0)), tarea: Math.round(Math.max(0, ...l)), nodos: document.querySelectorAll("*").length, exp: T.exp, donde: [(document.querySelector(".botnav-tab.active") || { dataset: {} }).dataset.tour, typeof _mcBackStack !== "undefined" ? _mcBackStack.length : -1, Math.round(window.__antes || 0), Math.round((document.querySelector(".page-scroll-host") || {}).scrollTop || 0)].join(",") }; }, [t0, ms, ok]);
  await duerme(350); return { nom, ...r, t };
}
function traza(cdp) { let ev = []; const on = (m) => { ev.push(...m.value); }; return {
  async empieza() { ev = []; cdp.on("Tracing.dataCollected", on); await cdp.send("Tracing.start", { transferMode: "ReportEvents", traceConfig: { includedCategories: ["devtools.timeline", "blink.user_timing", "disabled-by-default-devtools.timeline", "disabled-by-default-v8.cpu_profiler", "v8.execute"] } }); },
  async acaba() { const fin = new Promise((r) => cdp.once("Tracing.tracingComplete", r)); await cdp.send("Tracing.end"); await fin; cdp.off("Tracing.dataCollected", on); return resume(ev); } }; }
function resume(ev) {
  const ts = (m) => ev.find((e) => e.name === "TimeStamp" && e.args.data && e.args.data.message === m), a = ts("INI"), z = ts("FIN"); if (!a || !z) return { falta: 1 };
  const x = ev.filter((e) => e.ph === "X" && e.pid === a.pid && e.tid === a.tid && e.ts + e.dur > a.ts && e.ts < z.ts && e.dur).sort((p, q) => p.ts - q.ts || q.dur - p.dur), pila = [], prop = {};
  for (const e of x) { while (pila.length && pila[pila.length - 1].ts + pila[pila.length - 1].dur <= e.ts) pila.pop(); prop[e.name] = (prop[e.name] || 0) + e.dur; if (pila.length) prop[pila[pila.length - 1].name] -= e.dur; pila.push(e); }
  const nodos = {}, muestras = []; for (const e of ev.filter((e) => e.name === "ProfileChunk")) { const k = e.pid + ":" + e.id, d = e.args.data, cp = d.cpuProfile || {}; nodos[k] = nodos[k] || { n: {}, t: 0 }; for (const n of cp.nodes || []) nodos[k].n[n.id] = n; const pr = ev.find((q) => q.name === "Profile" && q.id === e.id && q.pid === e.pid); if (!nodos[k].t) nodos[k].t = pr ? pr.args.data.startTime : 0; (cp.samples || []).forEach((id, i) => { nodos[k].t += d.timeDeltas[i]; if (nodos[k].t > a.ts && nodos[k].t < z.ts) muestras.push([k, id, d.timeDeltas[i], nodos[k].t]); }); }
  const cuenta = (ini, fin) => { const propio = {}, incl = {}; for (const [k, id, dt, tt] of muestras) { if (tt < ini || tt > fin) continue; let n = nodos[k].n[id], v = new Set(), nm = (q) => q.callFrame.functionName || "(anon " + (q.callFrame.lineNumber + 1) + ":" + q.callFrame.columnNumber + ")"; if (!n || /\((idle|program)\)/.test(n.callFrame.functionName)) continue; propio[nm(n)] = (propio[nm(n)] || 0) + dt; while (n) { const w = nm(n); if (!v.has(w)) { v.add(w); incl[w] = (incl[w] || 0) + dt; } n = nodos[k].n[n.parent]; } } return [top(propio, 14), top(incl, 45)]; };
  const largas = x.filter((e) => /RunTask/.test(e.name) && e.dur > 45e3).sort((p, q) => q.dur - p.dur).slice(0, 9).map((e) => { const dentro = {}; const h = x.filter((q) => q !== e && q.ts >= e.ts && q.ts + q.dur <= e.ts + e.dur); const pl = []; for (const q of h) { while (pl.length && pl[pl.length - 1].ts + pl[pl.length - 1].dur <= q.ts) pl.pop(); dentro[q.name] = (dentro[q.name] || 0) + q.dur; if (pl.length) dentro[pl[pl.length - 1].name] -= q.dur; pl.push(q); }
    const [pr, inc] = cuenta(e.ts, e.ts + e.dur); return { en: Math.round((e.ts - a.ts) / 1e3), ms: Math.round(e.dur / 1e3), dentro: top(dentro, 6), pr, inc }; });
  const est = x.filter((e) => e.name === "UpdateLayoutTree").map((e) => [(e.args && e.args.elementCount) || 0, Math.round(e.dur / 100) / 10]).sort((p, q) => q[1] - p[1]).slice(0, 4).map((e) => e[0] + " elementos " + e[1] + " ms").join(" | ");
  const cae = ts("CAE"); return { cae: cae ? "la cortina ya no esta en +" + Math.round((cae.ts - a.ts) / 1e3) : "", estilo: est, eventos: top(prop, 10), largas };
}
const top = (o, n) => Object.entries(o).map(([k, v]) => [k, Math.round(v / 100) / 10]).filter((e) => e[1] >= 2).sort((p, q) => q[1] - p[1]).slice(0, n).map((e) => e.join(" ")).join(" | ");
const med = (l) => { const o = l.filter((x) => x != null).sort((a, b) => a - b); return o.length ? o[o.length >> 1] : null; }, datos = [], FUERA = {};
di("cartera", TAM, "gastos", GASTOS, "cuenta en", CTA, "cpu x" + CPU, "vueltas", N, "SPEC", process.env.SPEC, "hora", new Date().toISOString());
const LISTA = PASOS.filter((x) => !SOLO.length || SOLO.some((c) => x[0].replace(/ /g, "_").startsWith(c)) || /^(toque|a gastos|susc entra)/.test(x[0]));
async function recorrido(lado, v, conTraza) {
  const s = await abre(LADOS[lado], conTraza), sal = [];
  try {
    await duerme(5000); const q = await s.p.evaluate(() => { const T = window.__todo, f = T.fr.filter((x) => x[0] > T.cae && x[0] < T.cae + 4000).map((x) => x[1]), l = T.lt.filter((x) => x[0] > T.cae - 50 && x[0] < T.cae + 4000).map((x) => x[1]); return { ok: true, cae: Math.round(T.cae), antes: Math.round(Math.max(0, ...T.lt.filter((x) => x[0] < T.cae).map((x) => x[1]))), suma: Math.round(T.lt.filter((x) => x[0] < T.cae).reduce((a, x) => a + x[1], 0)), suma2: Math.round(T.lt.filter((x) => x[0] >= T.cae - 50 && x[0] < T.cae + 4000).reduce((a, x) => a + x[1], 0)), lista: T.lt.filter((x) => x[0] < T.cae + 4000).map((x) => [Math.round(x[0]), Math.round(x[1])]), n: f.length, malos: f.filter((x) => x > 32).length, peor: Math.round(Math.max(0, ...f)), perd: Math.round(f.reduce((a, x) => a + Math.max(0, x - 16.7), 0)), tarea: Math.round(Math.max(0, ...l)), nodos: document.querySelectorAll("*").length, exp: T.exp }; });
    sal.push({ nom: "abrir", ...q, t: s.ta }); await dismissNews(s.p).catch(() => {}); await duerme(500); const tr = conTraza ? traza(s.cdp) : null;
    for (const paso of LISTA) { if (largo(MINUTOS + 3)) break; try { const o = await una(s, paso, tr); sal.push(o); if (!o.ok) for (let k = 0; k < 3 && (await s.p.evaluate(PILA)) > 0; k++) { await s.p.evaluate(atras); await duerme(900); } } catch (e) { sal.push({ nom: paso[0], ok: false, err: String(e.message).split("\n")[0].slice(0, 90) }); }
      if (v === 0 && /^(2a ini>gas|susc reposo|plan-deudas|toque plan>car|ajustes abre1|apuntar abre1)$/.test(paso[0])) await s.p.screenshot({ path: path.join(SAL, `${lado}-${paso[0].replace(/[^a-z0-9]/gi, "_")}.png`) }).catch(() => {}); }
  } finally { await s.b.close(); } return sal;
}
const TOQUES = [];
async function toca(s, sel, retraso, desde) { const { cdp } = s; // un toque de verdad en la pestaña; se mide en la pagina: cuando entra, cuando se atiende y cuando se ve
  const [, x, y] = s.sitios.find((q) => q[0] === sel); if (retraso) await duerme(retraso);
  cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }).catch(() => {}); await duerme(60); cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }).catch(() => {}); }
const OJO = () => { window.__tq = []; const act = () => (document.querySelector(".botnav-tab.active") || { dataset: {} }).dataset.tour; addEventListener("pointerdown", (e) => { const o = { ini: e.timeStamp, oye: performance.now(), de: act(), a: (e.target.closest && e.target.closest(".botnav-tab") || { dataset: {} }).dataset.tour }; window.__tq.push(o); const f = () => { if (act() === o.a) requestAnimationFrame((t) => { o.ve = performance.now(); }); else if (performance.now() - o.oye < 5000) requestAnimationFrame(f); }; requestAnimationFrame(f); }, true); addEventListener("click", (e) => { const o = window.__tq[window.__tq.length - 1]; if (o && !o.clic) o.clic = performance.now(); }, true); };
async function toquesDe(lado, v) { const RET = [0, 400, 800, 1200, 1600], retraso = RET[v % 5], destino = ["gastos", "plan", "cartera"][v % 3];
  const s = await abre(LADOS[lado], false, OJO); try { // la cortina avisa por consola: el sondeo de abre() llega hasta 250 ms tarde
    s.sitios = await Promise.race([s.caida, duerme(9e4)]); if (!s.sitios) { FUERA[lado + " no cae la cortina"] = 1; return; } await toca(s, destino, retraso); await duerme(3500);
    const a = await s.p.evaluate(() => [window.__todo.cae, window.__tq[0]]); if (a[1] && a[1].ve && a[1].a === destino) TOQUES.push({ lado, que: "abrir", retraso, destino, tras: a[1].ini - a[0], oye: a[1].oye - a[1].ini, ve: a[1].ve - a[1].ini }); else FUERA[lado + " toque abrir +" + retraso + " " + JSON.stringify(a[1] || "no llega")] = 1;
    await duerme(2500); let sitio = destino; for (const r of [0, 150, 300, 450, 600]) { await s.p.evaluate(`__vuelve("hidden")`); await duerme(1500); sitio = sitio === "inicio" ? "gastos" : "inicio"; await s.p.evaluate(`window.__tq=[];window.__vt=performance.now();setTimeout(()=>__vuelve("visible"),0)`); await toca(s, sitio, r); await duerme(3000);
      const o = await s.p.evaluate(() => [window.__vt, window.__tq[0]]); if (o[1] && o[1].ve && o[1].a === sitio) TOQUES.push({ lado, que: "volver", retraso: r, destino: sitio, tras: o[1].ini - o[0], oye: o[1].oye - o[1].ini, ve: o[1].ve - o[1].ini }); else FUERA[lado + " toque volver +" + r + " " + JSON.stringify(o[1] || "no llega")] = 1; }
  } finally { await s.b.close(); } }
if (OPC.includes("toque")) { let ult = 0; for (let v = 0; v < N; v++) { const ini = Date.now(); if (v && Date.now() - T0 + ult > MINUTOS * 6e4) { di("PARO en la vuelta", v, "por tiempo"); break; } for (const lado of v % 2 ? Object.keys(LADOS) : Object.keys(LADOS).reverse()) await toquesDe(lado, v); ult = Date.now() - ini; fs.writeFileSync(path.join(SAL, "datos.json"), JSON.stringify(TOQUES)); }
  di("\ntoque | retraso pedido | lado: n | cae a los (ms, mediana) | se atiende a los ms (mediana, max) | se ve la pestaña a los ms (mediana, max)"); const R = (l) => l.map(Math.round);
  for (const que of ["abrir", "volver"]) for (const r of [...new Set(TOQUES.filter((o) => o.que === que).map((o) => o.retraso)), "todos"].sort()) for (const lado of Object.keys(LADOS)) { const x = TOQUES.filter((o) => o.que === que && o.lado === lado && (r === "todos" || o.retraso === r)); if (!x.length) continue; const c = (k) => Math.round(med(x.map((o) => o[k]))), m = (k) => Math.round(Math.max(...x.map((o) => o[k]))); di([que, r, lado, x.length, c("tras"), c("oye") + ", " + m("oye"), c("ve") + ", " + m("ve")].join(" | ")); }
  di("TIRADAS:", JSON.stringify(FUERA, null, 1)); }
else if (TRAZA) for (let v = 0; v < Math.min(N, 2) && !largo(MINUTOS - 5); v++) { for (const lado of Object.keys(LADOS)) for (const o of await recorrido(lado, v, true)) { if (!o.ok) di("TIRADA", o.nom, o.err || o.donde); if (!o.t || o.t.falta || (o.perd < 60 && o.tarea < 90)) continue; di(`\n## ${lado} ${o.nom} vuelta ${v + 1} ok=${o.ok} malos ${o.malos} peor ${o.peor} (con traza, no es medida)`); if (o.t.cae) di(o.t.cae); di("eventos:", o.t.eventos); di("estilo:", o.t.estilo); o.t.largas.forEach((l) => { di(" tarea", l.ms + " ms en +" + l.en, l.dentro); di("   propio:", l.pr); di("   incl:", l.inc); }); } }
else { let ult = 0; for (let v = 0; v < N; v++) { const ini = Date.now(); if (v && Date.now() - T0 + ult > MINUTOS * 6e4) { di("PARO en la vuelta", v, "por tiempo"); break; }
  for (const lado of v % 2 ? Object.keys(LADOS) : Object.keys(LADOS).reverse()) for (const o of await recorrido(lado, v)) { if (o.ok) datos.push({ lado, v, ...o }); else { const k = lado + " " + o.nom + " " + (o.err || "no aterriza en " + o.donde); FUERA[k] = (FUERA[k] || 0) + 1; } }
  ult = Date.now() - ini; fs.writeFileSync(path.join(SAL, "datos.json"), JSON.stringify(datos)); }
  di("\npaso | lado: n | malos>32 (mediana) | peor ms (mediana, max) | ms perdidos | tarea mas larga (mediana) | nodos | escrituras de gastos");
  for (const nom of ["abrir", ...LISTA.map((x) => x[0])]) for (const lado of Object.keys(LADOS)) { const x = datos.filter((o) => o.nom === nom && o.lado === lado); if (!x.length) { di(nom, "|", lado, "SIN MUESTRA"); continue; } const c = (k) => med(x.map((o) => o[k])); di([nom, lado, x.length, c("malos"), c("peor") + ", " + Math.max(...x.map((o) => o.peor)), c("perd"), c("tarea"), c("nodos"), c("exp")].join(" | ") + (nom === "abrir" ? " | cae la cortina " + c("cae") + " ms, tarea antes " + c("antes") + ", suma de tareas antes " + c("suma") + " y despues " + c("suma2") + ", las tres mayores antes " + [0, 1, 2].map((i) => med(x.map((o) => o.lista.filter((q) => q[0] < o.cae).map((q) => q[1]).sort((a, b) => b - a)[i] || 0))).join("/") : "")); }
  for (const lado of Object.keys(LADOS)) datos.filter((o) => o.nom === "abrir" && o.lado === lado).slice(0, 3).forEach((o) => di("tareas", lado, "cortina en", o.cae, o.lista.map((q) => "+" + q[0] + ":" + q[1]).join(" ")));
  di("\nTIRADAS:", JSON.stringify(FUERA, null, 1)); }
di("minutos", ((Date.now() - T0) / 6e4).toFixed(1)); process.exit(0);
