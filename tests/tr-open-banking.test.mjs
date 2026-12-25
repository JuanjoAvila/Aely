#!/usr/bin/env node
/** Trade Republic conectado A LA VEZ por su puente nativo y por Open Banking (2026-08-01).
 *
 *  POR QUÉ EXISTE. El 31/7, tras el susto de «todos los gastos del mes contados como ingresos»,
 *  se BLOQUEÓ la conexión de TR por Open Banking. Bloquear no era arreglar: la causa real era un
 *  `Math.abs()` que faltaba en `mapTransaction`, y el bloqueo le quitaba de paso algo que quería
 *  —las compras con la tarjeta de TR entrando solas en Gastos—. Sus palabras: «en vez de mirar qué
 *  hacer, porque quizás pueden convivir ambas integraciones... no me dio opción».
 *
 *  CONVIVEN CON UN REPARTO, y esto es lo que lo blinda:
 *    · el SALDO y las posiciones son del puente nativo (`06-sync-brokers.js`);
 *    · Open Banking aporta los MOVIMIENTOS, y también el saldo si el puente no ha leído el efectivo en 30 días.
 *  Si alguien vuelve a dejar que Open Banking re-ancle la cuenta de TR, las dos fuentes escriben
 *  el mismo `value` con fórmulas distintas y el saldo baila según cuál sincronice la última —que
 *  es exactamente el fallo que este fichero existe para que no vuelva.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadPureLogic, loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const ctx = loadPureLogicFromFile();

let rojos = 0;
function t(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); }
  catch (e) { rojos++; console.error(`  ✗ ${name}\n      ${String((e && e.message) || e).split("\n").slice(0, 8).join("\n      ")}`); }
}

console.log("tr-open-banking");

// Estado mínimo: cuenta TR de gasto diario, con el puente nativo encendido y su saldo leído hace un rato.
const estadoTR = (extra = {}) => ({
  lastTrSync: Date.now() - 3 * 3600000,
  accounts: [{ id: "tr1", ent: "trade_republic", role: "diario", spendFrom: true, value: 1000 }],
  investments: [{ id: "i1", ent: "trade_republic", name: "VWCE", shares: 10, value: 1000, cost: 900, cur: "EUR" }],
  expenses: [], fixed: [], flows: [], obAccounts: [],
  settings: { brokersOn: ["trade_republic"] },
  ...extra,
});
// Lo que devolvería Enable Banking para TR: una cuenta con saldo distinto al del puente.
const linkTR = [{ aspsp: "Trade Republic", ok: true, accounts: [
  { uid: "tr-ob-1", iban: "DE00", balances: [{ type: "ITAV", amount: 4321.99 }] },
] }];

t("el puente nativo manda: Open Banking NO re-ancla el saldo de la cuenta TR", () => {
  const s = estadoTR();
  const r = ctx.applyBankBalances(s, linkTR);
  const tr = r.state.accounts.find((a) => a.ent === "trade_republic");
  assert.equal(tr.value, 1000, "el saldo lo pone el puente (availableCash), no Open Banking");
  assert.equal(r.changed, false, "y por tanto no hay nada que guardar");
});

t("tampoco se cuela como cuenta EXTRA (sería doble conteo en Patrimonio)", () => {
  const s = estadoTR();
  const r = ctx.applyBankBalances(s, linkTR);
  // `.length` y no `deepEqual`: la lógica corre en un `vm`, así que sus arrays llevan otro
  // Array.prototype y `deepStrictEqual` los da por distintos aunque estén los dos vacíos.
  assert.equal(r.obAccounts.length, 0, "TR ya suma por su cuenta manual: repetirla infla el patrimonio");
  assert.equal(r.synced.some((x) => x.ent === "trade_republic"), false);
});

t("un 429 conserva la cuenta como sin actualizar, no como permiso caducado", () => {
  const s=estadoTR({settings:{brokersOn:[]},investments:[],obAccounts:[{key:"cx",aspsp:"CaixaBank",value:100,stale:false}]});
  const r=ctx.applyBankBalances(s,[{aspsp:"CaixaBank",ok:false,expired:false,accounts:[{ok:false,error:"eb_429"}]}]);
  assert.equal(r.obAccounts[0].stale,true);
  assert.equal(r.obAccounts[0].staleKind,"temporary");
});

t("con el puente APAGADO, TR por Open Banking se comporta como un banco normal", () => {
  // Quien no use el bróker nativo (nadie hoy, pero el reparto no puede dejarle sin saldo).
  const s = estadoTR({ settings: { brokersOn: [] }, investments: [] });
  const r = ctx.applyBankBalances(s, linkTR);
  const tr = r.state.accounts.find((a) => a.ent === "trade_republic");
  assert.equal(tr.value !== 1000, true, "sin puente, el saldo del banco sí re-ancla");
});

t("sin `brokersOn` guardado, tener posiciones de TR ya cuenta como puente encendido", () => {
  const s = estadoTR({ settings: {} });   // misma regla que la pantalla de bancos
  const r = ctx.applyBankBalances(s, linkTR);
  const tr = r.state.accounts.find((a) => a.ent === "trade_republic");
  assert.equal(tr.value, 1000);
});

t("los OTROS bancos siguen re-anclando igual (el reparto es SOLO de TR)", () => {
  const s = {
    accounts: [{ id: "s1", ent: "sabadell", role: "fijos", value: 100 }],
    investments: [], expenses: [], fixed: [], flows: [], obAccounts: [], settings: { brokersOn: ["trade_republic"] },
  };
  const r = ctx.applyBankBalances(s, [{ aspsp: "Sabadell", ok: true, accounts: [
    { uid: "sa1", iban: "ES00", balances: [{ type: "ITAV", amount: 2500 }] },
  ] }]);
  const sa = r.state.accounts.find((a) => a.ent === "sabadell");
  assert.equal(sa.value !== 100, true, "Sabadell sí re-ancla con su saldo real");
});

t("y los MOVIMIENTOS de TR sí entran en Gastos (que es lo que se gana con esto)", () => {
  const s = estadoTR();
  const hoy = new Date().toISOString().slice(0, 10);
  const add = ctx.importObExpenses(s, [
    { id: "x1", ent: "trade_republic", date: hoy, amount: 12.5, card: true, merchant: "Mercadona" },
  ]);
  assert.equal(Array.isArray(add) && add.length, 1, "una compra con la tarjeta de TR se apunta sola");
  assert.equal(add[0].ent, "trade_republic");
  assert.equal(add[0].amount, 12.5, "positivo = gasto (si sale negativo, ha vuelto el fallo del signo)");
});

t("y no se duplican: el mismo ext_id no entra dos veces", () => {
  const hoy = new Date().toISOString().slice(0, 10);
  const s = estadoTR({ expenses: [{ id: "e1", extId: "x1", date: hoy + "T12:00:00.000Z", amount: 12.5, merchant: "Mercadona", ent: "trade_republic", source: "ob" }] });
  const add = ctx.importObExpenses(s, [
    { id: "x1", ent: "trade_republic", date: hoy, amount: 12.5, card: true, merchant: "Mercadona" },
  ]);
  assert.equal(add, null, "ya estaba importado por su ext_id");
});

t("el mismo ext_id en otro banco no hace desaparecer Caixa", () => {
  const hoy = new Date().toISOString().slice(0, 10);
  const s = estadoTR({ expenses: [{ id:"e-sb", extId:"shared-1", date:hoy+"T12:00:00.000Z",
    amount:18, merchant:"Cargo Sabadell", ent:"sabadell", source:"ob" }] });
  const add = ctx.importObExpenses(s, [
    { id:"shared-1", ent:"caixabank", date:hoy, amount:27, card:true, merchant:"Cargo Caixa" },
  ]);
  assert.equal(add && add.length,1,"entry_reference no es global entre proveedores");
  assert.equal(add[0].ent,"caixabank");
});

t("la clave fecha+importe+nombre tampoco mezcla dos bancos", () => {
  const hoy = new Date().toISOString().slice(0, 10);
  const s = estadoTR({ expenses: [{ id:"e-sb-2", date:hoy+"T12:00:00.000Z",
    amount:19, merchant:"Movimiento", obName:"Movimiento", ent:"sabadell", source:"ob" }] });
  const add = ctx.importObExpenses(s, [
    { id:null, ent:"caixabank", date:hoy, amount:19, card:true, merchant:"Movimiento" },
  ]);
  assert.equal(add && add.length,1,"un movimiento de Sabadell no deduplica otro de Caixa");
});

t("dos cargos iguales sin identidad se conservan: parecido no significa duplicado", () => {
  const hoy = new Date().toISOString().slice(0, 10);
  const s = estadoTR({ expenses: [{ id: "notif23", date: hoy + "T10:00:00.000Z", amount: 23, merchant: "Otro cargo", ent: "trade_republic", source: "macrodroid" }] });
  const add = ctx.importObExpenses(s, [
    { id: null, ent: "trade_republic", date: hoy, amount: 23, card: true, merchant: "Movimiento" },
  ]);
  assert.equal(add && add.length, 1, "el ChatGPT de 23 € no puede desaparecer por parecerse a otro apunte");
});

t("el cash del puente re-ancla TR también para el sincronizador general", () => {
  const s = estadoTR({ expenses: [{ id: "g1", date: new Date().toISOString(), amount: 20, merchant: "ChatGPT", ent: "trade_republic", source: "ob" }] });
  const totals = { spentByBank: { trade_republic: 20 }, paidNetByBank: {}, injTR: 0, roundupThisMonth: 0, monthlyInvestThisMonth: 0 };
  const next = ctx.applyTrCash(s, 900, totals);
  const tr = next.accounts.find((a) => a.ent === "trade_republic");
  assert.equal(ctx.saldoCuentaGasto({ value: tr.value, spentOwn: 20 }), 900);
});

t("flattenBankTx incluye todas las cuentas, no solo la primaria", () => {
  const links = [{ aspsp: "Revolut", transactions: [{ ext_id: "top", date: "2026-09-07", amount: 1, merchant: "primaria" }], accounts: [
    { transactions: [{ ext_id: "a", date: "2026-09-07", amount: 1, merchant: "primaria" }] },
    { transactions: [{ ext_id: "b", date: "2026-09-07", amount: 23, merchant: "ChatGPT" }] },
  ] }];
  const txs = ctx.flattenBankTx(links);
  assert.equal(txs.some((x) => x.id === "b"), true, "el movimiento nuevo de la segunda cuenta llega a Gastos");
  assert.equal(txs.some((x) => x.id === "top"), false, "el top-level es copia retrocompatible de la primera cuenta");
});

t("150 movimientos de otro banco no expulsan a CaixaBank del sync", () => {
  const many=Array.from({length:151},(_,i)=>({ext_id:"tr-"+i,date:"2026-09-15",amount:1,merchant:"Sintético"}));
  const txs=ctx.flattenBankTx([{aspsp:"Trade Republic",transactions:many},
    {aspsp:"CaixaBank",transactions:[{ext_id:"cx",date:"2026-09-14",amount:12,merchant:"Comida"}]}]);
  assert.equal(txs.length,152);
  assert.ok(txs.some(x=>x.ent==="caixabank"&&x.id==="cx"));
});

t("avisos por cuenta aunque el saldo del banco haya sincronizado", () => {
  const warnings=ctx.bankReadWarnings([{aspsp:"CaixaBank",ok:true,accounts:[{ok:true},{ok:false}]}],[]);
  assert.equal(warnings.length,1);assert.equal(warnings[0].key,"bank_read_interrupted");
  assert.equal(ctx.bankReadWarnings([{aspsp:"CaixaBank",ok:false,accounts:[{ok:false,error:"timeout"}]}],[])[0].key,"bank_read_timeout");
  assert.equal(ctx.bankReadWarnings([{aspsp:"Sabadell",ok:false,accounts:[{ok:false,error:"eb_429"}]}],[])[0].key,"bank_read_rate");
  assert.equal(ctx.bankReadWarnings([{aspsp:"CaixaBank",ok:false,accounts:[{ok:false,error:"eb_401"}]}],[])[0].key,"bank_read_reconnect");
  assert.equal(ctx.bankReadWarnings([{aspsp:"CaixaBank",ok:false,accounts:[{ok:false,error:"eb_403"}]}],[])[0].key,"bank_read_interrupted","un 403 temporal no pide OAuth");
  assert.equal(ctx.bankReadWarnings([{aspsp:"CaixaBank",ok:false,accounts:[{ok:false,error:"eb_404"}]}],[])[0].key,"bank_read_interrupted","un 404 de cuenta no caduca todo el banco");
  assert.equal(ctx.bankReadWarnings([{aspsp:"CaixaBank",ok:true,accounts:[{ok:true,transactions:[]}]}],[]).length,0);
  const empty=ctx.bankReadWarnings([{aspsp:"CaixaBank",ok:true,accounts:[{ok:true,count:0,transactions:[]}]}],[],true);
  assert.equal(empty.length,1);assert.equal(empty[0].key,"bank_read_empty","el histórico debe decir qué banco devolvió cero");
});

/* ── QUIÉN DA EL EFECTIVO (22/12/2026) ──
   Bastaba con tocar la baldosa de TR para que mandara el puente, hubiera leído o no: el saldo de Open
   Banking se tiraba y 1.000 € contaban como 0. Y un puente que no lee desde hace dos meses tapaba el
   saldo que el banco da hoy. Manda si está encendido Y ha leído en los últimos 30 días.
   Se monta desde `src/` y no desde el bundle para poder romper cada regla a propósito: con su mutante
   dentro, la regla tiene que fallar. El total es el de Inicio, con el texto de `totals`. Datos inventados. */
