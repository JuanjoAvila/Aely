/* UN INGRESO DEL BANCO TAMBIÉN SE PUEDE CAMBIAR (22/12/2026). La ficha escondía las categorías en todo lo
 * que entra: el abono que el banco trae sin nombre se quedaba en «Ingreso» sin forma de sacarlo de ahí,
 * aunque el aviso del candado dice que la categoría sí se corrige. Datos ficticios.
 *   · la ficha las enseña, con las suyas delante; Apuntar sigue sin enseñarlas en un ingreso;
 *   · cambiarla no enseña nada para el futuro, no toca otras filas ni compra participaciones;
 *   · aguanta la siguiente bajada y llega al otro móvil.
 * Carga los módulos sueltos, no public/index.html: no hace falta compilar para correrla. */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const fuente = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const js = JSON.parse(fuente("src/build-order.json")).map((f) => fuente("src/modules/" + f)).join("\n");
const html = fuente("src/shell.html").replace("<!--MC_APP_SCRIPT-->", () => js);
const gastosSrc = fuente("src/modules/04-tab-gastos.js");
const plano = (v) => JSON.parse(JSON.stringify(v));
const uuid = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");

const ENTRA = { id: uuid(1), date: "2026-12-10T12:00:00.000Z", amount: -7.31, merchant: "Movimiento", obName: "Movimiento", category: "ingreso", source: "ob", ent: "trade_republic", status: "BOOK" };
const DEVUELVE = { id: uuid(2), date: "2026-12-09T12:00:00.000Z", amount: -20, merchant: "Tienda Ejemplo", obName: "Tienda Ejemplo", category: "ingreso", source: "ob", ent: "trade_republic", status: "BOOK" };
const COMPRA = { id: uuid(3), date: "2026-12-08T12:00:00.000Z", amount: 35, merchant: "Tienda Ejemplo", obName: "Tienda Ejemplo", category: "otros", source: "ob", ent: "trade_republic", status: "BOOK" };
const estado = (extra) => plano(Object.assign({
  accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 900, role: "diario", spendFrom: true, rewardInv: "f1" }],
  investments: [{ id: "f1", ent: "trade_republic", name: "Fondo ficticio", cur: "EUR", shares: 10, value: 100, cost: 80 }],
  settings: { expenseBanks: ["trade_republic"] }, expenses: [ENTRA, DEVUELVE, COMPRA], debts: [], goals: [], fixed: [], flows: [], oneoffs: [], deleted: [], bankTx: [], budget: 500,
}, extra));

function app(state) {
  const c = loadPureLogic(html), nube = [];
  c.__nube = (e, cat) => { nube.push([e.id, cat]); return Promise.resolve(0); };
  vm.runInContext("cloud.enabled=function(){return true;};cloud.setExpenseCat=function(e,cat){return __nube(e,cat);};", c);
  const i = gastosSrc.indexOf("  const subeCat=function("), j = gastosSrc.indexOf("  // Las órdenes de «Pregúntame»", i);
  assert.ok(i > 0 && j > i);
  const a = { c, nube, state };
  a.setCat = vm.runInContext("(function(set,showToast,withdrawalPending,sourceActionBusy,recognizeWithdrawal){" + gastosSrc.slice(i, j) + "return setCat;})", c)(
    (u) => { a.state = u(a.state); }, () => {}, { current: {} }, () => false, () => assert.fail("no es una retirada"));
  a.fila = (n) => a.state.expenses.find((e) => e.id === uuid(n));
  return a;
}

/* La ficha de verdad, en árbol: `ExpenseDetailSheet` y dentro su `ExpenseFichaLayout`. */
function pinta(c, tipo, props) {
  const nodos = [];
  c.React.createElement = (type, p, ...hijos) => { const n = { type, props: p || {}, hijos }; nodos.push(n); return n; };
  c.ReactDOM.createPortal = (n) => n;
  c.pr6Cap = (x) => x;   // vive en 14-v4-screens, detrás de lo que se carga aquí
  c.__tipo = tipo; c.__props = props;
  const arbol = vm.runInContext("(" + tipo + ")(__props)", c);
  const dentro = (n, out = []) => { if (Array.isArray(n)) n.forEach((x) => dentro(x, out)); else if (n && n.type) { out.push(n); dentro(n.hijos, out); } return out; };
  return dentro(arbol);
}
const ids = (l) => Array.from(l, (x) => x.id);
function ficha(c, exp, state) {
  const nada = () => {}, vm1 = vm.runInContext("[ExpenseFichaLayout,ExpenseCategorySheet,ExpenseCategoryGrid]", c);
  const n = pinta(c, "ExpenseDetailSheet", { exp, state, set: nada, setCat: nada, setEditExp: nada, saveEdit: nada, onClose: nada, showToast: nada, ensayo: true,
    editExp: { id: exp.id, merchant: exp.merchant, amount: String(Math.abs(exp.amount)), income: exp.amount < 0, date: exp.date.slice(0, 10) } });
  const lay = n.find((x) => x.type === vm1[0]), hoja = n.find((x) => x.type === vm1[1]);
  assert.ok(lay && hoja, "la ficha se pinta");
  const rejilla = pinta(c, "ExpenseFichaLayout", lay.props).find((x) => x.type === vm1[2]);
  return { lay: lay.props, todas: ids(hoja.props.items), rejilla: rejilla ? ids(rejilla.props.items) : null };
}

