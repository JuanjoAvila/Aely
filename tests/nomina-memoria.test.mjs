#!/usr/bin/env node
/**
 * LO RECORDADO DE LA NÓMINA QUE LLEGÓ ANTES NO SE QUEDA VIEJO (28/12/2026).
 * La pregunta, lo contestado y el saldo salen de listas que la app calcula una vez y recuerda (los movimientos por mes, los traspasos
 * propios, lo dicho). Si a lo que miran les falta algo, la pantalla enseña una nómina de más o de menos. Cada caso pide primero lo de antes
 * (y lo deja recordado), cambia UNA cosa como la cambia la app y exige dos cosas: que el resultado sea otro (si no, el caso no
 * vigila nada) y que sea el de un estado recién clonado, que no tiene nada recordado. Todo inventado.
 */
import assert from "node:assert/strict";
import vm from "node:vm";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const x = loadPureLogicFromFile();
let ahora = 0;
x.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [ahora])); } static now() { return ahora; } };
const at = (d, h = 12) => Date.parse(d + "T" + String(h).padStart(2, "0") + ":00:00"), iso = (d, h) => new Date(at(d, h)).toISOString();
const copia = (o) => JSON.parse(JSON.stringify(o));

const fila = (id, d, eur, m, mas) => ({ id, ent: "sabadell", date: d + "T06:00:00.000Z", amount: -eur, merchant: m, obName: m, category: "ingreso", source: "ob", status: "BOOK", obAcc: "Isabadell", extId: "X" + id, ...mas });
const entra = (id, name, amount, day, mas) => ({ id, kind: "income", name, amount, to: "sabadell", day, ...mas });
const cuenta = (ent, mas) => ({ id: ent, ent, name: ent, role: "fijos", value: 3000, balSaldo: 3000, bankIban: "I" + ent, balanceAt: iso("2026-12-30", 20), anclaReglas: { r: 240, v: 3000, t: iso("2026-12-30", 20) }, ...mas });
const casa = (mas) => ({
  accounts: [cuenta("sabadell"), cuenta("revolut", { role: "diario", spendFrom: true })],
  flows: [entra("f", "Nomina Roble", 2000, 31)], expenses: [fila("n", "2026-12-28", 2000, "ROBLE INDUSTRIAL SL")],
  fixed: [], debts: [], oneoffs: [], deleted: [], investments: [], assets: [], obAccounts: [], bankTx: [], gemelos: [], reciboNo: [],
  settings: { expenseBanks: ["revolut"], profile: { fullName: "Carlos Prueba Ejemplo" } }, _netoUnaCuenta: true, trAnchor: "2026-12", trasAbonoDesde: 20261101, ...mas,
});
// Lo que se ve de cada entrada: el día en que llegó, lo que se pregunta y el saldo.
function ve(s, y = 2026, m = 12) {
  const i = x.insumosSaldoGasto(s);
  return JSON.stringify([s.flows.map((f) => [f.id, x.flowAdelantado(s, f, y, m)]),
    x.adelantoPreguntas(s, ahora).map((q) => [q.e.id, q.f.id, q.m]), s.accounts.map((a) => x.saldoCuentaMostrada(a, i))]);
}
let n = 0;
function caso(que, s, cambia) {
  ahora = at("2026-12-31", 9);
  const antes = ve(s); assert.equal(ve(s), antes, que + ": dos veces seguidas, lo mismo");
  const t = cambia(s) || s, da = ve(t), limpio = ve(copia(t));
  assert.notEqual(limpio, antes, que + ": el caso no cambia nada y no vigila nada");
  assert.equal(da, limpio, que + ": enseña lo recordado de antes");
  n++;
}
const con = (s, o) => ({ ...s, ...o }), otra = (s, id, o) => s.accounts.map((a) => (a.id === id ? { ...a, ...o } : a));

