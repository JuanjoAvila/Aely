/* SPEC = "<gesto> [solo] [n4] [r4] [x6] [e1500|e12000] [c=caso,caso]"; "unit" = unitarias. Un caso que falla se apunta y sigue; a los 12 min deja de medir y lo dice.
   Tirones de tres gestos: fotogramas de más de 32 ms al abrir Ajustes, los apartados de Plan y el concepto de Apuntar.
   A/B en la misma máquina: base = el commit de la beta, rama = lo que hay delante. CPU x6 por CDP. Datos inventados. */
import { PARCHE } from "./parche.mjs";
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { execSync } from "node:child_process";
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const req = createRequire(path.resolve("package.json")), { chromium } = req("@playwright/test");
const { seedLoggedInDashboard, dismissNews } = await import(pathToFileURL(path.resolve("e2e/fixtures.mjs")));
const SAL = path.resolve(process.argv[2]), [GESTO, ...OPC] = (process.env.SPEC || "ajustes").split(" "), T = process.env.RUNNER_TEMP || "/tmp";
const N = +(OPC.find((x) => /^n\d/.test(x)) || "n5").slice(1), CPU = +(OPC.find((x) => /^x\d/.test(x)) || "x6").slice(1), AB = !OPC.includes("solo"), GASTOS = 6000, REP = +(OPC.find((x) => /^r\d/.test(x)) || "r4").slice(1), ESP = +(OPC.find((x) => /^e\d/.test(x)) || "e12000").slice(1), SOLO = (OPC.find((x) => x.startsWith("c=")) || "").slice(2).split(",").filter(Boolean), T0 = Date.now();
fs.mkdirSync(SAL, { recursive: true }); const LOG = []; const di = (...a) => { const s = a.join(" "); console.log(s); LOG.push(s); fs.writeFileSync(path.join(SAL, "salida.txt"), LOG.join("\n")); };
const duerme = (ms) => new Promise((r) => setTimeout(r, ms));
const TIPO = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const sirve = (dir) => new Promise((ok) => { const s = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split("?")[0]); if (u.endsWith("/")) u += "index.html";
  fs.readFile(path.join(dir, u), (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": TIPO[path.extname(u)] || "application/octet-stream" }); r.end(b); }); }).listen(0, "127.0.0.1", () => ok("http://127.0.0.1:" + s.address().port + "/")); });
if (GESTO === "unit") { // Las que leen la fuente o la pagina legible. La que falle se repite en la beta: solo cuenta la que alli pasa.
  const { spawn } = await import("node:child_process"), leg = path.join(T, "legible", "index.html"); fs.copyFileSync("public/index.html", path.join(T, "min-unit.html")); fs.copyFileSync(leg, "public/index.html");
  const corre = (f, cwd) => new Promise((ok) => { let o = ""; const h = spawn("node", ["tests/" + f], { cwd }); const tm = setTimeout(() => h.kill("SIGKILL"), 240e3); h.stdout.on("data", (d) => o += d); h.stderr.on("data", (d) => o += d); h.on("close", (c) => { clearTimeout(tm); ok([c, o]); }); });
  const todas = async (l, cwd) => { const res = {}, cola = [...l]; await Promise.all([1, 2, 3, 4].map(async () => { while (cola.length) { const f = cola.shift(); res[f] = await corre(f, cwd); } })); return res; };
  const l = fs.readdirSync("tests").filter((f) => f.endsWith(".test.mjs") && /shell\.html|11-app-main|load-pure-logic|relevant-tests/.test(fs.readFileSync("tests/" + f, "utf8")));
  const a = await todas(l, "."), mal = l.filter((f) => a[f][0] !== 0); di("unitarias", l.length, "rojas", mal.length, mal.join(" ")); let nuevas = [];
  if (mal.length) { const B = path.join(T, "base"); execSync(`git worktree add --detach ${B} HEAD^ && cp -r node_modules ${B}/ && cd ${B} && npm run build`, { stdio: "ignore" }); const b = await todas(mal, B); nuevas = mal.filter((f) => b[f][0] === 0); di("rojas tambien en la beta:", mal.filter((f) => b[f][0] !== 0).join(" ")); }
  di("ROJAS NUEVAS", nuevas.length, nuevas.join(" ")); for (const f of nuevas) di("\n## " + f + "\n" + a[f][1].slice(-3000));
  fs.copyFileSync(path.join(T, "min-unit.html"), "public/index.html"); process.exit(nuevas.length ? 1 : 0); }
const LADOS = { rama: await sirve("public") };
if (AB) { const B = path.join(T, "base"); execSync(`git worktree add --detach ${B} HEAD`, { stdio: "ignore" }); execSync("git apply -R -", { cwd: B, input: PARCHE }); di("BASE = CAPA SOLA, ficheros sin budW (tocan 3):", execSync("git status --porcelain -- src", { cwd: B }).toString().trim().split("\n").length); execSync(`cp -r node_modules ${B}/ && cd ${B} && npm run build && node scripts/minify-html.mjs && node scripts/csp-sellar.mjs`, { stdio: "ignore" }); LADOS.base = await sirve(path.join(B, "public")); }
function cartera(hoy = Date.now()) {
  const D = 864e5, iso = (d) => new Date(d).toISOString(), ymd = (n) => iso(hoy - n * D).slice(0, 10), uuid = (i) => `550e8400-e29b-41d4-a716-44665544${String(i).padStart(4, "0")}`;
  const com = ["Supermercado Uno", "Bar Dos", "Gasolinera Tres", "Tienda Cuatro", "Farmacia Cinco", "Cine Seis", "Panaderia Siete", "Metro Ocho", "Libreria Nueve", "Ropa Diez"], cat = ["super", "bares", "transporte", "compras", "salud", "ocio", "super", "transporte", "compras", "ropa"], ent = ["sabadell", "caixabank", "revolut", "trade_republic"];
  const expenses = [], cloud = [];
  for (let i = 0; i < GASTOS; i++) { const sueldo = i % 250 === 0, amount = sueldo ? -2100 : +(((i * 37) % 9000) / 100 + 1.2).toFixed(2);
    const e = { id: uuid(GASTOS - i), date: iso(hoy - (i * 730 / GASTOS) * D - 36e5), amount, merchant: sueldo ? "Nomina inventada" : com[i % 10] + (i % 4 ? "" : " " + (i % 17)), category: sueldo ? "ingreso" : cat[i % 10], ent: sueldo ? "sabadell" : ent[i % 4], source: "manual" };
    if (i % 9 === 0) e.note = "Concepto inventado " + i; expenses.push(e);
    cloud.push({ id: e.id, user_id: "e2e-user", fecha: e.date, importe: amount, comercio: e.merchant, cat: e.category, source: "manual:" + e.ent, no_card: false, _e2ePullVisible: true }); }
  const [y, m] = ymd(0).split("-").map(Number), hist = (v, p) => Array.from({ length: 400 }, (_, i) => ({ day: ymd(399 - i), value: v + i * p }));
  return { __cloudRows: { expenses: cloud }, budget: 1400, settings: { autoPrices: false, theme: "green", lang: "es", budgetCycle: true, globito: true },
    accounts: [["sab", "sabadell", "Cuenta corriente", 3200.5, "diario"], ["cx", "caixabank", "Cuenta comun", 1850, "fijos"], ["rv", "revolut", "Viajes", 420, "diario"], ["ah", "myinvestor", "Ahorro", 12500, "ahorro"], ["cash", "efectivo", "Efectivo", 90, "diario"]].map(([id, ent, name, value, role]) => ({ id, ent, name, value, role, spendFrom: role === "diario" })),
    accountBalanceHistory: { "acc:sab": hist(2000, 3), "acc:cx": hist(900, 2.4), "acc:ah": hist(8000, 11) }, history: Array.from({ length: 365 }, (_, i) => ({ d: ymd(364 - i), v: 90000 + i * 41 })),
    investments: Array.from({ length: 10 }, (_, i) => ({ id: "i" + i, ent: ["trade_republic", "myinvestor", "degiro"][i % 3], name: "Fondo inventado " + i, value: 1500 + i * 420, cost: 1300 + i * 400 })),
    debts: Array.from({ length: 6 }, (_, i) => ({ id: "d" + i, ent: "familia", name: "Deuda inventada " + i, value: [146000, 9800, 1200, 640, 2300, 380][i], original: [180000, 15000, 2400, 900, 4000, 760][i], monthly: [612, 210, 100, 80, 120, 38][i], day: 1 + i * 4, asOf: y * 12 + m - 1, account: "sab" })),
    fixed: Array.from({ length: 14 }, (_, i) => ({ id: "f" + i, name: ["Luz", "Agua", "Gas", "Internet", "Movil", "Comunidad", "Seguro casa", "Seguro coche", "Gimnasio", "Musica", "Series", "Colegio", "Parking", "Alarma"][i], amount: 12 + i * 7.5, freq: "mes", day: 1 + (i * 2) % 27, account: i % 2 ? "sabadell" : "caixabank", ...(i < 4 ? { paidYm: y * 12 + m + 1, paidDay: 1 + i * 2 } : i === 13 ? { pausedFrom: y * 12 + m - 1, pausedUntil: y * 12 + m + 1 } : {}) })),
    flows: [{ id: "nom", kind: "income", name: "Nomina", amount: 2100, to: "sabadell", day: 28 }],
    goals: Array.from({ length: 5 }, (_, i) => ({ id: "g" + i, name: "Meta inventada " + i, emoji: "🎯", target: 1000 * (i + 1), saved: 220 * (i + 1), done: false, createdAt: iso(hoy - (200 - i * 10) * D) })), expenses, lastBackup: ymd(0) };
}
const MOVIL = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "es-ES", timezoneId: "Europe/Madrid", serviceWorkers: "block" };
async function abre(url, espera) {
  const b = await chromium.launch(), c = await b.newContext(MOVIL), p = await c.newPage(); p.on("pageerror", (e) => di("PAGEERROR", e.message));
  await c.route((u) => !u.href.startsWith(url) && /^https?:/.test(u.protocol), (r) => r.abort());
  await seedLoggedInDashboard(p, cartera());
  // Toda la vida de la pagina: fotogramas largos contados desde que cae la cortina, para saber si el tiron del arranque cae antes, dentro o despues del toque.
  await p.addInitScript(() => { const T = window.__todo = { l: [], cae: 0, toque: 0 }; let a = 0; const f = (t) => { if (!T.cae && window.__mcSplashGone && !document.getElementById("mc-load")) T.cae = t; if (a && T.cae && t - a > 32) T.l.push([Math.round(a), Math.round(t - a)]); a = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const cdp = await c.newCDPSession(p); await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });
  await p.goto(url, { waitUntil: "domcontentloaded" }); await p.waitForFunction(() => window.__mcSplashGone && !document.getElementById("mc-load"), null, { timeout: 90e3, polling: 250 });
  await dismissNews(p).catch(() => {}); await duerme(espera);
  await p.evaluate(() => { window.__mide = (fn, ms) => new Promise((ok, no) => { const tope = setTimeout(() => no(new Error("TOPE: sin fotogramas")), ms + 15e3); const d = []; let ant = 0, t0 = 0, i = 0;
    const f = (t) => { if (ant && t0) d.push(+(t - ant).toFixed(1)); ant = t; if (++i === 4) { t0 = performance.now(); console.timeStamp("INI"); window.__todo.toque = window.__todo.toque || t0; try { fn(); } catch (e) { clearTimeout(tope); return no(e); } } if (t0 && performance.now() - t0 > ms) { console.timeStamp("FIN"); clearTimeout(tope); return ok(d); } requestAnimationFrame(f); }; requestAnimationFrame(f); }); });
  return { b, p, cdp };
}
const toca = async (cdp, x, y) => { await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }); await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); };
const clic = (s) => `(()=>{const e=[...document.querySelectorAll(${JSON.stringify(s)})].find(e=>e.offsetParent!==null||e.getClientRects().length);if(!e)throw new Error("FALTA "+${JSON.stringify(s)});e.click();})()`;
const R = '.v4-plan [data-seg="recibos"] ', atras = "history.back()";
const KB = `(()=>{ if(window.__teclado) return; const ev=new EventTarget(), vv={height:innerHeight,offsetTop:0,scale:1,addEventListener:ev.addEventListener.bind(ev),removeEventListener:ev.removeEventListener.bind(ev)};
 Object.defineProperty(window,"visualViewport",{configurable:true,get:()=>vv}); let alto=0;
 window.__teclado=(px,espera)=>{ const desde=alto; let i=0; const paso=()=>{ i++; alto=Math.round(desde+(px-desde)*i/5); vv.height=innerHeight-alto; ev.dispatchEvent(new Event("resize")); if(i===5) ev.dispatchEvent(new Event("scroll")); else setTimeout(paso,50); }; setTimeout(paso,espera||60); }; })()`;