const raiz = new URL("../", import.meta.url), lee = (f) => fs.readFileSync(new URL(f, raiz), "utf8").replace(/\r\n/g, "\n");
// La tarjeta de TR va aparte del index (src/lazy/brokers.js).
const js = JSON.parse(lee("src/build-order.json")).map((f) => lee("src/modules/" + f)).concat(lee("src/lazy/brokers.js")).join("\n");
const html = lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->", () => js);
const HOY = Date.parse("2026-12-22T11:00:00Z"), HORA = 3600000, DIA = 24 * HORA, TR = "Trade Republic";
const plano = (v) => JSON.parse(JSON.stringify(v));

const carga = (fuente) => {
  const c = loadPureLogic(fuente);
  c.ahora = HOY;
  c.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [c.ahora])); } static now() { return c.ahora; } };
  const trozo = (de, hasta) => { const i = fuente.indexOf(de), f = fuente.indexOf(hasta, i); assert.ok(i > 0 && f > i, de); return fuente.slice(i, f); };
  const deLaApp = (args, cuerpo) => vm.runInNewContext(`(function(${args}){${cuerpo}})`, c);
  c.totalesDe = deLaApp("state,calendarDay,useMemo", trozo("const totals=useMemo(()=>{", "\n\n  const budgetMonth=") + ";return totals;");
  // «Actualizar» (11) y «Aplicar» en la tarjeta de TR (brokers), cada uno con su texto.
  const conSet = "let out=state;const set=function(f){out=f(out);},setDoneN=function(){},setPositions=setDoneN,setStep=setDoneN;";
  c.sincroniza = deLaApp("state,totals,cash", conSet + trozo("const applyBrokerPositions=", "\n\n  // opts.manual = botón") + ";applyBrokerPositions([],'lastTrSync',cash);return out;");
  c.tarjeta = deLaApp("state,totals,cash", conSet + "const positions=[],map={};" + trozo("  const mappedN=positions?positions.filter(function(p){ return map[p.isin]; })", "\n  const disconnect=function(){") + ";apply();return out;");
  c.alEntrar = deLaApp("baseObj,cloudState,sameOwner", (/if\(cloudState\.lastTrCash[^\n]*/.exec(fuente) || [""])[0] + "\nreturn baseObj;");
  c.abre = deLaApp("s", "store.set(mcStateKey(),s);return loadState();");
  return c;
};