// ---- Lo que hace él ----
caso("añadir un gasto", casa({ expenses: [] }), (s) => con(s, { expenses: [fila("n", "2026-12-28", 2000, "ROBLE INDUSTRIAL SL")] }));
caso("quitar un gasto", casa(), (s) => con(s, { expenses: [] }));
caso("cambiar el importe de la entrada en Plan", casa(), (s) => con(s, { flows: [{ ...s.flows[0], amount: 5000 }] }));
caso("cambiar el día de la entrada en Plan", casa(), (s) => con(s, { flows: [{ ...s.flows[0], day: 5 }] }));
const dudosa = () => casa({ flows: [entra("f", "Sueldo", 2000, 31)], expenses: [fila("n", "2026-12-28", 1700, "ROBLE INDUSTRIAL SL")] });
caso("contestar que sí", dudosa(), (s) => con(s, x.adelantoDice(s, s.expenses[0], "si", "f", 2026 * 12 + 12, ahora)));
caso("contestar que no", casa(), (s) => con(s, x.adelantoDice(s, s.expenses[0], "no", "f", 2026 * 12 + 12, ahora)));
caso("cambiar el rol de la cuenta", casa(), (s) => con(s, { accounts: otra(s, "sabadell", { role: "ahorro" }) }));
caso("leer el banco", casa({ accounts: [cuenta("sabadell", { balanceAt: iso("2026-12-27", 20), anclaReglas: { r: 240, v: 3000, t: iso("2026-12-27", 20) } }), cuenta("revolut", { role: "diario", spendFrom: true })] }),
  (s) => x.applyBankBalances(s, [{ aspsp: "Sabadell", ok: true, accountPhases: 1, balanceAt: iso("2026-12-30", 20), accounts: [{ uid: "Isabadell", iban: "Isabadell", balanceOk: true, balanceAt: iso("2026-12-30", 20), balances: [{ type: "CLBD", amount: 5000 }] }] }]).state);
{ // Pasar la medianoche con la app abierta: el mismo estado, otro día.
  const s = casa({ flows: [entra("f", "Nomina Roble", 2000, 31), entra("g", "Nomina Globex", 900, 2)], expenses: [fila("n", "2026-12-28", 2000, "ROBLE INDUSTRIAL SL"), fila("h", "2026-12-30", 900, "NOMINA GLOBEX SA")] });
  const dia = (d, h) => { ahora = at(d, h); const q = d.split("-").map(Number); return [ve(s, q[0], q[1]), ve(copia(s), q[0], q[1])]; };
  const a = dia("2026-12-31", 23), b = dia("2027-01-01", 0), c = dia("2026-12-31", 23);
  assert.equal(a[0], a[1]); assert.equal(b[0], b[1], "pasada la medianoche enseña lo del mes anterior"); assert.notEqual(a[0], b[0]); assert.equal(c[0], a[0]); n++;
}

