#!/usr/bin/env node
/**
 * IMPORTAR HISTÓRICO — duplicados de RECIBO dentro del propio lote.
 *
 * Caso real (2026-07-31): 3 meses de histórico de La Caixa, "aceptar todo", y Revolut (donde
 * vive el rol de Fijos) se fue a -9k. La causa: una factura recurrente (alquiler, seguro…)
 * aparece una vez por mes en el extracto — son 3 movimientos reales, pero la MISMA factura. Sin
 * dedupe entre candidatos del propio lote, "Recibo" se marcaba las 3 veces y creaba 3 Fijos
 * idénticos, cada uno cobrándose TODOS los meses en el motor (`monthNetForAccount`): la factura
 * se restaba 3 veces cada mes, para siempre.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";
import { conRetirado } from "./helpers/retirado-i312.mjs";

const ctx = conRetirado(loadPureLogicFromFile());
const i18nSrc = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "modules", "01-i18n.js"), "utf8");

function t(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); }
  catch (e) { console.error(`  ✗ ${name}`); throw e; }
}

console.log("hist-import-dup");

const cand = (o) => Object.assign({ id: null, date: "2026-07-01", amount: 30, merchant: "SEGURO COCHE", note: "", card: false, ent: "revolut", kind: "out" }, o);

// La clave de «misma factura» (`histReciboDupKey`) es la que usa `histFijosFromSelection` para
// crear un solo Fijo por recibo; el descarte dentro del lote que la estrenó se borró el 12/12.
const k = (o) => ctx.histReciboDupKey(cand(o));
t("la misma factura repetida 3 meses comparte clave, aunque cambien fecha y mayúsculas", () => {
  assert.equal(k({ date: "2026-07-28", merchant: "SEGURO COCHE" }), k({ date: "2026-05-28", merchant: "Seguro Coche" }));
});

t("importes distintos no son la misma factura", () => {
  assert.notEqual(k({ amount: 30 }), k({ amount: 45 }));
});

t("distinto banco (ent) no es la misma factura aunque coincidan nombre e importe", () => {
  assert.notEqual(k({ ent: "revolut" }), k({ ent: "caixabank" }));
});

/**
 * IMPORTAR HISTÓRICO — duplicados contra lo que YA GUARDASTE (2026-08-03).
 *
 * Rediseño de la pantalla (petición 3/8, «me parece anticuada comparada con el import de Excel»):
 * antes, un candidato que coincidía por día+importe+comercio con un gasto/ingreso ya guardado
 * (pero SIN ext_id, así que no era el mismo apunte literal) se descartaba en silencio dentro de
 * `BankHistoryImport.search()` — desaparecía de la lista sin explicación. Ahora se queda, marcado,
 * con el MISMO criterio que usa el import de Excel (`hojaClave`): día + importe con signo + comercio
 * normalizado. `histCandExisting` es la función compartida que hace esa comparación.
 */
console.log("\nhist-import-dup (contra lo ya guardado)");

const exp = (o) => Object.assign({ id: "e1", date: "2026-07-28T12:00:00.000Z", amount: 30, merchant: "Mercadona" }, o);

t("un candidato con el mismo día, importe y comercio (normalizado) que un gasto ya guardado se marca", () => {
  const cands = [cand({ date: "2026-07-28", amount: 30, merchant: "MERCADONA", kind: "out", card: true })];
  const existentes = [exp()];
  const dup = ctx.histCandExisting(cands, existentes);
  assert.equal(dup[0], existentes[0]);
});

t("mayúsculas y acentos distintos en el comercio no impiden el match", () => {
  const existente = exp();
  const cands = [cand({ date: "2026-07-28", amount: 30, merchant: "mercadóna", kind: "out", card: true })];
  const dup = ctx.histCandExisting(cands, [existente]);
  assert.equal(dup[0], existente);
});

t("importe distinto no se marca como duplicado", () => {
  const cands = [cand({ date: "2026-07-28", amount: 31, merchant: "Mercadona", kind: "out", card: true })];
  const dup = ctx.histCandExisting(cands, [exp()]);
  assert.equal(dup[0], undefined);
});

t("día distinto no se marca como duplicado", () => {
  const cands = [cand({ date: "2026-07-27", amount: 30, merchant: "Mercadona", kind: "out", card: true })];
  const dup = ctx.histCandExisting(cands, [exp()]);
  assert.equal(dup[0], undefined);
});

t("un ingreso no se confunde con un gasto del mismo día/importe/comercio (signo distinto)", () => {
  // El candidato es un INGRESO (kind:"in"): dentro de la app un ingreso es importe NEGATIVO,
  // así que no debe casar contra un gasto (positivo) aunque coincidan día/importe/comercio.
  const cands = [cand({ date: "2026-07-28", amount: 30, merchant: "Mercadona", kind: "in" })];
  const dup = ctx.histCandExisting(cands, [exp({ amount: 30 })]);
  assert.equal(dup[0], undefined, "gasto (+30) no es lo mismo que un ingreso (-30) del mismo día/comercio");
});