const CASOS = {
  ajustes: { prepara: [], lista: [
    ["quieto", "0", "0"], ["ajustes", `window.dispatchEvent(new Event("mc-open-settings"))`, atras],
    ["cerrar", atras, "0", `window.dispatchEvent(new Event("mc-open-settings"))`],
    ["perfil", clic(".v4-avatar"), atras], ["perfil-ajustes", clic('[data-act="perfil-ajustes"]'), atras, clic(".v4-avatar")], ["dedo", "DEDO", atras]] },
  plan: { prepara: [clic('.botnav-tab[data-tour="plan"]')], lista: [
    ["quieto", "0", "0"], ["deudas", clic('.v4-plan-tabs [data-seg="deudas"]'), clic('.v4-plan-tabs [data-seg="recibos"]')], ["metas", clic('.v4-plan-tabs [data-seg="metas"]'), clic('.v4-plan-tabs [data-seg="recibos"]')],
    ["recibos", clic('.v4-plan-tabs [data-seg="recibos"]'), "0", clic('.v4-plan-tabs [data-seg="deudas"]')],
    ["llega", clic(R + '[data-testid="plan-llega"]'), atras], ["todos", clic(R + '[data-testid="plan-todos"]'), atras], ["pagados", clic(R + '[data-testid="plan-paid"] .pr6-paid-h'), clic(R + '[data-testid="plan-paid"] .pr6-paid-h')],
    ["mes", clic(R + '[data-testid="plan-mes-nav"]'), clic(R + '[data-testid="plan-mes-nav"]')], ["reparto", clic(R + '[data-testid="plan-reparto-chip"]'), atras],
    ["deuda", clic("[data-debt-id]"), atras, clic('.v4-plan-tabs [data-seg="deudas"]')], ["meta", clic("[data-goal-id]"), atras, clic('.v4-plan-tabs [data-seg="metas"]')]] },
  concepto: { prepara: [clic('.botnav-tab[data-tour="gastos"]'), clic(".botnav-fab"), KB], lista: [
    ["quieto", "0", "0"], ["concepto-sin-teclado", `document.querySelector(".v4-ficha-concept-area").focus()`, "document.activeElement.blur()"],
    ["concepto", `(document.querySelector(".v4-ficha-concept-area").focus(),__teclado(340))`, "(document.activeElement.blur(),__teclado(0))"],
    ["listo", "(document.activeElement.blur(),__teclado(0))", "0", `(document.querySelector(".v4-ficha-concept-area").focus(),__teclado(340))`]] },
};
const G = CASOS[GESTO]; G.lista = G.lista.filter((c) => c[0] === "quieto" || !SOLO.length || SOLO.includes(c[0]));
if (ESP < 5000) G.lista = G.lista.filter((c) => ["quieto", "ajustes"].includes(c[0]));
const largo = (min) => Date.now() - T0 > min * 6e4;
async function una(s, caso, traza) {
  const [nom, abrir, cerrar, antes] = caso, { p, cdp } = s; if (antes) { await p.evaluate(antes); await duerme(1200); }
  let d;
  if (traza) await traza.empieza();
  try {
  if (abrir === "DEDO") { const m = p.evaluate((ms) => window.__mide(() => {}, ms), 1600); await duerme(150); const P = (type, x) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: 200 }] });
    await P("touchStart", 60); for (let i = 1; i <= 18; i++) { await P("touchMove", 60 + i * 15); await duerme(16); } await P("touchEnd"); d = await m; }
  else d = await p.evaluate(([f, ms]) => window.__mide(new Function(f), ms), [abrir, 1100]);
  } catch (e) { if (traza) await traza.acaba().catch(() => {}); throw e; }
  const t = traza ? await traza.acaba() : null;
  if (ESP < 5000 && !traza) { await duerme(3000); const q = await p.evaluate(() => window.__todo); di("VIDA", s.lado || "", nom, "toque +" + Math.round(q.toque - q.cae), "perdido", q.l.reduce((a, x) => a + x[1] - 17, 0), q.l.map((x) => "+" + Math.round(x[0] - q.cae) + ":" + x[1]).join(" ")); }
  await duerme(300); await p.evaluate(cerrar); await duerme(1300); return { nom, d, t };
}
// Traza: qué ocupa el hilo principal entre INI y FIN, y qué funciones (muestreo de V8).
function traza(cdp) { let ev = []; const on = (m) => { ev.push(...m.value); }; return {
  async empieza() { ev = []; cdp.on("Tracing.dataCollected", on); await cdp.send("Tracing.start", { transferMode: "ReportEvents", traceConfig: { includedCategories: ["devtools.timeline", "blink.user_timing", "disabled-by-default-devtools.timeline", "disabled-by-default-v8.cpu_profiler", "v8.execute"] } }); },
  async acaba() { const fin = new Promise((r) => cdp.once("Tracing.tracingComplete", r)); await cdp.send("Tracing.end"); await fin; cdp.off("Tracing.dataCollected", on); return resume(ev); } }; }
