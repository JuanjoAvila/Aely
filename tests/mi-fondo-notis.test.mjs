#!/usr/bin/env node
/**
 * LA COMPRA DEL FONDO DE MYINVESTOR POR SU NOTIFICACIÓN (#754 punto 4, encargo del dueño 04/12/2026).
 *
 * Aviso real de MyInvestor (03:45 del 04/12):
 *   título «Cargo de FIDELITY MSCI WORLD INDEX P AC en tu cuenta»
 *   texto  «Se ha realizado un cargo de -499,99 € en tu cuenta»
 * Es la aportación mensual (500 €/mes a MSCI World en MyInvestor). Debe:
 *   1+2. entrar el traspaso en la cuenta de MyInvestor y salir hacia el fondo: neto 0 en el efectivo;
 *   3. sumar 499,99 a la posición MSCI World de MyInvestor, una sola vez;
 *   y no contar otra vez si luego llega el mismo cargo por el banco (emparejado de #684b).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { transformSync } from "esbuild";
import { withOwnerStorage } from "./helpers/owner-storage-fixture.mjs";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const src = fs.readFileSync(path.join(root, "supabase/functions/_shared/ingest_logic.ts"), "utf8");
const srv = await import("data:text/javascript;base64," +
  Buffer.from(transformSync(src, { loader: "ts", format: "esm" }).code).toString("base64"));

const TITULO = "Cargo de FIDELITY MSCI WORLD INDEX P AC en tu cuenta";
const TEXTO = "Se ha realizado un cargo de -499,99 € en tu cuenta";

test("servidor: el cargo del fondo de MyInvestor es inversión con el nombre del fondo", () => {
  assert.equal(typeof srv.fondoMI, "function", "falta fondoMI en ingest_logic.ts");
  assert.equal(srv.clasificarConMotivo(TEXTO, TITULO, "myinvestor").tipo, "inversion");
  assert.equal(srv.fondoMI(TEXTO, TITULO), "FIDELITY MSCI WORLD INDEX P AC");
  assert.equal(srv.extraerImporte(TEXTO), 499.99);
});

test("servidor: lo demás de MyInvestor sigue fuera", () => {
  const FUERA = [
    ["Se ha realizado un cargo de -54,20 € en tu cuenta", "Cargo de RECIBO ENDESA ENERGIA en tu cuenta"],
    ["Has recibido una transferencia de 500,00 €", "Transferencia recibida"],
    ["Tu orden de suscripción de 499,99 € se ejecutará mañana", "FIDELITY MSCI WORLD INDEX P AC"],
    ["No se ha podido realizar el cargo de -499,99 € en tu cuenta", TITULO],
  ];
  for (const [tx, ti] of FUERA) assert.notEqual(srv.clasificarConMotivo(tx, ti, "myinvestor").tipo, "inversion", ti + " / " + tx);
  // y TR no cambia: el mismo texto por la puerta de TR no es una compra de fondo
  assert.notEqual(srv.clasificarConMotivo(TEXTO, TITULO, "tr").tipo, "inversion");
});

const c = withOwnerStorage(loadPureLogicFromFile());
const NOW = Date.parse("2026-12-04T12:00:00Z");
c.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return NOW; } };
const state = (expenses = [], extra = {}) => Object.assign({
  accounts: [
    { id: "tr", ent: "trade_republic", role: "diario", spendFrom: true, value: 1000 },
    { id: "mi", ent: "myinvestor", role: "inversion", value: 40.8 },
  ],
  settings: { expenseBanks: ["trade_republic"] }, expenses, gemelos: [], fixed: [], debts: [], oneoffs: [], flows: [], deleted: [], budget: 1000,
  investments: [
    { id: "msci", ent: "myinvestor", name: "MSCI World", value: 3569.02, cost: 3000, shares: 100, cur: "EUR" },
    { id: "ftse", ent: "trade_republic", name: "FTSE All-World", value: 800, cost: 700, shares: 6, cur: "EUR" },
  ],
}, extra);
const aviso = (extra = {}) => Object.assign({ id: "00000000-0000-4000-8000-000000000754", date: "2026-12-04T02:45:00Z", amount: 499.99,
  merchant: "FIDELITY MSCI WORLD INDEX P AC", obName: "Compra de fondo", category: "inversion", source: "myinvestor", noCard: true }, extra);
const inv = (s, id) => s.investments.find((i) => i.id === id);

test("app: el aviso es de MyInvestor y no mueve el efectivo (entra el traspaso y sale al fondo)", () => {
  const s = state([aviso()]);
  assert.equal(c.expenseBankOf(aviso()), "myinvestor");
  assert.equal(c.expenseSaleDelSaldo(aviso(), s), false, "neto 0 en el efectivo de MyInvestor");
  assert.equal(c.expenseCountsBudget(aviso(), s), false, "una aportación al fondo no es gasto del mes");
});

test("app: la compra se suma UNA vez a la posición MSCI World de MyInvestor", () => {
  const s0 = state([aviso()]);
  const s1 = c.aplicarRecompensasTR(s0, NOW);
  assert.equal(inv(s1, "msci").value, 4069.01);
  assert.equal(inv(s1, "msci").cost, 3499.99);
  assert.ok(inv(s1, "msci").shares > 100);
  assert.deepEqual(inv(s1, "ftse"), inv(s0, "ftse"), "la de TR no se toca");
  assert.equal(s1.accounts.find((a) => a.id === "mi").value, 40.8, "el efectivo de MyInvestor no cambia");
  assert.equal(c.aplicarRecompensasTR(s1, NOW), s1, "reabrir o un segundo pase no la suma otra vez");
});

test("app: si el puente de MyInvestor leyó la posición después del aviso, ya va dentro", () => {
  const s0 = state([aviso()]);
  s0.investments[0] = Object.assign({}, s0.investments[0], { brokerAt: NOW });
  const s1 = c.aplicarRecompensasTR(s0, NOW);
  assert.equal(inv(s1, "msci").value, 3569.02);
});

test("app: sin posición que case, no se suma a ninguna", () => {
  const s0 = state([aviso({ merchant: "VANGUARD EMERGING MARKETS STOCK INDEX" })]);
  const s1 = c.aplicarRecompensasTR(s0, NOW);
  assert.equal(inv(s1, "msci").value, 3569.02);
  assert.equal(inv(s1, "ftse").value, 800);
});

test("app: un posible repetido no suma hasta que se resuelva", () => {
  const s1 = c.aplicarRecompensasTR(state([aviso({ possibleDup: true })]), NOW);
  assert.equal(inv(s1, "msci").value, 3569.02);
});

const tx = (merchant, day = "2026-12-04", amount = 499.99) => ({ date: day, amount, merchant, ent: "myinvestor", status: "BOOK" });
function sync(s, txs) {
  const add = c.importObExpenses(s, txs, [{ aspsp: "MyInvestor", syncFrom: "2026-01-01" }]) || [];
  const gemelos = c.pushGemelos(s.gemelos, c.gemelosDeImportacion(add, s.expenses));
  return c.reconcileGemelosAutomaticos(Object.assign({}, s, { expenses: add.concat(s.expenses), gemelos }));
}
const visibles = (s) => s.expenses.filter((e) => !e.autoGemelo && !e.possibleDup);

for (const nombre of ["FIDELITY MSCI WORLD INDEX P AC", "Movimiento"]) {
  test("app: el aviso y el mismo cargo luego por el banco («" + nombre + "») cuentan una vez", () => {
    const s = sync(state([aviso()]), [tx(nombre)]);
    assert.equal(s.expenses.length, 2);
    assert.equal(visibles(s).length, 1, JSON.stringify(s.expenses.map((e) => [e.source, e.merchant, e.autoGemelo, e.possibleDup])));
    assert.equal(visibles(s)[0].category, "inversion");
    const s1 = c.aplicarRecompensasTR(s, NOW);
    assert.equal(inv(s1, "msci").value, 4069.01, "la posición sube una vez, no dos");
  });
}

/* BORRAR EL AVISO DEVUELVE LO SUMADO (#754 punto 4, dinero). Borrar la fila de la compra (lápida, en este
   u otro móvil) quita los 499,99 de la posición; si el aviso vuelve a llegar, la lápida lo corta y no se
   suma otra vez. El libro va en `trRecompensas` (viaja con las inversiones, como el de TR). */