// Un móvil con su estado: cada paso es lo que hace la app, que guarda y vuelve a abrir entre uno y otro.
const movil = (c, { texto = false, plugin = false } = {}) => {
  c.ahora = HOY;
  c.window.MiCarteraTR = plugin ? { status: () => Promise.resolve({ connected: false }) } : undefined;
  assert.equal(!!c.trBridge(), plugin, "el puente nativo existe solo en Android");
  let s = plano(c.buildEmpty());
  // `lastTrSync` es un número (`Date.now()`); en texto lo traen las copias y las pruebas viejas.
  const queda = (n) => { s = plano(n); if (texto && s.lastTrSync) s.lastTrSync = new Date(s.lastTrSync).toISOString(); return m; };
  const banco = (lk) => c.applyBankBalances(s, [{ aspsp: TR, ...lk }]).state;
  const m = {
    get s() { return s; },
    totales: () => c.totalesDe(s, null, (f) => f()),
    total: () => Math.round(m.totales().netWorth * 100) / 100,
    con: (mas) => queda({ ...s, ...mas }),
    aMano: (value) => m.con({ accounts: [{ id: "tr1", ent: "trade_republic", name: TR, value, role: "diario", spendFrom: true }] }),
    baldosa: () => m.con({ settings: { ...s.settings, brokersOn: ["trade_republic"] } }),
    ob: (v) => queda({ ...banco({ ok: true, accountPhases: 1, accounts: [{ uid: "u1", iban: "DE00000000000000000001", ok: true, balanceOk: true,
      balances: [{ type: "ITAV", amount: String(v), currency: "EUR" }], transactions: [] }] }), obBalAt: { [TR]: new Date(c.ahora).toISOString() } }),
    caduca: () => queda(banco({ ok: false, skipped: true, expired: true, balances: [], accounts: [] })),
    puente: (v) => queda(c.sincroniza(s, m.totales(), v)),
    // El banco no contesta (y aún no caduca): ni saldo ni cuántas cuentas hay.
    calla: () => queda(banco({ ok: false, balances: [], accounts: [] })),
    // Lo que tiene guardado quien viene de una versión sin la fecha del efectivo.
    vieja: () => m.con({ lastTrCash: undefined }),
    tarjeta: (v) => queda(c.tarjeta(s, m.totales(), v)),
    pasan: (ms) => { c.ahora += ms; return m; },
  };
  return m;
};
const MODOS = [[false, false], [false, true], [true, false], [true, true]].map(([texto, plugin]) => ({ texto, plugin }));
// En los cuatro: marca en número y en texto, sin puente nativo (iPhone, web) y con él (Android).
const total = (esperado, pasos) => (c) => assert.equal(MODOS.map((o) => pasos(movil(c, o)).total()).join(" · "), MODOS.map(() => esperado).join(" · "));

