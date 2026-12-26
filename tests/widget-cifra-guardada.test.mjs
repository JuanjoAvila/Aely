/* LA CIFRA DEL WIDGET, GUARDADA ENTRE GESTOS (24/12/2026).
 *
 * `budW` ya no se recalcula en cada repintado. Aquí se recorre el bloque REAL de App con un reloj de mentira y, paso a
 * paso, se compara con el cálculo sin guardar: la cifra y el ancla del ciclo tienen que ser siempre las de ese instante.
 * El caso que lo rompió (revisión del 24/12): la nómina caduca a los 45 días exactos, a media tarde y a mitad de minuto. */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

process.env.TZ = "Europe/Madrid";
const c = loadPureLogicFromFile(), Real = c.Date;
let ahora = 0;
c.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [ahora])); } static now() { return ahora; } };

const src = fs.readFileSync(new URL("../src/modules/11-app-main.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const a = src.indexOf("  const wPer="), z = src.indexOf("  const wScope=", a);
assert.ok(a >= 0 && z > a, "no se encontró el bloque de la cifra del widget");
const bloque = src.slice(a, z).replace("widgetBankOf(state)", "null");

/* Un `useMemo` como el de React: rehace solo si cambia alguna dependencia. */
function app(cuerpo) {
  let antes = null, hechos = 0;
  const useMemo = (f, deps) => { if (!antes || deps.some((d, i) => !Object.is(d, antes.deps[i]))) { antes = { deps, v: f() }; hechos++; } return antes.v; };
  const pinta = vm.runInNewContext("(function(useMemo){return function(state,vista,wV2){" + cuerpo + "\nreturn {budW:budW,ancla:wAnchor};};})", c)(useMemo);
  return { pinta, hechos: () => hechos };
}
// Lo de siempre, sin guardar nada: es lo que hacía App en cada repintado.
const fresco = vm.runInNewContext(`(function(state,vista,wV2){ const budW=wV2?dashboardBudgetStats(vista):monthBudgetStats(vista,Date.now());
  const p=wV2&&budW.cycle?budgetPaydayOf(state,Date.now()):null; return {budW:budW,ancla:p?keyOfExpense(p.inc):""}; })`, c);

const ms = Date.parse, fila = (id, fecha, amount, category, merchant) => ({ id, date: fecha, amount, category, merchant, source: "ob:sabadell" });
const base = (expenses, mas) => ({ budget: 600, settings: { budgetCycle: true, expenseBanks: ["sabadell"] }, accounts: [{ id: "s", ent: "sabadell", value: 900 }],
  expenses, debts: [{ id: "d1", name: "Coche", restarPres: true, monthly: 40, balance: 4000, day: 26 }], fixed: [], oneoffs: [], flows: [], deleted: [], reservaLog: [], bankTx: [], ...mas });

function recorridos() {
  const r = [], T = ms("2026-12-24T12:00:10Z"), pago = T - 45 * 864e5 + 10000;
  const e45 = base([fila("n", new Date(pago).toISOString(), -1800, "ingreso", "Nomina"), fila("g1", "2026-11-20T10:00:00Z", 120, "super", "A"), fila("g2", "2026-12-10T10:00:00Z", 50, "super", "B")]);
  r.push(["la nómina caduca a mitad de minuto", [[T, e45], [T + 5000, e45], [T + 20000, e45], [T + 90000, e45]]]);
  const abierta = base([fila("n", "2026-12-28T11:00:00Z", -1800, "ingreso", "Nomina"), fila("n0", "2026-11-27T11:00:00Z", -1800, "ingreso", "Nomina"), fila("g1", "2026-12-26T10:00:00Z", 30, "super", "A"),
    fila("g2", "2026-12-29T10:00:00Z", 45, "ocio", "B"), fila("g3", "2027-01-01T10:00:00Z", 12, "super", "C")]);
  const dias = ["2026-12-25T22:59:59Z", "2026-12-25T23:00:01Z", "2026-12-27T22:59:59Z", "2026-12-27T23:00:01Z", "2026-12-28T12:00:00Z", "2026-12-31T22:59:59Z", "2026-12-31T23:00:01Z", "2027-01-27T22:59:59Z", "2027-01-27T23:00:01Z", "2027-02-11T10:59:59Z", "2027-02-11T11:00:01Z"];
  r.push(["abierta sin tocar: cambia el día, entra la nómina, cambia el mes y vence el ciclo", dias.map((d) => [ms(d), abierta])]);
  const mes = { ...abierta, settings: { ...abierta.settings, budgetCycle: false } };
  r.push(["lo mismo en mes natural", dias.map((d) => [ms(d), mes])]);
  const t = ms("2026-12-29T12:00:00Z"), otra = { ...abierta, expenses: abierta.expenses.concat(fila("n2", "2026-12-29T09:00:00Z", -900, "ingreso", "Nomina dos")) };
  r.push(["en el mismo minuto: idioma, moneda, reglas, límite, compra y otra nómina", [[t, abierta], [t, abierta, "CURLANG='en'"], [t, abierta, "DISP={k:'USD',sym:'$',r:1.1}"], [t, abierta, "USER_CAT_RULES={b:'super'}"],
    [t, { ...abierta, budget: 750 }], [t, { ...abierta, expenses: abierta.expenses.concat(fila("g4", "2026-12-29T11:00:00Z", 9, "super", "D")) }], [t, otra], [t, mes], [t, abierta], [t, abierta, "CURLANG='es';DISP={k:'EUR',sym:'€',r:1};USER_CAT_RULES={}"]]]);
  return r;
}
function recorre(cuerpo) {
  for (const wV2 of [true, false]) for (const [que, pasos] of recorridos()) {
    const x = app(cuerpo);
    pasos.forEach(([cuando, estado, cambia], i) => {
      ahora = cuando; if (cambia) vm.runInNewContext("try{" + cambia + "}catch(e){}", c);
      assert.deepEqual(JSON.parse(JSON.stringify(x.pinta(estado, estado, wV2))), JSON.parse(JSON.stringify(fresco(estado, estado, wV2))), que + ", paso " + i + (wV2 ? "" : ", widget antiguo"));
    });
  }
}

test("la cifra guardada es siempre la que saldría de calcularla en ese instante", () => recorre(bloque));

test("los pasos cambian la cifra de verdad: el de los 45 días pasa de 170 a 50 gastados y pierde el ancla", () => {
  const p = recorridos()[0][1], ver = ([cuando, e]) => { ahora = cuando; const f = fresco(e, e, true); return [f.budW.cycle, f.budW.against, f.ancla !== ""]; };
  assert.deepEqual(ver(p[0]), [true, 170, true]); assert.deepEqual(ver(p[2]), [false, 50, false]);
});

test("y no se rehace si no ha cambiado nada: diez repintados en una hora, un cálculo", () => {
  const e = recorridos()[1][1][4][1], x = app(bloque);
  for (let i = 0; i < 10; i++) { ahora = ms("2026-12-28T12:00:00Z") + i * 36e4; x.pinta(e, e, true); }
  assert.equal(x.hechos(), 1);
});

test("con las dependencias de antes, o sin la ventana, se nota", () => {
  const deps = /\[wV2,vista,USER_CAT_RULES,[^\n]+\]\);/;
  assert.match(bloque, deps);
  for (const malas of ["[wV2,vista,USER_CAT_RULES,Math.floor(Date.now()/6e4)]);", "[wV2,vista,USER_CAT_RULES]);"]) assert.throws(() => recorre(bloque.replace(deps, malas)), assert.AssertionError, malas);
});