t("un ingreso SÍ casa contra un ingreso ya guardado (mismo signo negativo)", () => {
  const cands = [cand({ date: "2026-07-28", amount: 30, merchant: "Nomina julio", kind: "in" })];
  const existentes = [exp({ amount: -30, merchant: "Nomina julio" })];
  const dup = ctx.histCandExisting(cands, existentes);
  assert.equal(dup[0], existentes[0]);
});

t("sin coincidencia en absoluto: no se marca nada", () => {
  const cands = [cand({ date: "2026-07-28", amount: 30, merchant: "Mercadona", kind: "out", card: true })];
  const dup = ctx.histCandExisting(cands, [exp({ merchant: "Carrefour" })]);
  assert.equal(dup[0], undefined);
});

t("H: dos candidatos contra UN guardado → solo uno se marca (1:1)", () => {
  const existentes = [exp({ id: "solo" })];
  const cands = [
    cand({ date: "2026-07-28", amount: 30, merchant: "Mercadona", kind: "out", card: true }),
    cand({ date: "2026-07-28", amount: 30, merchant: "Mercadona", kind: "out", card: true }),
  ];
  const dup = ctx.histCandExisting(cands, existentes);
  assert.equal(dup[0], existentes[0]);
  assert.equal(dup[1], undefined, "el segundo no debe reusar el mismo gasto");
});

/* (c) del 10/9 — «detecta movimiento y no lo detecta duplicado».
   El sync diario clavea con obName||merchant; histCandExisting miraba solo merchant.
   Tras renombrar un «Movimiento» de TR (sin ext_id), el histórico lo volvía a marcar nuevo. */
t("TR renombrado: el candidato del banco («Movimiento») casa por obName, no por merchant", () => {
  const existentes = [exp({
    id: "tr1",
    date: "2026-09-01T12:00:00.000Z",
    amount: 23,
    merchant: "Supermercado",
    obName: "Movimiento",
    source: "ob",
    ent: "trade_republic",
  })];
  const cands = [cand({
    date: "2026-09-01",
    amount: 23,
    merchant: "Movimiento",
    kind: "out",
    card: false,
    ent: "trade_republic",
  })];
  const dup = ctx.histCandExisting(cands, existentes);
  assert.equal(dup[0], existentes[0], "sin obName esto salía NEW y era el falso nuevo de TR");
});

t("sin obName (filas viejas) sigue casando por merchant como siempre", () => {
  const existentes = [exp({ merchant: "Mercadona" })];
  const cands = [cand({ date: "2026-07-28", amount: 30, merchant: "MERCADONA", kind: "out", card: true })];
  const dup = ctx.histCandExisting(cands, existentes);
  assert.equal(dup[0], existentes[0]);
});

t("clasificador: el renombrado de TR sale dup, no new", () => {
  const st = {
    accounts: [{ id: "a", ent: "trade_republic", name: "TR", role: "diario", spendFrom: true }],
    expenses: [exp({
      id: "tr1", date: "2026-09-01T12:00:00.000Z", amount: 23,
      merchant: "Supermercado", obName: "Movimiento", source: "ob", ent: "trade_republic",
    })],
    fixed: [], debts: [], oneoffs: [],
  };
  const cands = [cand({
    date: "2026-09-01", amount: 23, merchant: "Movimiento",
    kind: "out", card: false, ent: "trade_republic",
  })];
  const { rows } = ctx.histClassifyCandidates(cands, st);
  assert.equal(rows[0].status, "dup");
  assert.equal(rows[0].reason, "existing");
});

console.log("\nhist-import-motor (A/B/C/N/I/J)");

const baseState = () => ({
  accounts: [
    { id: "a1", ent: "sabadell", name: "Sabadell", role: "diario", spendFrom: true, monthlyInvest: 200, value: 1000 },
    { id: "a2", ent: "trade_republic", name: "TR", role: "fijos", value: 500 },
  ],
  expenses: [],
  investments: [{ id: "inv1", name: "Fondo", shares: 10, value: 1000, cost: 900, cur: "EUR" }],
  fixed: [],
  debts: [],
  oneoffs: [],
  flows: [{ id: "f1", kind: "transfer", to: "trade_republic", from: "sabadell", amount: 1500 }],
  deleted: [],
});