// Textos de la app que cada mutante cambia: cada uno tiene que aparecer una sola vez.
const MARCA = "new Date(trEfectivoAt(s)).getTime()", PLAZO = "!(Date.now()-" + MARCA + "<30*86400000)";
const FUERA = "otras.length<ob.length?{obAccounts:otras}:null", YA_ESTA = "const yaEsta=puente&&accounts.some(function(a){ return a&&a.ent===ent&&!cuentaSinLeer(a); });";
const TARJETA = "return applyTrCash(trCash!=null && totals ? Object.assign(next,{lastTrSync:Date.now()}) : next,trCash,totals);", ABRE = "const saved = mcLoadRaw(mcStateKey());";

const FECHA = "(s.lastTrCash!=null?s.lastTrCash:s.lastTrSync)", SELLA = "accounts:next,lastTrCash:Date.now()}", NO_LO_TRAE = "return state.lastTrCash==null?Object.assign({},state,{lastTrCash:0}):state;";
const JUNTA = "if(estado.obAccounts&&(estado.accounts||[]).some(function(a){ return a&&a.ent===\"trade_republic\"&&!cuentaSinLeer(a)&&(mandaTr||estado.lastTrCash>0&&!(a.bankIban||a.bankUid||a.balSaldo!=null)); })) estado.obAccounts=sinTrDelBanco(estado.obAccounts);";
const BANCO_A_BANCO = "if(k===\"obAccounts\"&&Array.isArray(l)&&Array.isArray(n)&&!eq(l,n)){";
const HUECO = "if(puenteTrSinEfectivo(s)) suma(\"trade_republic\", null, null);", MAS_NUEVA = "pon(k,f.length?Math.max.apply(null,f):AUSENTE);return;";

