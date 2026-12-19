import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { ctx, real, read, day, ACK_KEY, STATE_KEY } from "./helpers/banco-sintetico.mjs";
import { cuerpoEfectoOb } from "./helpers/efecto-ob.mjs";

/* LO QUE TRAE EL BANCO SE SUBE UNA VEZ, YA GUARDADO Y SOLO A SU CUENTA (14/12/2026). `runBankSync`, el
   efecto que sube y el `set` de la app son los REALES; lo de mentira es React (una cola que se
   compromete cuando dice la prueba, que es el móvil cargado), la red y el disco. Cada caso se corre
   además contra la app ESTROPEADA justo en lo que vigila: si ahí no cae, la prueba no vigilaba nada. */
const main = read("src/modules/11-app-main.js").replaceAll("\r\n", "\n");
const trozo = (src, a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > i, "no se encuentra " + a); return src.slice(i, j); };
const A = "cuenta-a", B = "cuenta-b";
const cafe = { date: day(-1), amount: 3.2, merchant: "Panaderia Ejemplo", status: "BOOK" };
const pan = { date: day(-1), amount: 7.45, merchant: "Libreria Ejemplo", status: "BOOK" };
const respuesta = (txs) => ({ links: [{ aspsp: "Trade Republic", ok: true, ack: "acuse-" + txs.length, accounts: [{ uid: "tr", ok: true, balances: [], transactions: txs }] }] });

function movil(src, { expenses = [], user = A } = {}) {
  const pasos = [], subidas = [], avisos = [], cola = [], respuestas = [];
  const disco = (real.disco.actual = new Map());
  real.disco.alEscribir = (k) => { if (k === STATE_KEY) pasos.push("guarda"); if (k === ACK_KEY) pasos.push("acusa"); };
  const m = { pasos, subidas, avisos, respuestas, sesion: { current: { user: { id: user } } }, alResponder: null, revierte: 0,
    state: { _historyOwner: A, accounts: [{ id: "tr", ent: "trade_republic", role: "diario", value: 900 }], settings: { expenseBanks: ["trade_republic"] },
      investments: [], fixed: [], debts: [], oneoffs: [], flows: [], goals: [], assets: [], obAccounts: [], bankTx: [], deleted: [], gemelos: [], expenses } };
  const stateRef = { current: m.state };
  const nube = vm.runInContext("cloud", ctx);
  Object.assign(nube, { enabled: () => true, logEvent() {}, bankLinks: async () => [{ aspsp_name: "Trade Republic", status: "active" }],
    bankSync: async () => { const r = respuestas.shift(); if (m.alResponder) m.alResponder(); return r; },
    addExpense: async (e) => { pasos.push("sube");
      subidas.push({ id: e.id, comercio: e.merchant, source: ctx.expenseSourceForCloud(e), cuenta: m.sesion.current && m.sesion.current.user.id,
        guardado: JSON.parse(disco.get(STATE_KEY + "_exp") || "[]").some((x) => x.id === e.id) }); return true; },
    setExpenseRecibo: async () => 1, setExpenseCat: async () => 1 });
  let refs = null;
  const app = vm.runInContext("(function(useCallback,setStateRaw,stateRef,sessionRef,pullOkRef,bankSyncing,bankSyncEnCurso,useRef,useEffect,showToast,flushPersist,syncCloudExpenses,bankRateRemember,setTab,state){"
    + 'const SYNC_SIN_NUBE={motivo:"sync-sin-nube"};' + trozo(src, "  const set=useCallback((updater", "  // En el propio commit")
    + trozo(src, "  const avisoSync=useRef(null);", "  /* LOS BANCOS AL DÍA SIN TOCAR NADA")
    + "return {sync:runBankSync,pend:obAckPend,efecto:function(state){" + cuerpoEfectoOb(src) + "}};})", ctx)(
    (f) => f, (f) => cola.push(f), stateRef, m.sesion, { current: Promise.resolve(true) }, { current: false }, { current: null },
    (v) => ({ current: v }), () => {}, (t) => avisos.push(t), () => ctx.mcSaveRaw(STATE_KEY, stateRef.current, { expenses: true }),
    async () => ({}), () => {}, () => {}, m.state);
  m.pend = app.pend;
  m.lee = async (txs, opts) => { respuestas.push(respuesta(txs)); await app.sync(opts); };
  // React compromete lo que haya en la cola. `vale` es qué pasada del updater se queda cuando lo corre dos
  // veces (StrictMode, o un render que se tira y se repite); `efectos`, cuántas veces corre el efecto.
  m.compromete = ({ vale = null, efectos = 1 } = {}) => {
    const antes = m.state.lastBankSync;
    for (const f of cola.splice(0)) { const p = m.state, uno = f(p), dos = vale ? f(p) : null; m.state = vale === 2 ? dos : uno; }
    stateRef.current = m.state;
    if (m.state.lastBankSync !== antes) for (let i = 0; i < efectos; i++) app.efecto(m.state);
  };
  return m;
}
const comercios = (m) => m.subidas.map((x) => x.comercio).sort();
const filas = (m) => Array.from(m.state.expenses).map((e) => e.id).sort();

