/* PR 43 y 218 — Dos móviles deciden cosas distintas del mismo cargo del banco. «¿Repetido?» y «es la cuota de…»
   viajan juntos en un solo texto (`source`), y cada móvil lo reescribe ENTERO con su copia, aunque sea vieja.
   Solo casos que se pueden hacer desde la pantalla (el banco de un cargo del banco no se puede cambiar). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { app, metodo, UID } from "./dinero-comun.mjs";
const c = app("2026-12-17T12:00:00Z"), id = "550e8400-e29b-41d4-a716-446655440001", FECHA = "2026-12-16T12:00:00.000Z";
const viejo = { id, date: FECHA, amount: 230, merchant: "Cargo Ejemplo", category: "otros", source: "ob", ent: "bbva", possibleDup: true };
const prestamo = { id: "prestamo", name: "Prestamo", value: 3000, monthly: 200, months: 20, day: 20, asOf: 2026 * 12 + 11, account: "bbva" };
// Tabla de una fila que filtra y actualiza como la nube.
function nube(source, cat) {
  const row = { id, user_id: UID, source, cat, fecha: FECHA, importe: 230, comercio: "Cargo Ejemplo" };
  return { row, auth: { getSession: async () => ({ data: { session: { user: { id: UID } } } }) }, from() {
    const f = []; let p = null; const q = { select: () => q, update: x => (p = x, q), eq: (k, v) => (f.push([k, v]), q), is: (k, v) => (f.push([k, v]), q),
      maybeSingle: async () => ({ data: { ...row }, error: null }),
      then: (a, b) => Promise.resolve().then(() => { if (!f.every(([k, v]) => row[k] === v)) return { data: [], error: null }; const d = [{ ...row }]; if (p) Object.assign(row, p); return { data: d, error: null }; }).then(a, b) };
    return q; } };
}
// Vale respetar lo del otro o fallar y avisar; no borrarlo callando.
async function escribe(name, args, sb) { try { await metodo(c, name, sb)(...args); return false; } catch { return true; } }
// Lo que ve en Recibos un móvil que baja la fila de cero, después de que el motor busque sus cuotas.
function pendiente(row) {
  let s = { debts: [prestamo], expenses: row ? [c.expenseFromRow(row)] : [], fixed: [], flows: [], oneoffs: [], bankTx: [], deleted: [], goals: [], investments: [], settings: { expenseBanks: ["bbva"] },
    accounts: [{ id: "tr", ent: "bbva", value: 1000, role: "diario", spendFrom: true }], cuotaAlias: { "bbva|cargo ejemplo": "prestamo" } };
  const r = c.marcarCuotasDeDeuda(s); if (r) s = r.state;
  return c.planChargesMonth(s, 12, 2026, 17).pendingBillsTotal;
}
const ENLAZADA = "ob:bbva~deuda.prestamo~mano";
test("control: sin el cargo, hoy (día 17) la cuota del día 20 sale pendiente", () => assert.equal(pendiente(null), 200));
test("control: enlazada en un móvil y sin nadie más, la cuota sale pagada", () => assert.equal(pendiente(nube(ENLAZADA, "deudas").row), 0));
test("control: «son distintos» sin nadie más quita solo la marca", async () => { const sb = nube("ob:bbva#dup", "otros"); await escribe("setExpenseDup", [viejo, false], sb); assert.equal(sb.row.source, "ob:bbva"); });
test("A) el otro ya la enlazó a Prestamo; este, con la copia vieja, dice «son distintos»: el enlace sigue", async () => {
  const sb = nube(ENLAZADA, "deudas"), aviso = await escribe("setExpenseDup", [viejo, false], sb); assert.ok(aviso || sb.row.source === ENLAZADA, "queda «" + sb.row.source + "» sin avisar"); });
test("A) y en Recibos la cuota de 200 € sigue pagada", async () => {
  const sb = nube(ENLAZADA, "deudas"); await escribe("setExpenseDup", [viejo, false], sb); assert.equal(pendiente(sb.row), 0); });
test("B) el otro ya dijo «son distintos»; este, con la copia vieja, la enlaza a Prestamo: no vuelve la marca de repetido", async () => {
  const sb = nube("ob:bbva", "otros"), aviso = await escribe("setExpenseDeuda", [{ ...viejo, category: "deudas", debtId: "prestamo", debtManual: true }], sb);
  assert.ok(aviso || !sb.row.source.includes("#dup"), "queda «" + sb.row.source + "» sin avisar"); });
test("B) y en Recibos la cuota de 200 € sale pagada", async () => {
  const sb = nube("ob:bbva", "otros"); await escribe("setExpenseDeuda", [{ ...viejo, category: "deudas", debtId: "prestamo", debtManual: true }], sb); assert.equal(pendiente(sb.row), 0); });