test("la ficha de un ingreso del banco enseña sus categorías, con las suyas delante", () => {
  const s = estado(), f = ficha(app(s).c, s.expenses[0], s);
  assert.ok(f.rejilla, "la ficha de un ingreso no pinta ninguna categoría");
  assert.deepEqual(f.rejilla.slice(0, 3), ["ingreso", "inversion", "traspaso"]);
  assert.deepEqual(f.todas.slice(0, 3), ["ingreso", "inversion", "traspaso"]);
  assert.ok(f.todas.includes("super"), "una devolución puede ir a su categoría de gasto");
  assert.equal(new Set(f.todas).size, f.todas.length, "sin repetidas");
  assert.ok(!f.todas.includes("hogar_aporte"), "la aportación solo con la convivencia activa");
  const con = estado({ convivencia: { activa: true, desde: "2026-12-01", importe: 600 } });
  assert.ok(ficha(app(con).c, con.expenses[0], con).todas.includes("hogar_aporte"));
});

test("la ficha de un gasto y Apuntar siguen como estaban", () => {
  const s = estado(), a = app(s), f = ficha(a.c, s.expenses[2], s);
  assert.ok(f.rejilla.length > 0);
  assert.ok(!f.todas.includes("ingreso"), "un gasto no se vuelve ingreso cambiando la categoría");
  assert.deepEqual(f.todas.slice(-2), ["inversion", "traspaso"]);
  const grid = vm.runInContext("ExpenseCategoryGrid", a.c);
  const apuntar = Object.assign({}, f.lay, { kind: "ingreso", testPrefix: "ap", catsIngreso: undefined });
  assert.equal(pinta(a.c, "ExpenseFichaLayout", apuntar).some((x) => x.type === grid), false);
});

test("sacarlo de Ingreso deja de contar, no compra participaciones y se puede volver atrás", () => {
  const s = estado(), a = app(s), dia = new Date(2026, 11, 20, 12);
  const mes = () => { const b = a.c.monthBudgetStats(a.state, dia, null, "split"); return [Math.round(b.spent * 100), Math.round(b.income * 100)]; };
  const antes = mes();
  a.setCat(a.fila(1), "inversion");
  assert.equal(a.fila(1).category, "inversion");
  assert.equal(a.fila(1).amount, -7.31, "el importe del banco no se toca");
  assert.deepEqual(mes(), [antes[0], antes[1] - 731], "sale de los ingresos y no toca lo gastado");
  assert.deepEqual(plano(a.state.investments), plano(s.investments), "una entrada no compra participaciones");
  assert.equal("investInvId" in a.fila(1), false);
  assert.deepEqual(plano(a.state.accounts), plano(s.accounts), "ni mueve el saldo");
  a.setCat(a.fila(1), "ingreso");
  assert.deepEqual(mes(), antes);
  assert.deepEqual(a.nube, [[uuid(1), "inversion"], [uuid(1), "ingreso"]]);
});

test("cambiar una devolución no enseña nada ni arrastra las compras de esa tienda", () => {
  for (const cat of ["ropa", "ingreso"]) {
    const a = app(estado());
    a.setCat(a.fila(2), cat);
    assert.equal(a.fila(2).category, cat);
    assert.equal(a.fila(3).category, "otros", cat + ": la compra sigue en Otros");
    assert.deepEqual(plano(a.state.catOverrides || {}), {}, cat);
    assert.deepEqual(plano(a.state.catRules || {}), {}, cat);
  }
  const b = app(estado());
  b.setCat(b.fila(3), "ropa");
  assert.deepEqual(plano(b.state.catOverrides), { "tienda ejemplo": "ropa" }, "de un gasto se sigue aprendiendo");
});

test("aguanta la siguiente bajada, llega al otro móvil y su respuesta manda después", () => {
  const a = app(estado()), c = a.c, remota = (cat) => [{ id: uuid(1), fecha: ENTRA.date, importe: -7.31, comercio: "Movimiento", ob_name: "Movimiento", cat, source: "ob:trade_republic" }];
  // El mismo orden que `syncCloudExpenses`, con las dos pasadas que pueden recategorizar.
  const baja = (lista, cat, at) => {
    const k = c.keepCategoryChoices(lista, remota(cat).map(c.expenseFromRow), at);
    const l = c.mergeExpensesFromCloud(k.prev, k.incoming, at).list;
    const r = c.reconcileObDupes(c.fixMovInvasion(estado({ expenses: plano(l) })));
    return { lista: r.state.expenses, recat: k.recat, cat: r.state.expenses.find((e) => e.id === uuid(1)).category };
  };
  a.setCat(a.fila(1), "traspaso");
  const mio = [plano(a.fila(1))];
  const vieja = baja(mio, "ingreso", 1000);
  assert.equal(vieja.cat, "traspaso", "la nube aún no se ha enterado: manda lo suyo");
  assert.deepEqual(Array.from(vieja.recat, (x) => x.cat), ["traspaso"], "y se vuelve a subir");
  assert.equal(baja(vieja.lista, "traspaso", 2000).cat, "traspaso");
  assert.equal(baja([plano(ENTRA)], "traspaso", 2000).cat, "traspaso", "el otro móvil lo toma");
  assert.equal(baja(baja(vieja.lista, "traspaso", 2000).lista, "ingreso", 3000).cat, "ingreso", "y si allí lo devuelve, vale lo último");
});