t("N: reconcileObDupes no recategoriza ni toca filas ob-hist", () => {
  const st = baseState();
  st.accounts[0].rewardInv = "inv1";
  st.expenses = [
    { id: "h1", date: "2026-09-01T12:00:00.000Z", amount: 5, merchant: "Movimiento", source: "ob-hist", ent: "sabadell", category: "otros" },
    { id: "h0", date: "2026-08-28T12:00:00.000Z", amount: -5, merchant: "Ingreso", source: "ob-hist", ent: "sabadell", category: "ingreso" },
  ];
  const before = st.expenses.map((e) => e.category);
  const delBefore = (st.deleted || []).length;
  const r = ctx.reconcileObDupes(st);
  assert.equal(r.borrar.length, 0);
  assert.equal(r.recat.length, 0, "ob-hist fuera del barrido cashback");
  assert.deepEqual(r.state.expenses.map((e) => e.category), before);
  assert.equal((r.state.deleted || []).length, delBefore, "nunca escribe tombstones");
});

t("C: traspaso propio → category traspaso (no ingreso)", () => {
  const st = baseState();
  const cands = [cand({ kind: "in", amount: 1620, merchant: "Ingreso", ent: "trade_republic", date: "2026-09-05", card: false })];
  const { rows } = ctx.histClassifyCandidates(cands, st);
  assert.equal(rows[0].status, "new");
  assert.equal(rows[0].category, "traspaso");
});

t("C: aporte ≈ monthlyInvest → inversion; investments intacto al build", () => {
  const st = baseState();
  const invBefore = JSON.parse(JSON.stringify(st.investments));
  const cands = [cand({ kind: "out", amount: 200, merchant: "APORTE", ent: "sabadell", date: "2026-09-05", card: true })];
  const { rows } = ctx.histClassifyCandidates(cands, st);
  assert.equal(rows[0].category, "inversion");
  const built = ctx.histBuildCommit(cands, rows, st);
  assert.equal(built.expAdds[0].category, "inversion");
  assert.deepEqual(st.investments, invBefore, "nunca applyInvestBuy");
  assert.deepEqual(built.investmentsSnapshot, invBefore);
});

// Desde el 12/10/2026 ya no hay casado propio del histórico: decide `cargosDeReciboPorMarcar`,
// que pide el nombre del recibo entero dentro del comercio y el mes en que el recibo toca.
t("I: el cargo de un recibo se reconoce por el mes del candidato, no por el mes actual", () => {
  const st = baseState();
  // Fijo que SOLO ocurre en mayo (day 5); candidato en mayo debe casar.
  st.fixed = [{ id: "luz", name: "Endesa Luz", amount: 45, day: 5, months: [5], account: "sabadell", ent: "sabadell" }];
  // Helper occursIn — si months vacío/undefined ocurre todos los meses; con [5] solo mayo.
  const cMay = cand({ date: "2026-05-05", amount: 45, merchant: "RECIBO ENDESA LUZ", ent: "sabadell", kind: "out", card: false });
  const cSep = cand({ date: "2026-09-05", amount: 45, merchant: "RECIBO ENDESA LUZ", ent: "sabadell", kind: "out", card: false });
  const rows = ctx.histClassifyCandidates([cMay, cSep], st).rows;
  assert.equal(rows[0].reciboId, "luz", "mayo es el cargo del recibo de mayo");
  assert.equal(rows[1].reciboId, undefined, "septiembre no: ese recibo solo toca en mayo");
  assert.equal(rows[1].status, "new");
});

t("J: signo sospechoso si >70% ingresos en un banco (≥3 movs)", () => {
  const cands = [
    cand({ ent: "caixabank", kind: "in", amount: 10, date: "2026-09-01" }),
    cand({ ent: "caixabank", kind: "in", amount: 20, date: "2026-09-02" }),
    cand({ ent: "caixabank", kind: "in", amount: 30, date: "2026-09-03" }),
    cand({ ent: "caixabank", kind: "out", amount: 5, date: "2026-09-04", card: true }),
  ];
  const flagged = ctx.histSignSuspectByBank(cands);
  assert.equal(flagged.caixabank, true);
  const { signSuspect } = ctx.histClassifyCandidates(cands, baseState());
  assert.equal(signSuspect.caixabank, true);
});

t("A: undo con terna colisionante no mete el preexistente en cloudDeleteById", () => {
  const st = baseState();
  const pre = { id: "pre-uuid-1111-1111-1111-111111111111", date: "2026-09-10T12:00:00.000Z", amount: 12, merchant: "Cafe", source: "manual", ent: "sabadell" };
  st.expenses = [pre];
  const cands = [cand({ date: "2026-09-10", amount: 12, merchant: "Cafe", kind: "out", card: true, ent: "sabadell" })];
  // Clasifica como dup existing → no entra en commit. Simulamos el caso malo: build de un "new"
  // que choca, y cloudIds SOLO tiene el insertado (el preexistente nunca ACK).
  const fakeClass = [{ status: "new", defDest: "gasto", category: "ocio", suggestRecibo: false }];
  const built = ctx.histBuildCommit(cands, fakeClass, st, { batchId: "hist-test-a" });
  assert.equal(built.expAdds.length, 1);
  const inserted = built.expAdds[0];
  st.expenses = st.expenses.concat(inserted);
  // Solo el id insertado (ACK); el preexistente NO está — cierre A.
  const last = { batchId: "hist-test-a", localIds: [inserted.id], cloudIds: [inserted.id] };
  const undo = ctx.histUndoBatch(st, last);
  assert.ok(undo.cloudDeleteById.indexOf(pre.id) < 0);
  assert.ok(undo.cloudDeleteById.indexOf(inserted.id) >= 0);
  assert.ok(undo.nextState.expenses.some((e) => e.id === pre.id), "preexistente vivo");
  assert.ok(!undo.nextState.expenses.some((e) => e.id === inserted.id));
});

