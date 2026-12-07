#!/usr/bin/env node
/**
 * COMPRAS PROGRAMADAS DE TRADE REPUBLIC POR NOTIFICACIÓN (#684 parte 2, regla del dueño 03/12/2026:
 * «las compras programadas se detectan solas por notificaciones»).
 *
 * Hasta hoy el aviso «Plan de inversión ejecutado» se tiraba como ruido y la compra solo aparecía
 * días después, con la fila del banco. Ahora:
 *   · el servidor (`ingest_logic.ts`) lo clasifica como INVERSIÓN con nombre fijo «Plan de inversión»;
 *     lo que aún no se ha ejecutado, falla o se cancela sigue fuera;
 *   · la app empareja ese aviso con el cargo del banco (mismo banco y céntimo, ventana de gemelos), sea
 *     «Movimiento» o traiga el texto del plan: la compra cuenta UNA vez y nunca como gasto del mes.
 * Textos realistas inventados, sin datos personales.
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

const EJECUTADOS = [
  ["Tu plan de inversión en Core MSCI World se ha ejecutado por 50,00 €.", "Plan de inversión ejecutado"],
  ["Tu plan de inversión ha ejecutado 50,00 € en Vanguard FTSE All-World", "Trade Republic"],
  ["Your savings plan for Core MSCI World was executed: €50.00", "Savings plan executed"],
  ["Dein Sparplan für Core MSCI World wurde ausgeführt: 50,00 €", "Sparplan ausgeführt"],
];
const FUERA = [
  ["Tu plan de inversión de 50,00 € se ejecutará mañana", "Plan de inversión"],
  ["Tu plan de inversión de 50,00 € no se ha podido ejecutar: saldo insuficiente", "Plan de inversión"],
  ["Has cancelado tu plan de inversión de 50,00 € en Core MSCI World", "Plan de inversión"],
  ["Your savings plan of €50.00 will be executed tomorrow", "Savings plan"],
  ["Crea un plan de inversión desde 1 €", "Trade Republic"],
];

test("servidor: el plan ejecutado es inversión con nombre fijo", () => {
  assert.equal(typeof srv.nombreInversionTR, "function", "falta nombreInversionTR en ingest_logic.ts");
  for (const [tx, ti] of EJECUTADOS) {
    assert.equal(srv.clasificar(tx, ti), "inversion", tx);
    assert.equal(srv.nombreInversionTR(tx, ti), "Plan de inversión", tx);
    assert.equal(srv.extraerImporte(tx), 50, tx);
  }
});

test("servidor: lo que no se ha ejecutado sigue fuera", () => {
  for (const [tx, ti] of FUERA) assert.notEqual(srv.clasificar(tx, ti), "inversion", tx);
  // y el Round up / Saveback no cambian de nombre
  assert.equal(srv.nombreInversionTR("¡Has ahorrado e invertido 12,96 € en Round up!", "Round up Invertido"), "Round up");
  assert.equal(srv.nombreInversionTR("Tu Saveback de 3,20 € se ha invertido", "Saveback invertido"), "Saveback");
  // una compra con tarjeta en un comercio con «plan» en el nombre sigue siendo gasto
  assert.equal(srv.clasificar("Has gastado 9,90 € en PLAN DE INVERSION SL", "Trade Republic"), "gasto");
});

const c = withOwnerStorage(loadPureLogicFromFile());
const NOW = Date.parse("2026-12-03T12:00:00Z");
c.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return NOW; } };
const state = (expenses = []) => ({ accounts: [{ id: "tr", ent: "trade_republic", role: "diario", spendFrom: true, value: 1000 }], settings: { expenseBanks: ["trade_republic"] }, expenses, gemelos: [], fixed: [], debts: [], oneoffs: [], flows: [], deleted: [], budget: 1000, investments: [] });
const avisoPlan = (extra = {}) => Object.assign({ id: "00000000-0000-4000-8000-000000000001", date: "2026-12-02T15:54:00Z", amount: 50, merchant: "Plan de inversión", obName: "Plan de inversión", category: "inversion", source: "macrodroid", ent: "trade_republic", noCard: true }, extra);
const tx = (merchant, day = "2026-12-03", amount = 50) => ({ date: day, amount, merchant, ent: "trade_republic", status: "BOOK" });
function sync(s, txs) {
  const add = c.importObExpenses(s, txs, [{ aspsp: "Trade Republic", syncFrom: "2026-01-01" }]) || [];
  const gemelos = c.pushGemelos(s.gemelos, c.gemelosDeImportacion(add, s.expenses));
  return c.reconcileGemelosAutomaticos(Object.assign({}, s, { expenses: add.concat(s.expenses), gemelos }));
}
const visibles = (s) => s.expenses.filter((e) => !e.autoGemelo && !e.possibleDup);
const gastoMes = (s) => s.expenses.filter((e) => c.expenseCountsBudget(e, s)).reduce((n, e) => n + Math.round(e.amount * 100), 0);

for (const nombre of ["Movimiento", "Savings plan execution IE00B4L5Y983", "Plan de inversión"]) {
  test("app: el aviso del plan y el cargo del banco («" + nombre + "») cuentan una vez", () => {
    const s = sync(state([avisoPlan()]), [tx(nombre)]);
    assert.equal(s.expenses.length, 2);
    assert.equal(visibles(s).length, 1, JSON.stringify(s.expenses.map((e) => [e.source, e.merchant, e.autoGemelo, e.possibleDup])));
    assert.equal(visibles(s)[0].category, "inversion");
    assert.equal(gastoMes(s), 0, "una compra del plan no es gasto del mes");
  });
}

test("app: el cargo con texto de plan no se lo queda una compra con tarjeta del mismo importe", () => {
  const compra = { id: "00000000-0000-4000-8000-000000000002", date: "2026-12-02T10:00:00Z", amount: 50, merchant: "Mercadona", category: "super", source: "macrodroid", ent: "trade_republic" };
  const s = sync(state([compra]), [tx("Savings plan execution IE00B4L5Y983")]);
  assert.equal(visibles(s).length, 2, "la compra y el plan son dos cosas distintas");
});

/* #684c (06/12): EL AVISO REAL DEL 02/12 SE TIRÓ. En PROD quedó `INGEST skip: ruido:plan de inversion`
   (título de 27 caracteres = «Plan de inversión ejecutado», texto de 74-75) y `ruido:savings plan`
   (título 21 = «Savings plan executed», texto 70). El texto real no se guarda (solo longitudes), así que
   aquí van las formas de TR que el filtro de 04/12 todavía tiraba: importe en euros enteros («50 €»,
   «€50»), la coletilla «Próxima ejecución / Next execution» (no es futuro: el plan YA se ejecutó), el
   importe solo en el título, y el precio por acción delante del importe. */