const REGLAS = [
  // Los totales acordados.
  ["1. OB 1000, baldosa, OB 1000: 1000", total(1000, (m) => m.ob(1000).baldosa().ob(1000)),
    [[" || " + PLAZO, ""]]],   // la regla de antes
  ["2. cuenta ya leída, baldosa, OB 400: 400", total(400, (m) => m.aMano(300).ob(1000).baldosa().ob(400))],
  ["3. baldosa con TR sin conectar y luego OB 1000: 1000", total(1000, (m) => m.baldosa().ob(1000)),
    [[PLAZO, "!trBridge() && " + PLAZO]]],   // manda con tener el puente, haya leído o no
  ["4. puente recién leído 700, OB 1000: 700", total(700, (m) => m.ob(1000).baldosa().puente(700).pasan(HORA).ob(1000)),
    [[PLAZO, "!trBridge() || " + PLAZO]]],
  ["4 bis. lo mismo guardado por la versión de antes, con la hora en número y en texto", total(700, (m) => m.ob(1000).baldosa().puente(700).vieja().pasan(HORA).ob(1000)),
    [[MARCA, 'Date.parse(trEfectivoAt(s))'], [MARCA, "Number(trEfectivoAt(s))"], [FECHA, "s.lastTrCash"]]],
  ["5. 60 días sin puente, OB 400: 400", total(400, (m) => m.baldosa().puente(700).pasan(60 * DIA).ob(400)),
    [[PLAZO, "!trEfectivoAt(s)"]]],   // sin los 30 días
  ["6. vuelve a Android, puente 650, OB 900: 650", total(650, (m) => m.baldosa().puente(700).pasan(60 * DIA).ob(400).puente(650).ob(900))],
  ["7. OB 1000, puente 1000, permiso caducado: 1000", total(1000, (m) => m.ob(1000).baldosa().puente(1000).caduca())],

  /* El puente puede leer las posiciones SIN el efectivo. Eso sellaba `lastTrSync`, mandaba él y el saldo del
     banco se tiraba: 0 € o uno viejo. El efectivo lleva su propia fecha (`lastTrCash`); 0 = no lo trae. */
  ["puente sin efectivo y sin cuenta de TR, OB 1000: 1000", (c) => {
    total(1000, (m) => m.baldosa().puente(null).ob(1000))(c);
    total(1000, (m) => m.baldosa().tarjeta(null).ob(1000))(c);
    total(1000, (m) => m.ob(1000).baldosa().puente(null).ob(1000))(c);
  }, [[NO_LO_TRAE, "return state;"], [FECHA, "(s.lastTrCash||s.lastTrSync)"], [FECHA, "s.lastTrSync"]]],
  ["cuenta puesta por el banco en 1000, puente sin efectivo, OB 400: 400", total(400, (m) => m.aMano(300).ob(1000).baldosa().puente(null).ob(400)),
    [[NO_LO_TRAE, "return state;"]]],
  ["un 0 leído es un dato: puente 0, OB 1000: 0", (c) => {
    total(0, (m) => m.baldosa().puente(0).ob(1000))(c);
    total(0, (m) => m.ob(1000).baldosa().puente(null).tarjeta(0).ob(1000))(c);
    assert.equal(movil(c).baldosa().puente(0).totales().ningunSaldo, false, "y se enseña: 0 €, no «—»");
  }, [["if(cash==null || !isFinite(Number(cash)))", "if(!cash || !isFinite(Number(cash)))"], [SELLA, "accounts:next}"]]],
  ["leyó 700 hace 10 días y hoy solo posiciones: 700, y a los 31 días el del banco", (c) => {
    const hoy = (m) => m.baldosa().puente(700).pasan(10 * DIA).puente(null);
    total(700, (m) => hoy(m).ob(1000))(c);
    total(1000, (m) => hoy(m).ob(1000).pasan(21 * DIA).puente(null).ob(1000))(c);
    assert.equal(hoy(movil(c)).s.lastTrSync, HOY + 10 * DIA, "las posiciones sí son de hoy");
  }, [[NO_LO_TRAE, "return Object.assign({},state,{lastTrCash:0});"], [NO_LO_TRAE, "return Object.assign({},state,{lastTrCash:Date.now()});"]]],
  ["quien viene de antes: su primera lectura sin efectivo deja mandar al banco", total(1000, (m) => m.baldosa().puente(700).vieja().pasan(DIA).puente(null).ob(1000)),
    [[NO_LO_TRAE, "return state;"]]],
  ["ni el puente ni el banco han dado saldo: «—», nunca 0", (c) => {
    const falta = (nombre, m) => { const tt = m.totales(); assert.deepEqual([tt.ningunSaldo, plano(tt.sinLeer).map((x) => x.ent)], [true, ["trade_republic"]], nombre); };
    MODOS.forEach((o) => {
      falta("el banco no contesta", movil(c, o).baldosa().puente(null).calla());
      falta("al revés", movil(c, o).calla().baldosa().puente(null));
      falta("con el permiso caducado", movil(c, o).baldosa().puente(null).caduca());
      falta("sin banco conectado", movil(c, o).baldosa().puente(null));
      falta("desde la tarjeta", movil(c, o).baldosa().tarjeta(null));
      // Con otra cuenta conocida hay total, y se dice qué le falta.
      const otra = movil(c, o).con({ accounts: [{ id: "sa1", ent: "sabadell", name: "Otro banco", value: 100, role: "fijos" }] }).baldosa().puente(null).totales();
      assert.deepEqual([otra.netWorth, otra.ningunSaldo, otra.sinLeer.length], [100, false, 1]);
    });
    // No falta nada si alguien lo ha dado, si él lo tecleó o si ya no usa ese bróker.
    [["banco", (m) => m.ob(1000)], ["a mano", (m) => m.aMano(300)], ["puente", (m) => m.puente(700)], ["baldosa quitada", (m) => m.con({ settings: { ...m.s.settings, brokersOn: [] } })]]
      .forEach(([nombre, pasos]) => assert.equal(pasos(movil(c).baldosa().puente(null)).totales().sinLeer.length, 0, nombre));
    assert.equal(movil(c).baldosa().totales().sinLeer.length, 0, "sin haber leído nunca no se afirma nada");
  }, [[HUECO, ""], ["return s&&s.lastTrCash===0&&puenteTrEncendido(s)", "return s&&s.lastTrCash===0"], ["return s&&s.lastTrCash===0&&puenteTrEncendido(s)", "return s&&!s.lastTrCash&&puenteTrEncendido(s)"]]],
  ["la fecha del efectivo viaja a la nube, y al juntar dos móviles queda la lectura más reciente", (c) => {
    const base = plano(c.slimForCloud(movil(c).aMano(700).baldosa().con({ lastTrCash: 5000 }).s));
    assert.equal(base.lastTrCash, 5000);
    assert.equal(c.estadoSyncBase(base).lastTrCash, 5000, "y está en la foto de lo último visto");
    const junta = (deBase, local, nube, localNewer) => {
      const f = c.fusionarEstado3({ ...base, lastTrCash: deBase }, { ...base, lastTrCash: local }, { ...base, lastTrCash: nube }, { localNewer });
      return [f.estado.lastTrCash, f.conflictos.length];
    };
    [[5000, 9000, 7000, 9000], [5000, 7000, 9000, 9000], [undefined, 9000, 0, 9000], [undefined, 0, 9000, 9000], [0, 9000, 0, 9000], [9000, 9000, 0, 9000], [9000, 0, 9000, 9000],
      [5000, undefined, 9000, 9000], [9000, 9000, undefined, 9000], [undefined, 0, undefined, 0], [undefined, undefined, undefined, undefined]]
      .forEach(([b, l, n, queda]) => [true, false].forEach((nuevo) => assert.deepEqual(junta(b, l, n, nuevo), [queda, 0], JSON.stringify([b, l, n, nuevo]))));
  }, [[MAS_NUEVA, "pon(k,localNewer?local[k]:nube[k]);return;"], [MAS_NUEVA, "pon(k,f.length?Math.min.apply(null,f):AUSENTE);return;"]]],
  /* Un móvil lee el puente y el otro, sin haberse enterado, el banco: al juntarlos venía la cuenta de uno y
     `obAccounts` del otro, y el mismo efectivo sumaba dos veces hasta la siguiente lectura (22/12/2026). */
  ["dos móviles, uno lee el puente y otro el banco: al juntarlos cuenta una vez", (c) => {
    const parte = (o) => movil(c, o).baldosa().ob(1000).s;
    const junta = (o, a, b, tras) => [[a, b], [b, a]].forEach(([l, n]) => [true, false].forEach((localNewer) => {
      const base = c.estadoSyncBase(parte(o));
      const lee = (pasos) => plano(pasos(movil(c, o).con(parte(o))).s);
      const f = c.fusionarEstado3(base, lee(l), lee(n), { localNewer });
      c.ahora = HOY + HORA;
      const m = movil(c, o).con(plano(f.estado));
      assert.equal(m.total(), tras, JSON.stringify([o, localNewer, l === a]));
      assert.equal(new Set(f.claves).size, f.claves.length, "cada clave se decide una vez");
    }));
    MODOS.forEach((o) => {
      junta(o, (m) => m.puente(700), (m) => m.ob(950), 700);
      junta(o, (m) => m.puente(0), (m) => m.ob(950), 0);
      // Si el puente no trae el efectivo, el del banco es el único que hay: no se toca.
      junta(o, (m) => m.puente(null), (m) => m.ob(950), 950);
    });
    // El puente leyó hace 40 días y ya no manda, o el otro móvil quitó la baldosa: sigue siendo el mismo dinero.
    junta({}, (m) => m.puente(700).con({ lastTrCash: HOY - 40 * DIA }), (m) => m.ob(950), 700);
    junta({}, (m) => m.puente(700), (m) => m.ob(950).con({ settings: { ...m.s.settings, brokersOn: [] } }), 700);
    // Ni sin una cuenta que lo sustituya, ni la segunda cuenta de TR de quien no usa el puente.
    junta({}, (m) => m.con({ lastTrCash: HOY }), (m) => m.ob(950), 950);
    const extra = { key: "u2", ent: "trade_republic", iban: null, name: "Otra", value: 50, cur: "EUR", aspsp: TR };
    const dos = movil(c).aMano(300).s, f = c.fusionarEstado3(c.estadoSyncBase(dos), dos, { ...dos, obAccounts: [extra] }, {});
    assert.equal(movil(c).con(plano(f.estado)).total(), 350);
  }, [[JUNTA, ""], [JUNTA, JUNTA.replace("&&(mandaTr||estado.lastTrCash>0&&!(a.bankIban||a.bankUid||a.balSaldo!=null))", "")], [JUNTA, JUNTA.replace("||estado.lastTrCash>0&&!(a.bankIban||a.bankUid||a.balSaldo!=null)", "")],
    [JUNTA, "if(estado.obAccounts&&mandaTr) estado.obAccounts=sinTrDelBanco(estado.obAccounts);"]]],
  /* El puente saca lo de TR de `obAccounts`. Con la lista fusionada entera, eso chocaba con lo que el otro
     móvil acabara de leer de CUALQUIER banco, y su dinero se iba con el que perdía (22/12/2026). */
  ["un móvil lee el puente y el otro, otro banco: no se pierde ninguna lectura", (c) => {
    const cx = (value, key = "c1") => ({ key, ent: "caixa", iban: null, name: "Otro banco", value, cur: "EUR", aspsp: "CaixaBank" });
    const mas = (...x) => (m) => m.con({ obAccounts: [...m.s.obAccounts.filter((o) => o.aspsp === TR), ...x] });
    const parte = (x) => mas(...x)(movil(c).baldosa().ob(1000)).s;
    const prueba = (antes, tras, total) => [true, false].forEach((localNewer) => [false, true].forEach((gira) => {
      const ini = plano(parte(antes)), base = c.estadoSyncBase(ini);
      const A = plano(movil(c).con(ini).puente(700).s), B = plano(mas(...tras)(movil(c).con(ini).ob(950)).s);
      const f = gira ? c.fusionarEstado3(base, B, A, { localNewer }) : c.fusionarEstado3(base, A, B, { localNewer });
      assert.equal(movil(c).con(plano(f.estado)).total(), total, JSON.stringify([antes.length, tras.length, localNewer, gira]));
    }));
    prueba([cx(300)], [cx(400)], 1100);               // la leyó de nuevo
    prueba([], [cx(300)], 1000);                      // la conectó
    prueba([cx(300)], [], 700);                       // la quitó
    prueba([cx(300)], [cx(300), cx(50, "c2")], 1050); // apareció otra del mismo banco
  }, [[BANCO_A_BANCO, "if(false){"]]],
  ["la fecha de otra cuenta de este móvil no se queda con la que entra", (c) => {
    const trozo = c.alEntrar;
    assert.equal("lastTrCash" in trozo({ lastTrCash: 9000 }, {}, false), false);
    assert.equal(trozo({ lastTrCash: 9000 }, {}, true).lastTrCash, 9000, "la suya sí");
    assert.equal(trozo({ lastTrCash: 0 }, { lastTrCash: 0 }, false).lastTrCash, 0);
  }, [["if(cloudState.lastTrCash===undefined&&!sameOwner) delete baseObj.lastTrCash;", "/*lastTrCash*/"]]],

  // Quién manda.
  ["una cuenta escrita a mano, baldosa y OB 1000: 1000", total(1000, (m) => m.aMano(300).baldosa().ob(1000))],
  ["posiciones de TR sin baldosa guardada: OB 1000 cuenta igual", total(1500, (m) => m.con({ investments: [{ id: "i1", ent: "trade_republic", name: "Fondo inventado", value: 500, cost: 450, cur: "EUR" }] }).ob(1000))],
  ["manda 29 días y a los 31 ya no; el total solo cambia cuando el banco vuelve a leer", (c) => {
    const leido = (m) => m.baldosa().puente(700);
    total(700, (m) => leido(m).pasan(29 * DIA).ob(400))(c);
    total(400, (m) => leido(m).pasan(31 * DIA).ob(400))(c);
    total(700, (m) => leido(m).pasan(31 * DIA))(c);
  }, [[PLAZO, PLAZO.replace("30", "28")], [PLAZO, PLAZO.replace("30", "45")]]],
  ["lo que no es una fecha no es una lectura", (c) => ["", 0, "ayer", null, false, {}].forEach((lastTrSync) => {
    assert.equal(movil(c).ob(1000).baldosa().con({ lastTrSync }).ob(1000).total(), 1000, JSON.stringify(lastTrSync));
  })],

  // Una sola vez.
  ["al entrar el efectivo del puente, el del banco sale en ese momento", (c) => {
    total(1000, (m) => m.ob(1000).baldosa().puente(1000))(c);
    total(1000, (m) => m.ob(1000).baldosa().tarjeta(1000))(c);
  }, [[FUERA, "null"]]],
  ["y solo sale el de Trade Republic", (c) => {
    const bbva = { key: "ES1", ent: "bbva", iban: "ES1", name: "Otro banco", value: 50, cur: "EUR", aspsp: "BBVA" };
    const m = movil(c).ob(1000), otro = m.con({ obAccounts: [bbva, ...m.s.obAccounts] }).baldosa().puente(700);
    assert.deepEqual(otro.s.obAccounts, [bbva]);
    assert.equal(otro.total(), 750);
    // Sin nada que quitar, el mismo array: uno nuevo repinta y se guarda de más.
    const s = otro.s; assert.ok(c.applyTrCash(s, 650, otro.totales()).obAccounts === s.obAccounts);
  }, [[FUERA, "{obAccounts:[]}"], [FUERA, "{obAccounts:otras}"]]],
  ["un doble que ya estaba guardado se corrige en la siguiente lectura, también con el permiso caducado", total(1000, (m) => {
    const obAccounts = m.ob(1000).s.obAccounts;
    assert.equal(m.baldosa().puente(1000).con({ obAccounts }).total(), 2000, "el estado que dejaba la versión anterior");
    return m.caduca();
  }), [["if(!yaEsta) (s.obAccounts||[])", "(s.obAccounts||[])"]]],
  ["sin cuenta del puente que la sustituya, la del banco se conserva aunque caduque", (c) => {
    total(1000, (m) => m.ob(1000).baldosa().caduca())(c);
    total(1000, (m) => m.ob(1000).baldosa().puente(null).caduca())(c);
    // Guardado por la versión de antes: la lectura sin efectivo selló `lastTrSync` y mandaba el puente.
    total(1000, (m) => m.ob(1000).baldosa().con({ lastTrSync: HOY }).caduca())(c);
    // Una cuenta que está sin saldo leído no suma, así que tampoco la sustituye.
    const accounts = [{ id: "tr1", ent: "trade_republic", name: TR, value: 0, role: "diario", spendFrom: true, balanceStale: true }];
    total(1000, (m) => m.ob(1000).con({ accounts }).baldosa().con({ lastTrSync: HOY }).caduca())(c);
  }, [[YA_ESTA, "const yaEsta=puente;"], [YA_ESTA, YA_ESTA.replace("&&!cuentaSinLeer(a)", "")]]],

  // La hora de la lectura.
  ["«Aplicar» en la tarjeta de TR es una lectura del puente", (c) => {
    total(700, (m) => m.ob(1000).baldosa().tarjeta(700).pasan(HORA).ob(1000))(c);
    const m = movil(c).baldosa().tarjeta(700);
    assert.equal(m.s.lastTrSync, HOY);
    assert.equal(c.manualBalanceIsManual(m.s, m.s.accounts[0]), false, "no es un saldo escrito a mano");
    assert.equal(c.manualBalanceIsManual(m.s, movil(c).aMano(300).baldosa().s.accounts[0]), false);
    assert.equal(m.s.lastTrCash, HOY);
    const sin = movil(c).baldosa().tarjeta(null);
    assert.deepEqual([sin.s.lastTrSync, sin.s.lastTrCash], [undefined, 0], "sin efectivo no hay lectura del saldo");
  }, [[TARJETA, TARJETA.replace("Object.assign(next,{lastTrSync:Date.now()})", "next")], [TARJETA, TARJETA.replace(": next,", ": Object.assign(next,{lastTrSync:Date.now()}),")]]],
  ["`saldoLeidoDelBanco` lee la hora del puente en número y en texto", (c) => [HOY - HORA, new Date(HOY - HORA).toISOString()].forEach((lastTrSync) => {
    const m = movil(c).aMano(700).baldosa().con({ lastTrSync });
    assert.equal(c.saldoLeidoDelBanco(m.s, "trade_republic"), HOY - HORA, typeof lastTrSync);
    assert.equal(c.horaSaldoDeBanco(m.s, { aspsp_name: TR }), new Date(HOY - HORA).toISOString());
  }), [['const t=typeof v==="number"?v:Date.parse(v); return isFinite(t)&&t>0?t:0;', "const t=Date.parse(v); return isFinite(t)&&t>0?t:0;"]]],
  ["leer el puente sin efectivo no da por leído un saldo de hace días", (c) => MODOS.forEach((o) => {
    const m = movil(c, o).baldosa().puente(700).pasan(5 * DIA).puente(null);
    assert.equal(c.saldoLeidoDelBanco(m.s, "trade_republic"), HOY, "la hora del saldo que se ve");
    // Guardado por la versión de antes: posiciones de hoy y el sello del saldo, de hace cinco días.
    assert.equal(c.saldoLeidoDelBanco(m.vieja().s, "trade_republic"), HOY);
    // Sin sello en la cuenta, la hora del efectivo y no la de las posiciones.
    const s = movil(c, o).aMano(700).baldosa().con({ lastTrCash: HOY - 5 * DIA, lastTrSync: HOY }).s;
    assert.equal(c.saldoLeidoDelBanco(s, "trade_republic"), HOY - 5 * DIA);
    assert.equal(c.horaSaldoDeBanco({ ...s, accounts: [] }, { aspsp_name: TR }), HOY - 5 * DIA);
  }), [["Math.max(ms(a.saldoLeidoAt)||tr, ms(a.balanceAt))", "Math.max(ms(a.saldoLeidoAt), ms(a.balanceAt), tr)"],
    ["const tr=puente?ms(trEfectivoAt(state)):0;", "const tr=puente?ms(state.lastTrSync):0;"], [":(trEfectivoAt(state)||null)", ":(state.lastTrSync||null)"]]],

  // Actualizar la app.
  ["actualizar la app sin leer nada no cambia el total", (c) => {
    c.ahora = HOY;
    // Todo lo que calcula Inicio menos dos avisos: `sinLeer` puede volver a decir que falta un saldo y `ningunSaldo` no existía.
    const foto = (cc, s) => { const { sinLeer, ningunSaldo, ...tt } = plano(cc.totalesDe(cc.abre(plano(s)), null, (f) => f())); return tt; };
    let otraRegla = 0, conDoble = 0, otraHora = 0, previsiones = 0;
    guardados(c).forEach((s, n) => {
      const antes = foto(publicada, s), ahora = foto(c, s), dicen = (f) => c[f](s, "trade_republic") !== publicada[f](s, "trade_republic");
      /* El saldo no se mueve. Donde cambia la hora que se le supone (`lastTrSync` en número no se entendía; sin el
         puente al mando vale la del banco) sí puede moverse la previsión de sus recibos, hasta la siguiente lectura. */
      if (dicen("saldoLeidoDelBanco")) {
        otraHora++;
        ["minByBank", "minDayByBank", "evsByBank"].forEach((k) => {
          if (JSON.stringify(ahora[k]) !== JSON.stringify(antes[k])) previsiones++;
          delete ahora[k]; delete antes[k];
        });
      }
      assert.deepEqual(ahora, antes, `estado ${n}: ${JSON.stringify(s)}`);
      if (dicen("saldoLoMandaPuenteNativo")) otraRegla++;
      if (s.accounts.length > 1 && s.obAccounts.length) conDoble++;
    });
    assert.ok(otraRegla > 100 && conDoble > 200 && otraHora > 50, `la muestra pasa por el cambio: ${[otraRegla, conDoble, otraHora]}`);
    assert.ok(previsiones > 0 && previsiones < 30, `y la previsión se mueve en pocos: ${previsiones / 3} estados`);
  }, [[ABRE, ABRE + ' if(saved&&(saved.accounts||[]).some(function(a){ return a&&a.ent==="trade_republic"; })) saved.obAccounts=[];']]],
];