t("B: undo no escribe state.deleted", () => {
  const st = baseState();
  st.deleted = ["keep-me"];
  const e = { id: "b1", date: "2026-09-10T12:00:00.000Z", amount: 9, merchant: "X", source: "ob-hist", ent: "sabadell", importBatchId: "hist-b" };
  st.expenses = [e];
  const undo = ctx.histUndoBatch(st, { batchId: "hist-b", localIds: ["b1"], cloudIds: ["b1"] });
  assert.deepEqual(undo.nextState.deleted, ["keep-me"]);
  assert.equal((undo.nextState.deleted || []).length, 1);
});

t("A/B: undo vacío / idempotente → no-op declarado", () => {
  const st = baseState();
  const empty = ctx.histUndoBatch(st, null);
  assert.equal(empty.ok, false);
  const once = ctx.histUndoBatch(st, { batchId: "hist-z", localIds: [], cloudIds: [] });
  assert.equal(once.ok, true);
  const again = ctx.histUndoBatch(once.nextState, { batchId: "hist-z", localIds: [], cloudIds: [] });
  assert.equal(again.ok, true);
  assert.deepEqual(again.nextState.expenses, once.nextState.expenses);
});

t("híbrido C: cargo no-tarjeta default gasto (nunca recibo) y build no toca fixed", () => {
  const st = baseState();
  st.fixed = [{ id: "f1", name: "Alquiler", amount: 700, day: 1, account: "sabadell" }];
  const before = st.fixed.length;
  const cands = [cand({ kind: "out", card: false, amount: 42, merchant: "NETFLIX", ent: "sabadell", date: "2026-09-05" })];
  const { rows } = ctx.histClassifyCandidates(cands, st);
  assert.equal(rows[0].status, "new");
  assert.equal(rows[0].defDest, "gasto");
  assert.equal(rows[0].suggestRecibo, true);
  const built = ctx.histBuildCommit(cands, rows, st);
  assert.equal(built.fixAdds.length, 0);
  assert.equal(st.fixed.length, before);
  assert.equal(built.expAdds[0].category !== undefined, true);
});

t("A: ACK batch — terna colisionante no entra en kept ni en cloudIds", () => {
  const pre = "pre-uuid-1111-1111-1111-111111111111";
  const neu = "new-uuid-2222-2222-2222-222222222222";
  const adds = [
    { id: pre, merchant: "Cafe" },
    { id: neu, merchant: "Pan" },
  ];
  // Servidor solo ACK del nuevo (el preexistente chocó → no RETURNING)
  const ack = ctx.histApplyBatchAck(adds, [neu], { offline: false });
  assert.equal(ack.kept.length, 1);
  assert.equal(ack.kept[0].id, neu);
  assert.equal(ack.skipped.length, 1);
  assert.equal(ack.skipped[0].id, pre);
  assert.ok(ack.cloudIds.indexOf(pre) < 0);
  assert.ok(ack.cloudIds.indexOf(neu) >= 0);
});

/* Si PostgREST devolviera alguna vez el id de una fila preexistente (no solo INSERT),
   ese id NO puede acabar en cloudDeleteById: deshacer borraría un gasto ajeno (agujero A). */
t("A: ACK — id ajeno del servidor no va a cloudIds ni a undo", () => {
  const ours = "our-uuid-3333-3333-3333-333333333333";
  const alien = "alien-uuid-4444-4444-4444-444444444444";
  const adds = [{ id: ours, merchant: "Cafe" }];
  const ack = ctx.histApplyBatchAck(adds, [ours, alien], { offline: false });
  assert.equal(ack.kept.length, 1);
  assert.equal(ack.kept[0].id, ours);
  assert.ok(ack.cloudIds.indexOf(alien) < 0, "cloudIds no debe llevar el id ajeno");
  assert.ok(ack.cloudIds.indexOf(ours) >= 0);
  const st = baseState();
  st.expenses = [{ id: ours, importBatchId: "hist-alien", amount: 1, merchant: "Cafe", date: "2026-09-01T12:00:00.000Z", source: "ob-hist" },
    { id: alien, amount: 9, merchant: "Viejo", date: "2026-01-01T12:00:00.000Z", source: "manual" }];
  const undo = ctx.histUndoBatch(st, {
    batchId: "hist-alien",
    localIds: ack.kept.map(function(e){ return e.id; }),
    cloudIds: ack.cloudIds,
  });
  assert.ok(undo.cloudDeleteById.indexOf(alien) < 0, "undo no debe borrar el id ajeno");
  assert.ok(undo.nextState.expenses.some(function(e){ return e.id === alien; }), "gasto ajeno sigue en local");
});