const REALES = [
  ["Has invertido 50 € en Vanguard FTSE All-World. Próxima ejecución: 02/01.", "Plan de inversión ejecutado", 50],
  ["You invested €50 in Vanguard FTSE All-World. Next execution: 02/01.", "Savings plan executed", 50],
  ["Tu plan de inversión en Core MSCI World se ha ejecutado correctamente.", "Plan de inversión de 50 € ejecutado", 50],
  ["Bought 0.4123 shares of FTSE All-World for €50.00 at €121.27 per share", "Savings plan executed", 50],
  ["Se han invertido 1.250 € en tu plan de inversión de Core MSCI World.", "Plan de inversión ejecutado", 1250],
];
test("servidor #684c: el aviso del plan con las formas reales de TR entra con su importe", () => {
  assert.equal(typeof srv.importePlanTR, "function", "falta importePlanTR en ingest_logic.ts");
  for (const [tx, ti, eur] of REALES) {
    assert.deepEqual(srv.clasificarConMotivo(tx, ti, "tr"), { tipo: "inversion", motivo: null }, tx);
    assert.equal(srv.nombreInversionTR(tx, ti), "Plan de inversión", tx);
    assert.equal(srv.importePlanTR(tx, ti), eur, tx);
  }
  // sigue fuera lo no ejecutado aunque lleve euros enteros
  assert.notEqual(srv.clasificar("Tu plan de inversión de 50 € se ejecutará mañana", "Plan de inversión"), "inversion");
  assert.notEqual(srv.clasificar("Your savings plan of €50 will be executed tomorrow. Next execution: 02/01", "Savings plan"), "inversion");
  // ejecutado pero sin importe en ningún sitio: fuera, con un motivo propio para verlo en app_events
  assert.deepEqual(srv.clasificarConMotivo("Tu plan de inversión en Core MSCI World se ha ejecutado.", "Plan de inversión ejecutado", "tr"),
    { tipo: "ignorado", motivo: "plan sin importe" });
});