function resume(ev) {
  const ts = (m) => ev.find((e) => e.name === "TimeStamp" && e.args.data && e.args.data.message === m), a = ts("INI"), z = ts("FIN"); if (!a || !z) return { falta: 1 };
  const x = ev.filter((e) => e.ph === "X" && e.pid === a.pid && e.tid === a.tid && e.ts + e.dur > a.ts && e.ts < z.ts && e.dur).sort((p, q) => p.ts - q.ts || q.dur - p.dur), pila = [], prop = {};
  for (const e of x) { while (pila.length && pila[pila.length - 1].ts + pila[pila.length - 1].dur <= e.ts) pila.pop(); prop[e.name] = (prop[e.name] || 0) + e.dur; if (pila.length) prop[pila[pila.length - 1].name] -= e.dur; pila.push(e); }
  const largas = x.filter((e) => /RunTask/.test(e.name) && e.dur > 25e3).map((e) => { const dentro = {}; const h = x.filter((q) => q !== e && q.ts >= e.ts && q.ts + q.dur <= e.ts + e.dur); const pl = []; for (const q of h) { while (pl.length && pl[pl.length - 1].ts + pl[pl.length - 1].dur <= q.ts) pl.pop(); dentro[q.name] = (dentro[q.name] || 0) + q.dur; if (pl.length) dentro[pl[pl.length - 1].name] -= q.dur; pl.push(q); }
    return { en: Math.round((e.ts - a.ts) / 1e3), ms: Math.round(e.dur / 1e3), dentro: top(dentro, 6) }; });
  // Perfil: nodos por perfil, tiempo propio e inclusivo.
  const nodos = {}, muestras = []; for (const e of ev.filter((e) => e.name === "ProfileChunk")) { const k = e.pid + ":" + e.id, d = e.args.data, cp = d.cpuProfile || {}; nodos[k] = nodos[k] || { n: {}, t: 0 }; for (const n of cp.nodes || []) nodos[k].n[n.id] = n; const pr = ev.find((q) => q.name === "Profile" && q.id === e.id && q.pid === e.pid); if (!nodos[k].t) nodos[k].t = pr ? pr.args.data.startTime : 0; (cp.samples || []).forEach((id, i) => { nodos[k].t += d.timeDeltas[i]; if (nodos[k].t > a.ts && nodos[k].t < z.ts) muestras.push([k, id, d.timeDeltas[i], nodos[k].t]); }); }
  const propio = {}, incl = {}; for (const [k, id, dt] of muestras) { let n = nodos[k].n[id], v = new Set(), nm = (q) => (q.callFrame.functionName || "(anon)") + ":" + (q.callFrame.lineNumber + 1) + ":" + q.callFrame.columnNumber; if (!n || /\((idle|program)\)/.test(n.callFrame.functionName)) continue; propio[nm(n)] = (propio[nm(n)] || 0) + dt; while (n) { const w = nm(n); if (!v.has(w)) { v.add(w); incl[w] = (incl[w] || 0) + dt; } n = nodos[k].n[n.parent]; } }
  const est = x.filter((e) => e.name === "UpdateLayoutTree").map((e) => [(e.args && e.args.elementCount) || 0, Math.round(e.dur / 100) / 10]).sort((p, q) => q[0] - p[0]).slice(0, 4).map((e) => e[0] + " elementos " + e[1] + " ms").join(" | ");
  return { estilo: est, eventos: top(prop, 12), largas, propio: top(propio, 15), incl: top(incl, 45) };
}
const top = (o, n) => Object.entries(o).map(([k, v]) => [k, Math.round(v / 100) / 10]).filter((e) => e[1] >= 1).sort((p, q) => q[1] - p[1]).slice(0, n).map((e) => e.join(" ")).join(" | ");
const med = (l) => { const o = [...l].sort((a, b) => a - b); return o.length ? o[o.length >> 1] : null; }, datos = [];
di("gesto", GESTO, "cpu x" + CPU, "vueltas", N, "gastos", GASTOS, "hora", new Date().toISOString());
// Recien abierta la app cada caso va en su propia sesion y una sola vez: el segundo ya no seria «recien abierta».
const GRUPOS = ESP < 5000 ? G.lista.map((c) => [c]) : [G.lista], VECES = ESP < 5000 ? 1 : REP;
vueltas: for (let v = 0; v < N; v++) for (const lado of v % 2 ? Object.keys(LADOS) : Object.keys(LADOS).reverse()) for (const grupo of GRUPOS) {
  if (largo(12)) { di("CORTADO por tiempo en la vuelta", v, lado, "(la vuelta a medias se quita de la tabla)"); for (let i = datos.length - 1; i >= 0; i--) if (datos[i].v === v) datos.splice(i, 1); break vueltas; }
  const s = await abre(LADOS[lado], ESP); s.lado = lado; try { for (const a of G.prepara) { await s.p.evaluate(a); await duerme(1500); } if (GESTO === "plan") await duerme(6000);
    for (const caso of grupo) for (let r = 0; r < VECES; r++) { try { const o = await una(s, caso); datos.push({ lado, v, espera: ESP, r, nom: o.nom, d: o.d }); } catch (e) { di("NO", caso[0], String(e.message).split("\n")[0]); break; } }
    if (v === 0) await s.p.screenshot({ path: path.join(SAL, `fin-${lado}-${grupo[grupo.length - 1][0]}.png`) });
  } finally { await s.b.close(); } }