t("A: servidor sin ids → kept vacío (se quita local)", () => {
  const adds = [{ id: "a1" }, { id: "a2" }];
  const ack = ctx.histApplyBatchAck(adds, [], { offline: false });
  assert.equal(ack.kept.length, 0);
  assert.equal(ack.skipped.length, 2);
});

t("A: offline → se conservan locales sin cloudIds", () => {
  const adds = [{ id: "a1" }];
  const ack = ctx.histApplyBatchAck(adds, [], { offline: true });
  assert.equal(ack.kept.length, 1);
  assert.equal(ack.cloudIds.length, 0);
  assert.equal(ack.offline, true);
});

t("B+lote: undo dos veces idempotente y cero deleted", () => {
  const st = baseState();
  st.deleted = ["keep"];
  const e1 = { id: "u1", importBatchId: "hist-x", amount: 1, merchant: "A", date: "2026-09-01T12:00:00.000Z", source: "ob-hist" };
  const e2 = { id: "u2", importBatchId: "hist-x", amount: 2, merchant: "B", date: "2026-09-02T12:00:00.000Z", source: "ob-hist" };
  const other = { id: "old", amount: 3, merchant: "C", date: "2026-08-01T12:00:00.000Z", source: "manual" };
  st.expenses = [e1, e2, other];
  const last = { batchId: "hist-x", localIds: ["u1", "u2"], cloudIds: ["u1", "u2"] };
  const once = ctx.histUndoBatch(st, last);
  assert.equal(once.ok, true);
  assert.equal(once.nextState.expenses.length, 1);
  assert.equal(once.nextState.expenses[0].id, "old");
  assert.deepEqual(once.nextState.deleted, ["keep"]);
  assert.deepEqual(once.cloudDeleteById, ["u1", "u2"]);
  const twice = ctx.histUndoBatch(once.nextState, last);
  assert.equal(twice.ok, true);
  assert.equal(twice.nextState.expenses.length, 1);
  assert.deepEqual(twice.nextState.deleted, ["keep"]);
});

t("L(a): tras pull, lote sin filas locales y sin cloudPending → botón NO", () => {
  const st = baseState();
  st.lastHistImport = { batchId: "hist-l", localIds: ["x"], cloudIds: ["x"] };
  st.expenses = [{ id: "x", importBatchId: "hist-l", amount: 1, merchant: "A", date: "2026-09-01T12:00:00.000Z", source: "ob-hist" }];
  assert.equal(ctx.histCanUndo(st), true);
  // Tras un pull las filas vuelven SIN importBatchId — lastHistImport sigue, el botón no.
  st.expenses = [{ id: "x", amount: 1, merchant: "A", date: "2026-09-01T12:00:00.000Z", source: "supabase" }];
  assert.equal(ctx.histCanUndo(st), false);
  st.expenses = [];
  assert.equal(ctx.histCanUndo(st), false);
  st.lastHistImport = null;
  assert.equal(ctx.histCanUndo(st), false);
});

t("L(b): borrado nube fallido (cloudPending) → botón SÍ y reintento mismos cloudIds", () => {
  const st = baseState();
  // Local ya quitado; catch restauró el lote marcado.
  st.expenses = [{ id: "other", amount: 3, merchant: "C", date: "2026-08-01T12:00:00.000Z", source: "manual" }];
  st.lastHistImport = { batchId: "hist-l", localIds: ["u1", "u2"], cloudIds: ["u1", "u2"], cloudPending: true };
  assert.equal(ctx.histCanUndo(st), true);
  const retry = ctx.histUndoBatch(st, st.lastHistImport);
  assert.equal(retry.ok, true);
  assert.deepEqual(retry.cloudDeleteById, ["u1", "u2"]);
  assert.equal(retry.nextState.expenses.length, 1);
  assert.equal(retry.nextState.expenses[0].id, "other");
  // Sin marca y sin filas del lote → no (el caso que Claude simuló).
  st.lastHistImport = { batchId: "hist-l", localIds: ["u1", "u2"], cloudIds: ["u1", "u2"] };
  assert.equal(ctx.histCanUndo(st), false);
});