// Lo que puede haber guardado en un móvil el día que se actualiza: cada lectura del puente que ha habido
// o no, con cada forma de tener el saldo. El rol, los recibos y lo demás van rotando.
const guardados = (c) => {
  const out = [], iso = (ms) => new Date(ms).toISOString(), iban = "DE00000000000000000001";
  const lecturas = [() => undefined, () => 0, () => "", () => "ayer", (h) => h - HORA, (h) => iso(h - HORA), (h) => h - 29 * DIA, (h) => h - 60 * DIA, (h) => h + DIA];
  const cuentas = [() => null, () => ({}), (h) => ({ saldoLeidoAt: iso(h - 4 * DIA) }), (h) => ({ bankIban: iban, balSaldo: 812.4, balanceAt: iso(h - 4 * DIA) }), () => ({ bankIban: iban, balSaldo: 812.4 })];
  const enBanco = [null, {}, { stale: true, staleKind: "expired" }];
  lecturas.forEach((lectura) => [undefined, [], ["trade_republic"]].forEach((brokersOn) => cuentas.forEach((cuenta) => enBanco.forEach((ob) => {
    const n = out.length, s = plano(c.buildEmpty()), role = ["diario", "ambos", "fijos"][n % 3];
    // Dos de cada cinco llevan sin abrirse desde el 27 de noviembre: falta cerrar ese mes y sus lecturas son de entonces.
    const cierra = n % 5 < 2, h = cierra ? HOY - 25 * DIA : HOY, a = cuenta(h);
    out.push({ ...s, lastTrSync: lectura(h), settings: { ...s.settings, brokersOn }, trAnchor: cierra ? "2026-11" : "2026-12",
      accounts: (a ? [{ id: "tr1", ent: "trade_republic", name: TR, value: 812.4, role, spendFrom: role !== "fijos", ...a }] : [])
        .concat({ id: "sa1", ent: "sabadell", name: "Otro banco", value: 100, role: "fijos" }),
      obAccounts: ob ? [{ key: iban, ent: "trade_republic", iban, name: TR, value: 640.3, cur: "EUR", aspsp: TR, ...ob }] : [],
      obSinSaldo: !ob && n % 4 === 1 ? [{ aspsp: TR, ent: "trade_republic", key: null }] : [],
      obBalAt: n % 2 ? { [TR]: iso(h - 2 * HORA) } : {},
      fixed: n % 11 < 5 ? [{ id: "r1", name: "Recibo inventado", amount: 35.5, freq: "mes", day: 21, account: "trade_republic" }] : [],
      investments: n % 7 < 3 ? [{ id: "i1", ent: "trade_republic", name: "Fondo inventado", value: 500, cost: 450, cur: "EUR" }] : [],
      expenses: ["2026-11-20", "2026-11-20", "2026-12-15"].map((d, i) => ({ id: "g" + i, merchant: "Comercio " + i, category: "super", amount: 12.5 + i,
        date: d + "T10:00:00Z", ent: "trade_republic", status: "BOOK", ...(n % 3 ? { source: "ob:trade_republic#" + i } : { manual: true }), ...(i === 1 && n % 4 === 2 ? { possibleDup: true } : null) })) });
  }))));
  return out;
};
const publicada = carga(execFileSync("git", ["show", "b345289b278e2fa12c3437c3c223eeb139787b5e:public/index.html"], { cwd: fileURLToPath(raiz), encoding: "utf8", maxBuffer: 8e6 }).replace(/\r\n/g, "\n"));

const bueno = carga(html);
let muertos = 0;
REGLAS.forEach(([nombre, regla, mutantes = []]) => t(nombre, () => {
  regla(bueno);
  mutantes.forEach(([de, a]) => {
    assert.equal(html.split(de).length, 2, `el mutante toca un solo sitio real: ${de}`);
    const roto = carga(html.replace(de, () => a));
    assert.throws(() => regla(roto), assert.AssertionError, `sigue vivo: ${de} → ${a}`);
    muertos++;
  });
}));

if (rojos) { console.error(`tr-open-banking: ${rojos} en rojo`); process.exit(1); }
console.log(`tr-open-banking: OK (${muertos} mutantes muertos)`);