fs.writeFileSync(path.join(SAL, "datos.json"), JSON.stringify(datos));
di("\ncaso | espera | vez | lado | n | fotogramas>32 (mediana, media) | peor ms (mediana, max) | ms perdidos sobre 16,7 (mediana)");
for (const [nom] of G.lista) for (const espera of [ESP]) for (const vez of ["1a", "resto"]) for (const lado of Object.keys(LADOS)) { const x = datos.filter((o) => o.nom === nom && o.espera === espera && o.lado === lado && (vez === "1a") === (o.r === 0)); if (!x.length) continue;
  const c = x.map((o) => o.d.filter((q) => q > 32).length), mx = x.map((o) => Math.max(...o.d)), pe = x.map((o) => o.d.reduce((a, q) => a + Math.max(0, q - 16.7), 0));
  di([nom, espera, vez, lado, x.length, med(c) + ", " + (c.reduce((a, q) => a + q, 0) / c.length).toFixed(2), Math.round(med(mx)) + ", " + Math.round(Math.max(...mx)), Math.round(med(pe))].join(" | ")); }
di("\nTRAZAS (aparte; sus tiempos no valen como medida)");
for (const lado of Object.keys(LADOS)) { if (largo(15)) { di("SIN TRAZA de", lado, "por tiempo"); break; } const s = await abre(LADOS[lado], ESP); try { for (const a of G.prepara) { await s.p.evaluate(a); await duerme(1500); } if (GESTO === "plan") await duerme(6000); const t = traza(s.cdp);
  for (const caso of ESP < 5000 ? G.lista.slice(-1) : G.lista) for (let r = 0; r < (ESP < 5000 ? 1 : 2) && !largo(17); r++) try { const o = await una(s, caso, t); di(`\n## ${lado} ${o.nom} vez ${r + 1}`); if (o.t.falta) { di("sin marcas"); continue; } di("eventos:", o.t.eventos); di("estilo:", o.t.estilo); o.t.largas.forEach((l) => di("tarea", l.ms + " ms en +" + l.en, l.dentro)); di("propio:", o.t.propio); di("incl:", o.t.incl); } catch (e) { di("NO traza", caso[0], String(e.message).split("\n")[0]); }
  } finally { await s.b.close(); } }
const faltan = G.lista.map((c) => c[0]).filter((n) => !datos.some((o) => o.nom === n)); di(faltan.length ? "SIN MEDIR: " + faltan.join(" ") : "TODO MEDIDO"); process.exit(faltan.length ? 1 : 0);
