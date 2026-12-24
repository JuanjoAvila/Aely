/* PR 254 — Dos compras iguales (mismo día, importe y comercio) pagadas con DOS bancos distintos. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { app, metodo, tablaNueva, nubePg, filasPg, pgListo, root } from "./dinero-comun.mjs";

const HOY = "2026-12-17T12:00:00Z", DIA = "2026-12-16";
const c = app(HOY);
const estado = (expenses = []) => ({
  accounts: [{ id: "cx", ent: "santander", role: "diario", spendFrom: true, value: 1000 }, { id: "sb", ent: "bbva", role: "diario", value: 1000 }],
  settings: { expenseBanks: ["bbva", "santander"] }, expenses, deleted: [], gemelos: [], fixed: [], debts: [], oneoffs: [], flows: [], investments: [], goals: [], assets: [], budget: 1000, bankTx: [] });
const tx = id => ({ ext_id: id, date: DIA, amount: 2.5, merchant: "Cafe sintetico", status: "BOOK" });
// Como lo manda hoy el servidor: cada banco con su cuenta y los movimientos dentro.
const lectura = [["Banco Santander", "IBAN-SINTETICO-A", "a1"], ["BBVA", "IBAN-SINTETICO-B", "b1"]].map(([aspsp, iban, id]) =>
  ({ aspsp, ok: true, accounts: [{ uid: "u-" + id, iban, ok: true, count: 1, transactions: [tx(id)] }], transactions: [tx(id)] }));
const dos = () => c.importObExpenses(estado(), c.flattenBankTx(lectura), lectura) || [];
const cent = l => l.reduce((n, e) => n + Math.round((e.amount ?? Number(e.importe)) * 100), 0);

test("control: el móvil que lee los bancos ve los dos gastos (5,00 €) y los conserva al mezclar", () => {
  const d = dos(); assert.equal(d.length, 2); assert.equal(cent(d), 500);
  assert.deepEqual([...d.map(e => e.ent)].sort(), ["bbva", "santander"]); assert.ok(d.every(e => e.obAcc));
  assert.equal(cent(c.mergeExpensesFromCloud(d, []).list), 500);
});
for (const via of ["addExpense", "addExpensesBatch"]) test("la nube guarda los dos · " + via, { skip: !pgListo && "sin DINERO_PG" }, async () => {
  tablaNueva(); const sb = nubePg(), f = metodo(c, via, sb), d = dos();
  if (via === "addExpense") for (const e of d) await f(e); else await f(d);
  assert.equal(cent(filasPg()), 500, "céntimos guardados en la nube");
});
test("el segundo móvil (o este tras reinstalar) ve los 5,00 €", { skip: !pgListo && "sin DINERO_PG" }, async () => {
  tablaNueva(); await metodo(c, "addExpensesBatch", nubePg())(dos());
  assert.equal(cent(c.mergeExpensesFromCloud([], filasPg().map(c.expenseFromRow)).list), 500);
});
test("reintentar en la siguiente lectura acaba subiendo el que falta", { skip: !pgListo && "sin DINERO_PG" }, async () => {
  tablaNueva(); const f = metodo(c, "addExpensesBatch", nubePg()), d = dos();
  for (let i = 0; i < 3; i++) await f(d);
  assert.equal(filasPg().length, 2);
});
test("importar el histórico conserva los dos en el propio móvil", { skip: !pgListo && "sin DINERO_PG" }, async () => {
  tablaNueva(); const d = dos().map(e => ({ ...e, source: "ob-hist" }));
  const r = await metodo(c, "addExpensesBatch", nubePg())(d);
  assert.equal(cent(c.histApplyBatchAck(d, r.cloudIds, { offline: false }).kept), 500);
});
test("sin cuenta conocida (enlace antiguo), la mezcla del propio móvil conserva los dos", () => {
  const d = dos().map(e => ({ ...e, obAcc: undefined }));
  assert.equal(cent(c.mergeExpensesFromCloud(d, []).list), 500);
});
test("aunque la nube tuviera las dos filas, el servidor (widget) suma 5,00 €", async () => {
  const s = await import("file://" + root + "/supabase/functions/_shared/presupuesto.ts");
  const filas = dos().map((e, i) => ({ id: e.id, user_id: "u", fecha: new Date(Date.parse(e.date) + i).toISOString(), importe: e.amount, comercio: e.merchant, cat: e.category, source: c.expenseSourceForCloud(e) }));
  assert.equal(cent(s.filasComoLaApp(filas, [])), 500);
});
test("control: dos cafés iguales del MISMO banco sí llegan los dos a la nube", { skip: !pgListo && "sin DINERO_PG" }, async () => {
  tablaNueva(); const l = [{ ...lectura[0], accounts: [{ ...lectura[0].accounts[0], count: 2, transactions: [tx("a1"), tx("a2")] }] }];
  const d = c.importObExpenses(estado(), c.flattenBankTx(l), l); await metodo(c, "addExpensesBatch", nubePg())(d);
  assert.equal(cent(filasPg()), 500);
});
