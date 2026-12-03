/**
 * «APORTACIÓN PAREJA» ES INGRESO (decisión del dueño, 01/12/2026: «Okey a lo de los 600 pavos … como otra
 * categoría»). Desde el 01/12 los 600 €/mes de la pareja son un INGRESO con categoría propia visible:
 *  (a) la categoría se llama «Aportación pareja» (es/en/ca) y la fila va al cajón «ingreso» (lista y filtro
 *      «Ingresos»), no a «neutra»;
 *  (b) cuenta en lo que entra en el mes (Plan › «Entran este mes», `planReparto().entra`);
 *  (c) NO ancla Mi ciclo, NO es nómina («nómina detectada»/«esperando nómina») y NO entra en el titular de
 *      gastos (`budgetRowSigned`, `monthBudgetStats`, ni con un filtro de la hoja: `gastosFilaVista`);
 *  (d) «Hogar este mes» se mantiene (gastos del hogar − aportación).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const cli = loadPureLogicFromFile();
let fallos = 0;
function t(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); }
  catch (e) { fallos++; console.error(`  ✗ ${name}\n    ${e && e.message}`); }
}
console.log("hogar-aportacion-ingreso");

const iso = (y, m, d) => new Date(y, m - 1, d, 12).toISOString();
const ms = (y, m, d) => new Date(y, m - 1, d, 12).getTime();
let n = 0;
const fila = (y, m, d, amount, merchant, category, extra = {}) =>
  Object.assign({ id: "p" + (++n), date: iso(y, m, d), amount, merchant, category, ent: "trade_republic", source: "ob" }, extra);

const CONV = { activa: true, persona: "Laura", importe: 600, desde: "2026-12-01", hasta: null,
  matcher: { texto: "LAURA GARCIA", tol: 0.15 }, cats: ["super", "hogar"], historial: [] };

function base(extra = {}) {
  return Object.assign({
    budget: 1000,
    accounts: [{ id: "a1", ent: "trade_republic", role: "ambos", value: 2000 }],
    settings: { expenseBanks: ["trade_republic"] },
    fixed: [], oneoffs: [], flows: [], debts: [], shared: [], expenses: [], goals: [], aportaciones: [],
  }, extra);
}

const ap = () => fila(2026, 12, 2, -600, "TRANSFERENCIA DE LAURA GARCIA", "hogar_aporte", { hogarMes: "2026-12" });

t("(a) la categoría visible se llama «Aportación pareja» en es/en/ca", () => {
  assert.equal(vm.runInContext("catOf('hogar_aporte').name", cli), "Aportación pareja");
  const i18n = fs.readFileSync(new URL("../src/modules/01-i18n.js", import.meta.url), "utf8");
  for (const txt of ["Aportación pareja", "Partner contribution", "Aportació parella"])
    assert.ok(i18n.includes('cat_hogar_aporte:"' + txt + '"'), "falta cat_hogar_aporte «" + txt + "»");
});

t("(a) la fila va al cajón «ingreso» (lista y filtro Ingresos), no a neutra ni plegada con traspasos", () => {
  const a = ap();
  const s = base({ convivencia: CONV, expenses: [a] });
  assert.equal(cli.expenseBucket(a, s), "ingreso");
  assert.equal(cli.grisDeGasto(a, cli.expenseBucket(a, s)), null);
  // Aunque entre en un banco que no es de gasto diario, sigue siendo ingreso (categoría propia).
  const b = Object.assign({}, a, { id: "otro", ent: "sabadell" });
  assert.equal(cli.expenseBucket(b, base({ convivencia: CONV, expenses: [b] })), "ingreso");
});

t("(b) cuenta en lo que entra en el mes (Plan › Entran)", () => {
  const ahora = ms(2026, 12, 10);
  const nomina = fila(2026, 12, 1, -1500, "NOMINA EMPRESA SA", "ingreso");
  const sin = base({ convivencia: CONV, expenses: [nomina] });
  const con = base({ convivencia: CONV, expenses: [nomina, ap()] });
  const r0 = cli.planReparto(sin, { nowMs: ahora });
  const r1 = cli.planReparto(con, { nowMs: ahora });
  assert.equal(r0.entra, 150000);
  assert.equal(r1.entra, 210000, "la aportación suma sus 600 € a lo que entra");
});

t("(b) sola no es la nómina: con nómina esperada y sin llegar, Entran sigue esperando", () => {
  const flows = [{ id: "n", kind: "income", name: "NOMINA EMPRESA", amount: 1500, day: 28, to: "trade_republic" }];
  const s = base({ convivencia: CONV, flows, expenses: [fila(2026, 11, 3, -1500, "NOMINA EMPRESA", "ingreso"), ap()] });
  assert.equal(cli.esNomina(ap(), flows), false);
  const r = cli.planReparto(s, { nowMs: ms(2026, 12, 10) });
  assert.equal(r.esperaNomina, true, "la aportación no cuenta como la nómina que llega");
  assert.equal(r.entra, null);
});

t("(c) no ancla Mi ciclo ni es nómina", () => {
  const a = ap();
  const s = base({ convivencia: CONV, expenses: [a] });
  assert.equal(cli.lastPaydayOf(s.expenses, ms(2026, 12, 10), null), null);
  assert.equal(cli.esNomina(a, []), false);
});

t("(c) no entra en el titular de gastos: mes natural, Mi ciclo y con filtro de la hoja", () => {
  const a = ap();
  const compra = fila(2026, 12, 3, 40, "Mercadona", "super");
  const s = base({ convivencia: CONV, expenses: [a, compra] });
  const ahora = ms(2026, 12, 10);
  const st = cli.monthBudgetStats(s, ahora);
  assert.equal(st.income, 0, "no suma a los ingresos del titular");
  assert.equal(st.spent, 40);
  const per = cli.budgetPeriodOf(s, ahora);
  assert.equal(cli.budgetRowSigned(a, s, per, null), 0);
  // Mi ciclo abierto por la nómina: la aportación tampoco resta del gastado.
  const nomina = fila(2026, 11, 28, -1500, "NOMINA EMPRESA SA", "ingreso");
  const sc = base({ convivencia: CONV, settings: { expenseBanks: ["trade_republic"], budgetCycle: true }, expenses: [nomina, a, compra] });
  const pay = cli.budgetPaydayOf(sc, ahora);
  assert.ok(pay, "control: el ciclo lo abre la nómina");
  const manana = new Date(ahora); manana.setHours(24, 0, 0, 0);
  const pc = { startMs: pay.start.getTime(), cycle: pay, todayEndMs: manana.getTime() };
  assert.ok(pc.cycle.inc === nomina, "la nómina, no la aportación, abre el ciclo");
  assert.equal(cli.budgetRowSigned(a, sc, pc, cli.expenseDeletedSet(sc)), 0);
  const stc = cli.monthBudgetStats(sc, ahora, null, null, pc);
  assert.equal(stc.income, 0);
  assert.equal(stc.spent, 40);
  // Con un filtro de la hoja («Qué contar»), la fila sale como ingreso pero no suma a la cifra.
  const vista = cli.gastosFilaVista([a, compra], ["cuenta", "ingreso"]);
  assert.equal(vista(a, s), 0);
  assert.equal(vista(compra, s), 40);
});

t("(d) «Hogar este mes» se mantiene: gastos del hogar − aportación", () => {
  const s = base({ convivencia: CONV, expenses: [ap(), fila(2026, 12, 3, 250, "Mercadona", "super")] });
  const h = cli.hogarDelMes(s, 2026, 12);
  assert.equal(h.aporte, 600);
  assert.equal(h.gastos, 250);
  assert.equal(h.coste, -350);
});

if (fallos) { console.error(`\n${fallos} fallo(s)`); process.exit(1); }
console.log("OK");