// Un caso y su mutante: la app de verdad pasa y la estropeada cae por una aserción, no por romperse.
function caso(nombre, corre, ...mutantes) {
  test(nombre, () => corre(main));
  for (const [que, ...cambios] of mutantes) test("  cae si " + que, async () => {
    let src = main;
    for (const [de, a] of cambios) { assert.equal(src.split(de).length, 2, "el mutante ya no encaja: " + de); src = src.replace(de, () => a); }
    await assert.rejects(corre(src), (e) => { assert.equal(e.code, "ERR_ASSERTION", "cae por otra cosa: " + (e.stack || e)); return true; });
  });
}

const SUELTA = "    obAckPend.current=null;\n", SUBE = "    p.sube(state);\n", VUELCA = "    flushPersist();\n    obAckSave(p.at";
const sinSoltar = ["el efecto no suelta la lectura ya subida", [SUELTA, ""]];

for (const vale of [1, 2]) caso("el updater corre dos veces y vale la " + vale + ".ª: sube solo la fila que quedó", async (src) => {
  const m = movil(src); await m.lee([cafe]); m.compromete({ vale });
  assert.equal(m.state.expenses.length, 1);
  assert.deepEqual(m.subidas.map((x) => x.id), filas(m));
}, ["se sube lo que apuntó el updater en vez de lo guardado",
  ["obAdded.forEach(function(e){ pend.altas[e.id]=1; });", "obAdded.forEach(function(e){ pend.altas[e.id]=e; });"],
  ["        (s.expenses||[]).forEach(function(e){\n          if(!e) return;\n          const r=pend.recat", "        Object.values(pend.altas).forEach(function(e){\n          if(!e) return;\n          const r=pend.recat"]]);

caso("con React sin atender, no sube nada hasta que la fila existe", async (src) => {
  const m = movil(src); await m.lee([cafe]); await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(m.subidas, []); m.compromete();
  assert.deepEqual(comercios(m), ["Panaderia Ejemplo"]);
  assert.equal(m.avisos.length, 1, "lo importado se avisa una vez");
}, ["las altas se leen al acabar `set()`, como antes", [SUBE, ""],
  ["      // INC-2909-03: tabla", "      setTimeout(function(){ obAdded.forEach(function(e){ subirGasto(e, \"ob-import\"); }); }, 0);\n      // INC-2909-03: tabla"]]);

caso("dos lecturas en un solo commit: salen las filas de las dos, una vez", async (src) => {
  const m = movil(src); await m.lee([cafe]); await m.lee([cafe, pan]); m.compromete();
  assert.equal(m.state.expenses.length, 2);
  assert.deepEqual(m.subidas.map((x) => x.id).sort(), filas(m));
}, ["la segunda lectura pisa a la primera", ["        if(pend.antes) pend.antes.sube(s);\n", ""]]);

caso("dos lecturas seguidas, cada una con su commit: la segunda no repite la primera", async (src) => {
  const m = movil(src); await m.lee([cafe]); m.compromete(); await new Promise((r) => setTimeout(r, 5)); await m.lee([cafe, pan]); m.compromete();
  assert.equal(m.state.expenses.length, 2);
  assert.deepEqual(comercios(m), ["Libreria Ejemplo", "Panaderia Ejemplo"]);
}, sinSoltar);

caso("el efecto corre dos veces: sube una", async (src) => {
  const m = movil(src); await m.lee([cafe]); m.compromete({ efectos: 2 });
  assert.deepEqual(comercios(m), ["Panaderia Ejemplo"]);
}, sinSoltar);

caso("primero se guarda, luego se acusa y lo último es subir", async (src) => {
  const m = movil(src); await m.lee([cafe]); m.compromete();
  assert.deepEqual(m.pasos, ["guarda", "acusa", "sube"]);
  assert.equal(m.subidas[0].guardado, true);
}, ["sube antes de guardar", [SUBE, ""], [VUELCA, "    p.sube(state);\n" + VUELCA]],
["acusa antes de guardar", [VUELCA, "    obAckSave(p.at, p.ack, state.expenses);\n    flushPersist();\n    void (p.at"]]);