const borraMI = (s, e) => Object.assign({}, s, { expenses: s.expenses.filter((x) => x.id !== e.id) }, c.lapidaPon(s, c.expenseDeletionKey(e)));
test("app: borrar el aviso devuelve lo sumado a la posición y no se vuelve a sumar si llega otra vez", () => {
  const s0 = state([aviso()]);
  const s1 = c.aplicarRecompensasTR(s0, NOW);
  assert.equal(inv(s1, "msci").value, 4069.01);
  assert.ok(s1.trRecompensas && s1.trRecompensas[aviso().id], "el libro viaja con las inversiones (trRecompensas)");
  const s2 = c.aplicarRecompensasTR(borraMI(s1, s1.expenses[0]), NOW);
  assert.equal(JSON.stringify(inv(s2, "msci")), JSON.stringify(inv(s0, "msci")), "la posición vuelve a como estaba");
  assert.equal(s2.trRewardsTotal || 0, 0, "no toca el acumulado de recompensas de TR");
  assert.equal(c.aplicarRecompensasTR(s2, NOW), s2);
  // El aviso repetido (mismo id o uno nuevo con el mismo contenido) cae en la lápida.
  for (const otra of [aviso(), aviso({ id: "00000000-0000-4000-8000-000000000755" })]) {
    const s3 = c.aplicarRecompensasTR(Object.assign({}, s2, { expenses: [otra].concat(s2.expenses) }), NOW);
    assert.equal(inv(s3, "msci").value, 3569.02, "no se vuelve a sumar: " + otra.id);
  }
});

test("app: sacar la compra de Inversión devuelve lo sumado (el cambio de categoría usa revertirRecompensa)", () => {
  const s1 = c.aplicarRecompensasTR(state([aviso()]), NOW);
  const fuera = c.revertirRecompensa(s1, aviso().id);
  assert.equal(inv(fuera, "msci").value, 3569.02);
  assert.equal(fuera.trRewardsTotal || 0, 0);
});