/* Una importación que solo crea recibos no se podía deshacer (24/12/2026): el lote solo se apuntaba con gastos. */
t("solo recibos: se deshace, el que ya estaba queda y el borrado consta para el otro móvil", () => {
  const st = baseState();
  st.fixed = [{ id: "previo", name: "Previo", amount: 9, account: "sabadell", freq: "mes" }, { id: "luz", name: "Luz", amount: 12, account: "sabadell", freq: "mes", day: 12 }];
  st.lastHistImport = { batchId: "hist-r", localIds: [], cloudIds: [], fixedIds: ["luz"] };
  assert.equal(ctx.histCanUndo(st), true);
  const r = ctx.histUndoBatch(st, st.lastHistImport);
  assert.equal(r.nextState.fixed.map((f) => f.id).join(), "previo");
  assert.ok(r.nextState.reciboBorrado.luz, "sin constancia, el otro móvil lo devolvería");
  assert.ok(!r.nextState.reciboBorrado.previo);
  assert.equal(ctx.histCanUndo(Object.assign({}, r.nextState, { lastHistImport: st.lastHistImport })), false);
  const otraVez = ctx.histUndoBatch(r.nextState, st.lastHistImport);
  assert.equal(otraVez.nextState.fixed.length, 1);
  assert.equal(otraVez.nextState.reciboBorradoAt.luz, r.nextState.reciboBorradoAt.luz, "deshacer dos veces no lo borra dos veces");
});

t("solo recibos: el cargo que ya llevaba la marca del recibo la pierde, aquí y en la nube", () => {
  const st = baseState();
  st.fixed = [{ id: "luz", name: "Luz", amount: 12, account: "sabadell", freq: "mes", day: 12 }];
  st.expenses = [{ id: "c1", date: new Date().toISOString(), amount: 12, merchant: "Luz", source: "ob", ent: "sabadell", reciboId: "luz" }];
  const r = ctx.histUndoBatch(st, { batchId: "hist-r", localIds: [], cloudIds: [], fixedIds: ["luz"] });
  assert.equal(r.nextState.expenses.length, 1, "el cargo no es de la importación");
  assert.equal(r.nextState.expenses[0].reciboId, undefined);
  assert.equal(r.subir.map((e) => e.id).join(), "c1");
});