const aviso = { id: "a1000000-0000-4000-8000-000000000001", date: day(-1) + "T08:00:00Z", merchant: "Compra sintética", amount: 12, category: "otros", source: "macrodroid", ent: "trade_republic" };
caso("el gemelo de un aviso sube con su `#dup`", async (src) => {
  const m = movil(src, { expenses: [aviso] }); await m.lee([{ date: day(-1), amount: 12, merchant: "Movimiento", status: "BOOK" }]); m.compromete();
  assert.equal(m.subidas.length, 1);
  assert.match(m.subidas[0].source, /#dup/);
}, ["la fila se sube sin su marca de posible repetido", ['subirGasto(e, "ob-import"); });\n        if(cloud', 'subirGasto(Object.assign({},e,{possibleDup:false}), "ob-import"); });\n        if(cloud']]);

for (const [como, sesion] of [["entra otra cuenta", { user: { id: B } }], ["se cierra la sesión", null]]) {
  caso(como + " mientras el banco contesta: ni se apunta ni se sube", async (src) => {
    const m = movil(src); m.alResponder = () => { m.sesion.current = sesion; };
    await m.lee([cafe]); m.compromete();
    assert.deepEqual(m.state.expenses, []); assert.deepEqual(m.subidas, []); assert.deepEqual(m.pasos, []);
  }, ["la respuesta se apunta sin mirar de quién es", ["      if(!sigueDentro()) return;\n      const res=par[0]", "      const res=par[0]"]]);

  caso(como + " entre apuntar y subir: no sale nada", async (src) => {
    const m = movil(src); await m.lee([cafe]); m.sesion.current = sesion; m.compromete();
    assert.equal(m.state.expenses.length, 1); assert.deepEqual(m.subidas, []);
  }, ["se sube sin mirar de quién es", ["        if(!sigueDentro()) return;\n        const altas", "        const altas"]]);
}

/* EL MISMO FALLO FUERA DEL BANCO: variable que rellena el updater y se lee al acabar `set()`. Aquí React
   atiende tarde (la cola corre después de que la función haya vuelto) y la marca tiene que salir igual. */
const m04 = read("src/modules/04-tab-gastos.js").replaceAll("\r\n", "\n"), m08 = read("src/modules/08-motor-bank.js").replaceAll("\r\n", "\n"), m14 = read("src/modules/14-v4-screens.js").replaceAll("\r\n", "\n");
const fila = { id: "f1" }, r = (s) => ({ state: Object.assign({}, s, { hecho: 1 }), subir: [fila], e: fila });
const plan = trozo(m08, "function quitarDelPlan(", "/* LAS CUOTAS DE TUS DEUDAS"), duda = trozo(m14, "  const sube=function(filas){", "  return ReactDOM.createPortal(");
// La subida única (`unaSubida`, 00) de verdad, no una copia.
const una = (/\nfunction unaSubida\([\s\S]*?\n}\n/.exec(read("src/modules/00-core.js").replaceAll("\r\n", "\n")) || [""])[0];
// La puerta de la cuota (`subirCuota`, 08) también de verdad: Gastos y la ficha de la cuota suben por ella
// y espera el acuse; sin ella el trozo recortado no tiene con qué subir.
const cuotaPuerta = (() => { const i = m08.indexOf("function ackCuotaWrite("), j = m08.indexOf("\n}\n", m08.indexOf("function subirCuota(")); assert.ok(i >= 0 && j > i, "no se encuentra subirCuota"); return m08.slice(i, j + 3); })();
const acciones = [
  ["quitar un cargo de Plan", plan + 'quitarDelPlan(set,"fixed","x");', "setExpenseRecibo"],
  ["poner un recibo en Plan", plan + 'ponerEnPlan(set,"fixed",{});', "setExpenseRecibo"],
  ["«Es la cuota de…»", trozo(m04, "  const setCuota=function(ex,debtId){", "  /* «Es aportación a la meta X»") + 'setCuota({id:"f1"},"d");', "setExpenseDeuda"],
  ["la aportación a una meta", trozo(m04, "  const metaEnVuelo=useRef({});", "    const g=(state.goals||[]).find") + '};setMeta({id:"f1"},null);', "setExpenseMeta"],
  ["confirmar la cuota cobrada", duda + "esCuota();", "setExpenseDeuda"],
  ["cambiar la cuota al cobro", duda + "cambiaCuota();", "setExpenseDeuda"],
  ["separar un repetido", trozo(m04, "  const separarGemelo=function(e,unir){", "    showToast(t(unir") + '};separarGemelo({id:"f1"});', "setExpenseDup"],
];
const espera = () => new Promise((ok) => setTimeout(ok, 5));
// `cambia(n)`: lo que calcula la pasada n del updater; null es que no cambia nada.
async function monta(codigo, cambia = () => fila, subidaUnica = una) {
  let n = 0;
  const calcula = (s) => { const e = cambia(++n); return e && { state: Object.assign({}, s, { hecho: n }), subir: [e], e }; };
  const lista = (s) => calcula(s) || { state: s, subir: [] };
  const cola = [], subido = [], avisos = [], apunta = (que) => async (e) => { subido.push([que, e.id]); return 0; };
  const cloud = { enabled: () => true, setExpenseRecibo: apunta("setExpenseRecibo"), setExpenseDeuda: apunta("setExpenseDeuda"), setExpenseMeta: apunta("setExpenseMeta"), setExpenseDup: apunta("setExpenseDup") };
  const deps = { set: (f) => cola.push(f), cloud, sinCargoDelPlan: lista, conReciboEnPlan: lista, marcarCuotaAMano: calcula, marcarAportacionMeta: calcula, confirmarCobrosDeuda: lista, cambiarCuotaAlCobro: lista,
    separarGemeloAutomatico: (s) => { const x = calcula(s); return x ? Object.assign(x.state, { e: x.e }) : s; }, gemelosCambiosNube: (s) => (s.e ? [{ expense: s.e, dup: false }] : []),
    state: {}, useRef: (v) => ({ current: v }), keyOfExpense: (e) => e.id, sourceActionBusy: () => false, showToast: (m) => avisos.push(m), t: String, tf: String, catName: String, eur: String, DEUDA_CAT: {}, d: { id: "d" }, x: { amount: 1 }, askConfirm: async () => true };
  new Function(...Object.keys(deps), subidaUnica + cuotaPuerta + codigo)(...Object.values(deps));
  await espera();
  assert.equal(cola.length, 1); assert.deepEqual(subido, []);
  return { corre: () => cola[0]({}), subido, avisos };
}
for (const [nombre, codigo, puerta] of acciones) {
  test("con React sin atender, " + nombre + " llega a la nube", async () => {
    const m = await monta(codigo);
    assert.equal(m.corre().hecho, 1); await espera();
    assert.deepEqual(m.subido, [[puerta, "f1"]]);
  });
  /* React puede ejecutar el updater otra vez, y con el móvil cargado lo hace cuando la primera subida ya ha
     salido: cuota y meta escribían dos veces la misma fila (14/12/2026). */
  test(nombre + ": el updater corre dos veces y sube una", async () => {
    const tarde = await monta(codigo); tarde.corre(); await espera(); const avisos = tarde.avisos.length; tarde.corre(); await espera();
    assert.deepEqual(tarde.subido, [[puerta, "f1"]], "con la primera ya subida");
    assert.equal(tarde.avisos.length, avisos, "ni se avisa otra vez");
    const junto = await monta(codigo, (n) => ({ id: "f" + n })); junto.corre(); junto.corre(); await espera();
    assert.deepEqual(junto.subido, [[puerta, "f2"]], "seguidas, vale lo último");
    const otra = await monta(codigo, (n) => ({ id: "f" + n })); otra.corre(); await espera(); otra.corre(); await espera();
    assert.deepEqual(otra.subido, [[puerta, "f1"], [puerta, "f2"]], "si la segunda da otra fila, la nube no se queda con la vieja");
  });
  test(nombre + ": si no cambia nada, no sube nada", async () => {
    const nada = await monta(codigo, () => null); nada.corre(); nada.corre(); await espera();
    assert.deepEqual(nada.subido, []);
    const luego = await monta(codigo, (n) => (n === 1 ? fila : null)); luego.corre(); luego.corre(); await espera();
    assert.deepEqual(luego.subido, [], "la última pasada no cambia nada");
  });
}
// Los mutantes de la subida única, sobre «Es la cuota de…».
for (const [nombre, de, a, pasadas, esperadas] of [
  ["repite lo que ya subió", "||k===ya", "", [1, 1], ["f1"]],
  ["se queda con lo primero", "    v=x;\n", "    if(v===undefined) v=x;\n", [1, 2], ["f2"]],
  ["arma un temporizador por pasada y no compara", "    if(!t) t=setTimeout(function(){\n      t=0; const k=JSON.stringify(v);\n      if(v==null||k===ya) return;", "    setTimeout(function(){ const k=0;\n      if(v==null) return;", [1, 2], ["f2"]],
]) test("  cae si la subida única " + nombre, async () => {
  assert.equal(una.split(de).length, 2, "el mutante no encuentra su sitio");
  const corre = async (src) => {
    const m = await monta(acciones[2][1], (n) => ({ id: "f" + pasadas[n - 1] }), src);
    for (const p of pasadas) { m.corre(); if (pasadas[0] === pasadas[1]) await espera(); } await espera();
    return m.subido.map((x) => x[1]);
  };
  assert.deepEqual(await corre(una), esperadas); assert.notDeepEqual(await corre(una.replace(de, a)), esperadas);
});