// ---- Una a una, cada cosa que mira el cálculo ----
const siDicho = (mas) => { ahora = at("2026-12-31", 9); const s = casa(mas); return con(s, x.adelantoDice(s, s.expenses[0], "si", "f", 2026 * 12 + 12, ahora)); };
{
  const s = siDicho(), a = ve(s); ahora = at("2026-12-31", 9);
  assert.notEqual(a, ve(copia(s), 2027, 12)); assert.equal(ve(s, 2027, 12), ve(copia(s), 2027, 12), "el año"); assert.equal(ve(s, 2026, 11), ve(copia(s), 2026, 11), "el mes"); n++;
}
{ // Dos bancos leídos a la misma hora: lo de uno no es lo del otro.
  const s = casa({ accounts: [cuenta("sabadell"), cuenta("revolut")], flows: [entra("f", "Nomina Roble", 2000, 31), entra("g", "Nomina Globex", 900, 31, { to: "revolut" })],
    expenses: [fila("n", "2026-12-28", 2000, "ROBLE INDUSTRIAL SL"), fila("h", "2026-12-29", 900, "NOMINA GLOBEX SA", { ent: "revolut", obAcc: "Irevolut" })] });
  ahora = at("2026-12-31", 9); assert.equal(JSON.stringify(JSON.parse(ve(s))[1]), '[["h","g",24324],["n","f",24324]]', "el banco"); n++;
}
// El cierre y los desplazamientos mueven la cuenta EN SU SITIO: ni la lista ni la cuenta son otras.
caso("el valor de la cuenta, movido en su sitio", siDicho(), (s) => { s.accounts[0].value += 100; });
caso("lo borrado", casa(), (s) => con(s, { deleted: [x.expenseDeletionKey(s.expenses[0])] }));
{ // Dijo que era una, la borró él a mano, y en el banco hay otra: el rastro del borrado viaja en `gemelos`.
  ahora = at("2026-12-31", 9);
  const vieja = fila("v", "2026-12-26", 1950, "NOMINA ROBLE"), s0 = casa({ expenses: [vieja, fila("n", "2026-12-28", 2000, "ROBLE INDUSTRIAL SL")] }), l = x.bankDeletionLink(vieja);
  const s = con(s0, { ...x.adelantoDice(s0, vieja, "si", "f", 2026 * 12 + 12, ahora), deleted: [l.banco] });
  caso("el rastro de lo que borró él", s, (t) => con(t, { gemelos: [l] }));
}
const aprendida = (mas) => casa({ flows: [entra("f", "Sueldo", 2000, 31)], expenses: [fila("n", "2026-12-30", 2160, "ROBLE INDUSTRIAL"), fila("p", "2026-11-30", 2000, "ROBLE INDUSTRIAL")], ...mas });
caso("su nombre en el perfil", aprendida(), (s) => con(s, { settings: { ...s.settings, profile: { fullName: "Roble Industrial" } } }));
caso("los bancos de gasto diario", casa({ accounts: [cuenta("revolut", { role: "diario", spendFrom: true }), cuenta("sabadell", { role: "ambos", balanceAt: iso("2026-12-27", 20), anclaReglas: { r: 240, v: 3000, t: iso("2026-12-27", 20) } })] }),
  (s) => con(s, { settings: { ...s.settings, expenseBanks: ["revolut", "sabadell"] } }));
caso("desde cuándo abonan los traspasos", casa({ trasAbonoDesde: 20270601, flows: [entra("f", "Nomina Roble", 2000, 31), { id: "t", kind: "transfer", name: "Fijos", amount: 2000, from: "revolut", to: "sabadell", day: 28 }] }),
  (s) => con(s, { trasAbonoDesde: 20261101 }));
// Una transferencia suya de un banco a otro no es una nómina, salvo que él haya dicho que esa salida es «Otros»: del comercio o de todos.
const suya = () => aprendida({ flows: [entra("f", "Sueldo", 2000, 31)], settings: { expenseBanks: ["revolut"], profile: { fullName: "Sofia Abril" } },
  expenses: [fila("n", "2026-12-30", 2160, "SOFIA ABRIL"), fila("p", "2026-11-30", 2000, "SOFIA ABRIL"), fila("o", "2026-12-30", -2160, "Transferencia", { ent: "revolut", obAcc: "Irevolut", category: "otros" })] });
caso("la categoría que le puso a ese comercio", suya(), (s) => con(s, { catOverrides: { [x.catKey("Transferencia")]: "otros" } }));
{
  const s = suya(), regla = (r) => vm.runInContext("USER_CAT_RULES=" + JSON.stringify(r), x);
  caso("la regla de categoría", s, (t) => { regla({ [x.catRuleKey(t.expenses[2])]: { cat: "otros" } }); });
}
{ // Para buscar nóminas solo se miran las filas que entran, pero un traspaso también es lo que SALE: el del día 1 hecho el 30 se sigue ofreciendo.
  const s = casa({ flows: [{ id: "t", kind: "transfer", name: "Fijos", amount: 500, from: "sabadell", to: "revolut", day: 1 }], expenses: [fila("o", "2026-11-30", -500, "Transferencia", { category: "traspaso" })] });
  assert.equal(x.flowFilasElegibles(s, s.flows[0], 2026, 12, 2).map((q) => q.id).join(), "o", "el traspaso que salió el mes anterior"); n++;
}
console.log("Lo recordado de la nómina adelantada no se queda viejo: " + n + " casos");