/* Los dos de arriba llaman a `histUndoBatch` a mano: si la pantalla dejaba de apuntar los recibos del lote, o de subir
   las marcas quitadas, seguían en verde (26/12/2026). Este pulsa Importar y Deshacer de verdad. */
{
  const ui = fs.readFileSync(new URL("../src/lazy/import-banco.js", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  const trozo = (a, b) => { const i = ui.indexOf(a), j = ui.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return ui.slice(i, j); };
  const boton = trozo("  const runImport=function(){", "  const doUndoLast=function(){"), deshacer = trozo("  const doUndoLast=function(){", "  const doImport=function(){");
  const luz = { date: "2026-12-12", amount: 12, merchant: "Luz", ent: "sabadell", kind: "out" }, subidas = [], avisos = [];
  let st = Object.assign(baseState(), { expenses: [], fixed: [{ id: "previo", name: "Previo", amount: 9, account: "sabadell", freq: "mes" }] }), cerrada;
  const lista = new Promise((r) => { cerrada = r; });
  const pantalla = () => Object.assign(Object.create(ctx), { state: st, cands: [luz], classRows: [{}], sel: { 0: true }, dest: { 0: "recibo" }, selCount: 1, visible: [{ x: luz, i: 0 }],
    uid: () => "luz", recDay: () => 12, defDest: () => "recibo", setImporting() {}, onClose: () => cerrada(), showToast: (x) => avisos.push(x), t: (x) => x, tf: (x) => x,
    set: (f) => { st = f(st); }, cloud: { addExpensesBatch: async () => ({ cloudIds: [] }) }, askConfirm: () => ({ then: (f) => f(true) }),
    subirMarcasRecibo: (filas) => subidas.push(filas.map((e) => e.id + (e.reciboId || "")).join()), unaSubida: (sube) => (filas) => sube(filas) });
  vm.runInNewContext(boton + "\nrunImport();", pantalla()); await lista;
  t("la pantalla: importar solo un recibo se puede deshacer, y su cargo se sube sin la marca", () => {
    assert.equal(st.fixed.map((f) => f.id).join(), "previo,luz");
    assert.equal(ctx.histCanUndo(st), true, "sin apuntar el recibo del lote no hay Deshacer");
    st = Object.assign({}, st, { expenses: [{ id: "c1", date: new Date().toISOString(), amount: 12, merchant: "Luz", source: "ob", ent: "sabadell", reciboId: "luz" }] });
    vm.runInNewContext(deshacer + "\ndoUndoLast();", pantalla());
    assert.equal(st.fixed.map((f) => f.id).join(), "previo");
    assert.equal(st.lastHistImport, null);
    assert.equal(st.expenses[0].reciboId, undefined);
    assert.equal(subidas.join("|"), "c1", "sin subirla, la nube devuelve la marca de un recibo que ya no existe");
    assert.equal(avisos.at(-1), "bp_hist_undo_done");
  });
}

t("M: confirmación de fijos avisa que resta todos los meses hacia atrás", () => {
  // LANG es const en el monolito → no sale al sandbox. Leemos la fuente (tres idiomas).
  assert.ok(/bp_hist_confirm_fijos_sub:"Se restarán todos los meses, también hacia atrás\./.test(i18nSrc));
  assert.ok(/bp_hist_confirm_fijos_sub:"They will be deducted every month, including past months\./.test(i18nSrc));
  assert.ok(/bp_hist_confirm_fijos_sub:"Es restaran tots els mesos, també cap enrere\./.test(i18nSrc));
});

/* Sonda (c) 10/9 — contadores sobre flatten+classRows reales; no cambia clasificación. */
function probeFrom(res, state, allow){
  const flat = ctx.histFlattenHistoryLinks(res, state.expenses, allow, {});
  const classified = ctx.histClassifyCandidates(flat.out, state);
  return ctx.histDupProbe({
    out: flat.out,
    classRows: classified.rows || [],
    expenses: state.expenses || [],
    stats: flat.stats,
    res: res,
    dateFrom: res.dateFrom || null,
  });
}

t("sonda: banco→llegan→nuevos→coincideDayAmt (día+€, no identidad)", () => {
  const res = {
    dateFrom: "2026-06-01",
    links: [{
      aspsp: "Banco de Sabadell",
      accounts: [{
        uid: "a1",
        count: 3,
        transactions: [
          { date: "2026-09-01", amount: 10, merchant: "Cafe", ext_id: "x1" },
          { date: "2026-09-02", amount: 20, merchant: "Movimiento", ext_id: null },
          { date: "2026-09-03", amount: 30, merchant: "Nuevo", ext_id: null },
        ],
      }],
    }],
  };
  const state = {
    expenses: [
      { id: "e1", date: "2026-09-01T12:00:00.000Z", amount: 10, merchant: "Cafe", extId: "x1", ent:"sabadell", source:"ob-hist" },
      // mismo día+importe que «Movimiento», pero comercio distinto → clasificador NEW; sonda coincideDayAmt++
      { id: "e2", date: "2026-09-02T12:00:00.000Z", amount: 20, merchant: "Super", obName: "Otro" },
    ],
    accounts: [], fixed: [], debts: [], oneoffs: [],
  };
  const p = probeFrom(res, state, { sabadell: 1 });
  assert.equal(p.bankReported, 3);
  assert.equal(p.bankPayload, 3);
  assert.equal(p.skippedExt, 1, "ext_id x1 ya en state");
  assert.equal(p.llegan, 2, "tras filtro ext_id");
  assert.equal(p.nuevos, 2);
  assert.equal(p.dups, 0);
  assert.equal(p.coincideDayAmt, 1, "día+importe del 02 casa con e2 (coincidencia, no identidad)");
  assert.equal(p.acctAtCap, 0);
  assert.equal(p.pullCappedLikely, false);
  assert.equal(p.truncExplicit, false);
  assert.equal(p.uiMinAfterFrom, true, "minDate>dateFrom: heurística UI, no truncado real");
});

t("sonda: cuenta en tope 2000 marca acctAtCap (sospecha Edge)", () => {
  const txs = [];
  for (let i = 0; i < 5; i++) txs.push({ date: "2026-08-01", amount: 1 + i * 0.01, merchant: "T" + i });
  const res = {
    dateFrom: "2026-06-01",
    links: [{ aspsp: "Revolut", accounts: [{ uid: "r1", count: 2000, transactions: txs }] }],
  };
  const p = probeFrom(res, { expenses: [], accounts: [] }, { revolut: 1 });
  assert.equal(p.bankReported, 2000);
  assert.equal(p.bankPayload, 5, "payload corto vs count → servidor/tope");
  assert.equal(p.acctAtCap, 1);
  assert.equal(p.llegan, 5);
});

t("★ dos cuentas de Caixa conservan los movimientos de las dos", () => {
  const res = { links:[{ aspsp:"CaixaBank", accounts:[
    { uid:"caixa-corriente", ok:true, count:1, transactions:[{date:"2026-08-06",amount:12.34,merchant:"Compra Caixa",card:true,ext_id:"cx-1"}] },
    { uid:"caixa-ahorro", ok:true, count:1, transactions:[{date:"2026-08-07",amount:8.2,merchant:"Otra Caixa",card:true,ext_id:"cx-2"}] },
  ] }] };
  const flat=ctx.histFlattenHistoryLinks(res,[],{caixabank:1},{});
  assert.equal(flat.out.length,2);
});

t("★ el mismo ext_id en Caixa y Sabadell son dos movimientos", () => {
  const res={links:[
    {aspsp:"CaixaBank",accounts:[{uid:"cx",transactions:[{date:"2026-08-10",amount:9,merchant:"CAIXA",ext_id:"same"}]}]},
    {aspsp:"Banco de Sabadell",accounts:[{uid:"sb",transactions:[{date:"2026-08-10",amount:9,merchant:"SABADELL",ext_id:"same"}]}]},
  ]};
  const flat=ctx.histFlattenHistoryLinks(res,[],{caixabank:1,sabadell:1},{});
  assert.equal(flat.out.length,2);
  assert.equal(JSON.stringify(flat.out.map(x=>x.ent).sort()),JSON.stringify(["caixabank","sabadell"]));
});

t("★ efectivo, transferencia y compras de Caixa llegan todos al preview", () => {
  const res={links:[{aspsp:"CaixaBank",accounts:[{uid:"caixa-real",ok:true,count:4,transactions:[
    {date:"2026-08-06",amount:100,merchant:"RETIRADA CAJERO",ext_id:"atm"},
    {date:"2026-08-06",amount:-100,merchant:"TRANSFERENCIA INMEDIATA",ext_id:"transfer"},
    {date:"2026-08-12",amount:18.2,merchant:"COMPRA UNO",card:true,ext_id:"buy-1"},
    {date:"2026-08-20",amount:7.8,merchant:"COMPRA DOS",card:true,ext_id:"buy-2"},
  ]}]}]};
  const flat=ctx.histFlattenHistoryLinks(res,[],{caixabank:1},{});
  assert.equal(flat.out.length,4,"clasificar el tipo no puede ocultar filas del extracto");
  assert.equal(JSON.stringify(flat.out.map(x=>x.kind).sort()),JSON.stringify(["in","out","out","out"]));
});

t("★ cero completo y lectura incompleta no se presentan como el mismo resultado", () => {
  const expected=[{aspsp_name:"CaixaBank",status:"active"}];
  const zero=ctx.bankReadWarnings([{aspsp:"CaixaBank",ok:true,accounts:[{ok:true,count:0,transactions:[]}]}],expected,true);
  const partial=ctx.bankReadWarnings([{aspsp:"CaixaBank",ok:true,accounts:[{ok:false,transactionError:"timeout",transactions:[]}]}],expected,true);
  assert.equal(zero[0].key,"bank_read_empty");
  assert.equal(partial[0].key,"bank_read_timeout");
});

t("★ aceptar una coincidencia ambigua conserva possibleDup", () => {
  const cands=[{id:"bank",date:"2026-08-10",amount:12,merchant:"Movimiento",kind:"out",ent:"caixabank"}];
  const state={expenses:[{id:"manual",date:"2026-08-11T12:00:00.000Z",amount:12,merchant:"Otro",ent:"caixabank",source:"manual"}],accounts:[],fixed:[],debts:[],oneoffs:[]};
  const classified=ctx.histClassifyCandidates(cands,state);
  assert.equal(classified.rows[0].status,"maybe");
  const saved=ctx.histKeepAmbiguity({source:"ob-hist"},classified.rows[0]);
  assert.equal(saved.possibleDup,true);
  assert.equal(saved.possibleDupOf,"manual");
});

/* BLOQUEADOR Codex 10/9: card:true + fijo → UI NEW; sonda vieja (sin card) mentía DUP. */
t("sonda=UI: tarjeta que casa con fijo sigue NEW (no reclasificar sin card)", () => {
  const res = {
    dateFrom: "2026-09-01",
    links: [{
      aspsp: "Revolut",
      accounts: [{
        uid: "r1", count: 1,
        transactions: [{ date: "2026-09-02", amount: 30, merchant: "Seguro coche", card: true }],
      }],
    }],
  };
  const state = {
    expenses: [], accounts: [], debts: [], oneoffs: [],
    fixed: [{ id: "f", name: "Seguro coche", amount: 30, account: "revolut", freq: "mes" }],
  };
  const flat = ctx.histFlattenHistoryLinks(res, state.expenses, { revolut: 1 }, {});
  assert.equal(flat.out.length, 1);
  assert.equal(flat.out[0].card, true);
  const classified = ctx.histClassifyCandidates(flat.out, state);
  assert.equal(classified.rows[0].status, "new", "card:true no casa con modeled");
  const p = ctx.histDupProbe({
    out: flat.out, classRows: classified.rows, expenses: [], stats: flat.stats, res, dateFrom: "2026-09-01",
  });
  assert.equal(p.nuevos, 1);
  assert.equal(p.dups, 0, "sonda debe cuadrar con UI, no inventar dup");
  assert.equal(p.uiMinAfterFrom, true);
  assert.equal(p.truncExplicit, false, "sin flag de servidor no es truncado");
});

console.log("\nhist-import-dup: OK");
