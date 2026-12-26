/* La Ayuda y el informe del mes van fuera del index: con la red lenta pasa un rato entre el toque y tener con qué abrirlos
   (Chatin, 23/12/2026). Se abrían con las cifras del toque, encima de otra pantalla, con la sesión ya cerrada, y el informe
   pedido el 31 a las 23:59 salía de enero. Fuente real; el reloj, la llegada del fichero y el lienzo los lleva la prueba.
   AELY_SOURCE_REF=<sha> la corre contra una revisión anterior. */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { createLogicSandbox, extractPureLogicSource } from "../scripts/load-pure-logic.mjs";

const RAIZ = fileURLToPath(new URL("..", import.meta.url)), REF = process.env.AELY_SOURCE_REF;
function lee(f) {
  if (!REF) return fs.readFileSync(new URL("../" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const r = spawnSync("git", ["-C", RAIZ, "show", REF + ":" + f], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  assert.equal(r.status, 0, f); return r.stdout.replace(/\r\n/g, "\n");
}
const partes = lee("src/shell.html").split("<!--MC_APP_SCRIPT-->");
const PURA = extractPureLogicSource(partes[0] + JSON.parse(lee("src/build-order.json")).map((f) => lee("src/modules/" + f).replace(/\n?$/, "\n")).join("").trimEnd() + partes[1]);
const AYUDA = lee("src/modules/16-help-assistant.js"), INFORME = lee("src/lazy/informe.js");
// Lo que App deja a mano al pintarse, sacado de App: el estado con la despensa al día (`vista`) y sus líneas de MC_ASIST.
const APP = lee("src/modules/11-app-main.js"), DESPENSA = lee("src/lazy/despensa-oferta.js");
const VISTA = /const vista=useMemo\((function\(\)\{[\s\S]*?\n  \}),\[state,despVista\]\);/.exec(APP)[1], DEJA = APP.match(/^  (?:MC_ASIST\.\w+=\w+; ?)+$/gm).join("\n");
const respira = async () => { for (let i = 0; i < 6; i++) await new Promise(setImmediate); };
const ms = (s) => Date.parse(s);

function movil(ahora, estado) {
  const M = { ahora, letras: [], hojas: [], avisos: [], blobs: [], pedidas: [], preguntas: [], guardados: [], tab: "inicio" };
  class Reloj extends Date { constructor(...a) { super(...(a.length ? a : [M.ahora])); } static now() { return M.ahora; } }
  const g = new Proxy({ createLinearGradient: () => ({ addColorStop() {} }), measureText: () => ({ width: 1 }), fillText: (s) => M.letras.push(String(s)) }, { get: (o, k) => k in o ? o[k] : () => {} });
  const base = createLogicSandbox(), oyen = {};
  // React de bolsillo: un hueco por gancho y por componente, sin repintar solo.
  let huecos = [], i = 0;
  const React = { ...base.React, createElement: (que, p, ...hijos) => ({ que, p, hijos }),
    useState: (v) => { const h = huecos, k = i++; if (!(k in h)) h[k] = typeof v === "function" ? v() : v; return [h[k], (x) => { h[k] = typeof x === "function" ? x(h[k]) : x; }]; },
    useRef: (v) => { const k = i++; if (!(k in huecos)) huecos[k] = { current: v }; return huecos[k]; },
    useEffect: (f) => { const k = i++; if (!(k in huecos)) huecos[k] = f() || true; } };
  // Un historial de una sola pestaña: basta para que `_mcBackAdd` y `_mcBackDrop` pongan y quiten su entrada.
  const pila = [null], historial = { get state() { return pila[pila.length - 1]; }, get length() { return pila.length; },
    pushState: (e) => { pila.push(e); }, replaceState: (e) => { pila[pila.length - 1] = e; }, back: () => setTimeout(() => { if (pila.length > 1) pila.pop(); if (oyen.popstate) oyen.popstate({ state: historial.state }); }, 0) };
  const c = M.c = createLogicSandbox({ React, history: historial, location: { href: "https://app.test/" }, Date: Reloj, Path2D: class {}, File: undefined, URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} },
    setInterval: () => 1, clearInterval() {},
    document: { ...base.document, activeElement: null, querySelector: (s) => s === ".botnav-tab.active" ? { getAttribute: () => M.tab } : null,
      createElement: (q) => q === "canvas" ? { getContext: () => g, toBlob: (f) => M.blobs.push(f) } : base.document.createElement() } });
  c.window.addEventListener = (n, f) => { oyen[n] = f; }; c.window.removeEventListener = () => {};
  for (const n of ["HelpAssistant", "ChatArdilla"]) Object.defineProperty(c.window, n, { get: () => c[n] }); // en el navegador son el mismo objeto
  vm.runInNewContext(PURA, c); vm.runInContext(AYUDA, c); vm.runInContext(DESPENSA, c);
  vm.runInContext("informeMes=undefined; _mcBackStack=[]; trozosCalienta=function(){};", c);
  c.trozoCarga = (src) => new Promise((ok, no) => M.pedidas.push({ src, no, ok: () => {
    if (src === "informe.js") vm.runInContext(INFORME.replace("function informeMes(", "informeMes=function("), c); 
    c.saveMonthReport = () => M.guardados.push(1); ok(); } }));
  c.askConfirm = (o) => new Promise((ok) => M.preguntas.push({ o, ok }));
  M.usuario = (u) => vm.runInContext("mcMiUid=" + JSON.stringify(u), c); M.usuario("a");
  M.capa = (x) => vm.runInContext(x ? "_mcBackStack.push({})" : "_mcBackStack.pop()", c);
  M.atras = () => vm.runInContext("_mcBackStack", c);
  M.vuelve = async () => { await respira(); historial.back(); await new Promise((r) => setTimeout(r, 5)); };
  // Cada estado nuevo repinta App, como en el móvil.
  const app = vm.runInContext("(function(state,totals){ const despVista=despensaVista(state,null), vista=(" + VISTA + ")();\n" + DEJA + "\nreturn vista; })", c);
  let guardado; M.vivo = { get current() { return guardado; }, set current(s) { guardado = s; M.vista = app(s, { netWorth: 1000 }); } };
  M.vivo.current = estado; vm.runInContext("MC_ASIST", c).st = M.vivo;
  const pinta = (f, h) => { huecos = h; i = 0; return f(); }, hHoja = [], hEspera = [];
  M.ve = () => pinta(c.HelpHost, hHoja);
  M.espera = () => { const v = M.ve(); return v && v.que && v.que.name === "EsperaToque" ? pinta(v.que, hEspera) : null; };
  // La hoja abierta, con lo que contestaría; `null` si no la hay.
  M.hoja = () => { const v = M.ve(), p = v && v.p; return p && p.p && (!p.src || typeof c.HelpAssistant === "function") && v.que.name !== "EsperaToque" ? p.p : null; };
  M.ve(); M.espera();
  M.pregunta = () => oyen["mc-open-help"]({ detail: c.helpOpenDetail(M.vivo.current, { netWorth: 1000 }, null) });
  M.informe = (opt) => c.shareMonthReport(M.vista, { netWorth: 1000 }, (x) => M.avisos.push(x), opt);
  M.llega = async () => { for (const p of M.pedidas.splice(0)) p.ok(); c.HelpAssistant = c.ChatArdilla = function () {}; await respira(); };
  // Solo uno de los ficheros: llega, o falla con la red caída.
  M.uno = (src) => { const n = M.pedidas.findIndex((p) => p.src === src); assert.ok(n >= 0, "se pide " + src); return M.pedidas.splice(n, 1)[0]; };
  M.pedidos = () => M.pedidas.map((p) => p.src).sort();
  M.blob = async () => { for (const f of M.blobs.splice(0)) f({}); await respira(); };
  return M;
}
const gasto = (date, amount) => ({ id: date, date, amount, merchant: "Super inventado", category: "super", ent: "sabadell", source: "manual" });
const estado = (expenses = [], mas = {}) => ({ budget: 900, settings: { lang: "es", expenseBanks: ["sabadell"] }, accounts: [{ id: "s", ent: "sabadell", value: 1000, role: "diario", spendFrom: true }], expenses, fixed: [], debts: [], ...mas });
const DIA = ms("2026-12-15T12:00:00+01:00"), NOCHE = ms("2026-12-31T23:59:58+01:00"), ENERO = ms("2027-01-01T00:00:02+01:00");
const escrito = (M) => M.letras.join(" | ").replace(/\u00a0/g, " ");

/* ---- La Ayuda ---- */
test("ayuda: lo apuntado mientras espera cuenta en la respuesta", async () => {
  const M = movil(DIA, estado()); M.pregunta(); M.vivo.current = estado([gasto("2026-12-15T11:00:00Z", 12)]);
  await M.llega(); assert.equal(M.hoja().snap.remaining, 888);
});
const FUERA = { "se va a otra pestaña": (M) => { M.tab = "gastos"; }, "abre otra hoja encima": (M) => M.capa(true), "cierra la sesión": (M) => M.usuario(null), "entra otra cartera": (M) => M.usuario("b") };
for (const [que, hace] of Object.entries(FUERA)) test("ayuda: si mientras espera " + que + ", no se abre", async () => {
  const M = movil(DIA, estado()); M.pregunta(); hace(M); await M.llega(); assert.equal(M.hoja(), null); assert.equal(M.preguntas.length, 0);
});
test("ayuda: la espera se ve, se puede cancelar y no abre después", async () => {
  const M = movil(DIA, estado()); M.pregunta(); assert.equal(M.espera(), null, "con la red normal no parpadea");
  M.ahora += 400; const v = M.espera(); assert.ok(v, "a los 0,4 s se ve"); v.hijos[1].p.onClick();
  assert.equal(M.espera(), null); await M.llega(); assert.equal(M.hoja(), null);
});
test("ayuda: sin red pregunta si se prueba otra vez, y al decir que sí abre con lo de ahora", async () => {
  const M = movil(DIA, estado()); M.pregunta(); assert.deepEqual(M.pedidos(), ["ayuda.js", "chat.js"], "se piden los dos al tocar, una vez cada uno");
  M.uno("ayuda.js").no(new Error("red")); await respira(); assert.equal(M.preguntas.length, 1);
  M.vivo.current = estado([gasto("2026-12-15T11:00:00Z", 12)]); M.preguntas[0].ok(true); await new Promise((r) => setTimeout(r, 5)); await M.llega();
  assert.equal(M.hoja().snap.remaining, 888);
});
test("ayuda: con los dos ficheros ya cargados abre en el mismo toque, sin pedir nada", () => {
  const M = movil(DIA, estado()); M.c.HelpAssistant = M.c.ChatArdilla = function () {}; M.pregunta(); assert.equal(M.hoja().snap.remaining, 900); assert.equal(M.hoja().chat, true);
  assert.equal(M.espera(), null); assert.deepEqual([M.pedidas.length, M.atras().length], [0, 0]);
});
test("ayuda: «atrás» mientras espera la cancela, sin dejar entradas puestas", async () => {
  const M = movil(DIA, estado()); M.pregunta(); assert.equal(M.atras().length, 1, "hay a qué volver");
  await M.vuelve(); assert.equal(M.espera(), null); await M.llega(); assert.equal(M.hoja(), null); assert.equal(M.atras().length, 0);
});
test("ayuda: «atrás» con la hoja ya bajada y el chat por llegar tampoco abre", async () => {
  const M = movil(DIA, estado()); M.pregunta(); M.c.HelpAssistant = function () {}; M.uno("ayuda.js").ok(); await respira();
  assert.equal(M.hoja(), null, "aún espera al chat"); await M.vuelve(); await M.llega(); assert.equal(M.hoja(), null); assert.equal(M.atras().length, 0);
});
test("ayuda: dos toques seguidos, una sola hoja y ninguna entrada de «atrás» de más", async () => {
  const M = movil(DIA, estado()); M.pregunta(); M.pregunta(); assert.equal(M.atras().length, 1);
  await M.llega(); assert.equal(M.hoja().snap.remaining, 900); assert.equal(M.atras().length, 0);
});
for (const falla of [true, false]) test("ayuda: si el chat " + (falla ? "no llega" : "tarda más de 0,9 s") + ", la hoja se abre sin él", async () => {
  const M = movil(DIA, estado()); M.pregunta(); M.c.HelpAssistant = function () {}; M.uno("ayuda.js").ok(); await respira(); assert.equal(M.hoja(), null);
  if (falla) M.uno("chat.js").no(new Error("red")); else await new Promise((r) => setTimeout(r, 950));
  await respira(); assert.equal(M.hoja().snap.remaining, 900); assert.equal(M.hoja().chat, false); assert.equal(M.atras().length, 0);
});

/* ---- El informe del mes ---- */
const DICIEMBRE = [gasto("2026-12-30T12:00:00Z", 100)];
test("informe: tocado el 31 a las 23:59:58 y dibujado en enero, es el de diciembre entero", async () => {
  const M = movil(NOCHE, estado(DICIEMBRE)); M.informe(); M.ahora = ENERO; M.vivo.current = estado([gasto("2027-01-01T00:00:01Z", 7), ...DICIEMBRE]);
  await M.llega(); assert.match(escrito(M), /Diciembre 2026/); assert.match(escrito(M), /100 €/); assert.doesNotMatch(escrito(M), /Enero|107|(^|\D)7 €/);
  await M.blob(); assert.equal(M.preguntas[0].o.title, "Diciembre 2026");
});
test("informe: y sigue restando las cuotas apartadas de diciembre, como si se hubiera dibujado al tocar", async () => {
  const deudas = { debts: [{ id: "d", name: "Deuda inventada", value: 300, monthly: 50, restarPres: true, dueDay: 31 }] };
  const limite = (M) => /de [^|]*presupuesto[^|]*|[^|]*% [^|]*/i.exec(escrito(M))[0];
  const A = movil(NOCHE, estado(DICIEMBRE, deudas)); A.informe(); await A.llega();
  const B = movil(NOCHE, estado(DICIEMBRE, deudas)); B.informe(); B.ahora = ENERO; await B.llega();
  const S = movil(NOCHE, estado(DICIEMBRE)); S.informe(); await S.llega();
  assert.notEqual(limite(A), limite(S), "la cuota apartada cambia el límite"); assert.equal(limite(B), limite(A));
});
test("informe: el mismo mes, con lo apuntado mientras esperaba", async () => {
  const M = movil(DIA, estado()); M.informe(); M.vivo.current = estado([gasto("2026-12-15T11:00:00Z", 12)]); await M.llega(); assert.match(escrito(M), /12 €/);
});
test("informe: con la despensa por recalcular, el mismo límite y el mismo % que la pantalla aunque el fichero llegue tarde", async () => {
  // Entran 930 € y el límite es 900: se añaden los 30 que sobran. Con un recibo nuevo de 10 solo sobran 20, y lo guardado sigue en 30.
  const s = estado([{ ...gasto("2026-12-03T12:00:00Z", -930), merchant: "Nómina Empresa SL", category: "ingreso" }, gasto("2026-12-05T12:00:00Z", 900)]);
  const barra = (M) => /presupuesto|\d %|\d%/.test(escrito(M)) && M.letras.filter((x) => /%/.test(x)).join();
  const M = movil(DIA, s), o = M.c.despensaOferta(s, DIA); assert.equal(o && o.c, 3000);
  const usada = M.c.usarDespensa(s, { n: o.n, inicio: o.inicio, c: o.c, ms: DIA });
  const recibo = { ...usada, fixed: [{ id: "luz", name: "Recibo inventado", amount: 10, day: 28, freq: "mes", account: "sabadell" }] };
  M.vivo.current = recibo; assert.notEqual(M.vista, recibo, "la pantalla enseña la despensa ya bajada");
  assert.equal(M.c.monthBudgetStats(recibo).budget, 930); assert.equal(M.c.monthBudgetStats(M.vista).budget, 920);
  M.informe(); await M.llega(); const tarde = barra(M); await M.blob(); M.letras.length = 0;
  M.informe(); assert.ok(barra(M)); assert.equal(tarde, barra(M), "tarde y en el mismo toque");
});
test("informe: el mes cerrado de la tarjeta lleva sus fechas, también al otro lado de la medianoche", async () => {
  const nov = [gasto("2026-11-10T12:00:00Z", 40), ...DICIEMBRE], M = movil(NOCHE, estado(nov));
  M.informe({ startMs: ms("2026-11-01T00:00:00+01:00"), endMs: ms("2026-12-01T00:00:00+01:00"), ym: "2026-11" }); M.ahora = ENERO; await M.llega();
  assert.match(escrito(M), /Noviembre 2026/); assert.match(escrito(M), /40 €/); assert.doesNotMatch(escrito(M), /100 €/);
});
for (const [que, hace] of Object.entries(FUERA)) {
  test("informe: si " + que + " antes de llegar el fichero, no se dibuja ni se enseña", async () => {
    const M = movil(DIA, estado()); M.informe(); hace(M); await M.llega(); await M.blob(); assert.deepEqual([M.letras.length, M.preguntas.length, M.avisos.length], [0, 0, 0]);
  });
  test("informe: si " + que + " antes de acabar la imagen, no se enseña", async () => {
    const M = movil(DIA, estado()); M.informe(); await M.llega(); assert.equal(M.blobs.length, 1); hace(M); await M.blob(); assert.equal(M.preguntas.length, 0);
  });
}
test("informe: dos toques, una sola imagen", async () => {
  const M = movil(DIA, estado()); M.informe(); M.informe(); await M.llega(); await M.blob(); assert.equal(M.preguntas.length, 1);
  M.informe(); M.informe(); await M.blob(); assert.equal(M.preguntas.length, 2, "también con el fichero ya cargado");
});
test("informe: con la vista previa abierta entra otra cartera, y Guardar no guarda la de antes", async () => {
  const M = movil(DIA, estado()); M.informe(); await M.llega(); await M.blob(); M.usuario("b"); M.preguntas[0].ok(true); await respira();
  assert.equal(M.guardados.length, 0); assert.equal(M.avisos.length, 1);
});
/* 25/12/2026, visto en la nube (1 de 3.617) y repetido 2 de 16 en el PC: `online` llega antes de que la red conteste, la petición de
   ese instante falla y la siguiente era al minuto. */
test("vuelve la red: se pide en el momento y tres veces más, y al parar no queda ninguna", () => {
  const src = /\nfunction trozoInsiste\(f\)\{[\s\S]*?\n\}/.exec(lee("src/modules/15-import-hoja.js"))[0];
  let ahora = 0, id = 0, cola = [], veces = [];
  const oyen = {}, on = (n, f) => { oyen[n] = f; }, off = (n, f) => { if (oyen[n] === f) delete oyen[n]; };
  const c = vm.createContext({ window: { addEventListener: on, removeEventListener: off }, document: { hidden: false, addEventListener: on, removeEventListener: off }, navigator: {},
    setInterval: () => 1, clearInterval() {}, setTimeout: (f, ms) => { cola.push({ id: ++id, f, a: ahora + ms }); return id; }, clearTimeout: (n) => { cola = cola.filter((x) => x.id !== n); } });
  vm.runInContext(src, c);
  const pasa = (hasta) => { for (;;) { const x = cola.filter((y) => y.a <= hasta).sort((a, b) => a.a - b.a)[0]; if (!x) break; cola = cola.filter((y) => y !== x); ahora = x.a; x.f(); } ahora = hasta; };
  const para = c.trozoInsiste(() => { veces.push(ahora); });
  oyen.online(); pasa(60_000); assert.deepEqual(veces, [0, 1500, 5000, 15000]);
  // La red que va y viene no los amontona.
  veces = []; oyen.online(); pasa(61_000); oyen.online(); pasa(120_000); assert.deepEqual(veces, [60_000, 61_000, 62_500, 66_000, 76_000]);
  // Escondida no pide; y al llegar la pieza se acaba todo.
  veces = []; c.document.hidden = true; oyen.online(); pasa(121_600); assert.deepEqual(veces, []); c.document.hidden = false;
  para(); pasa(200_000); assert.deepEqual(veces, []); assert.deepEqual(Object.keys(oyen), []);
});
test("informe: sin tocar nada, Guardar guarda; y sin red avisa una vez", async () => {
  const M = movil(DIA, estado()); M.informe(); M.pedidas.shift().no(new Error("red")); await respira(); assert.equal(M.avisos.length, 1);
  M.informe(); await M.llega(); await M.blob(); M.preguntas[0].ok(true); await respira(); assert.deepEqual([M.guardados.length, M.avisos.length], [1, 1]);
});
