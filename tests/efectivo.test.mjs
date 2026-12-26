#!/usr/bin/env node
/**
 * Tanda 6 — Efectivo (plan-tanda-6-efectivo.md).
 * El sobre baja al gastar; el cajero es traspaso neutro; TR no se descuenta dos veces.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const ctx = loadPureLogicFromFile();

function t(name, fn) {
  try { fn(); console.log("  ✓ " + name); }
  catch (e) { console.error("  ✗ " + name); throw e; }
}

function shown(a, o) {
  return ctx.saldoCuentaMostrada(a, {
    injTR: o.injTR || 0,
    spentByBank: o.spentByBank || {},
    roundup: o.roundup || 0,
    monthlyInvest: o.monthlyInvest || 0,
    paidNetByBank: o.paidNetByBank || {},
  });
}

console.log("efectivo");

t("efectivo es cuenta reconocible", () => {
  assert.equal(ctx.isEfectivoEnt({ ent: "efectivo" }), true);
  assert.equal(ctx.isEfectivoEnt({ ent: "sabadell" }), false);
  assert.equal(ctx.isEfectivoEnt({ ent: "trade_republic" }), false);
});

t("gasto en efectivo baja SOLO el sobre; TR no se mueve", () => {
  const gastos = [
    { amount: 12, ent: "efectivo", source: "manual", category: "bares" },
    { amount: 50, ent: "trade_republic", source: "macrodroid", category: "super" },
  ];
  const spentByBank = ctx.gastoDelMesPorBanco(gastos, "trade_republic");
  const cash = { id: "c1", ent: "efectivo", value: 120, role: "fijos" };
  const tr = { id: "t1", ent: "trade_republic", value: 5000, role: "diario", spendFrom: true };
  assert.equal(shown(cash, { spentByBank }), 108);
  assert.equal(shown(tr, { spentByBank }), 4950);
});

t("cuenta manual sin IBAN (no efectivo) NO descuenta gastos — decisión dueño pendiente", () => {
  const gastos = [{ amount: 80, ent: "familia", source: "manual", category: "otros" }];
  const spentByBank = ctx.gastoDelMesPorBanco(gastos, "trade_republic");
  const manual = { id: "m1", ent: "familia", value: 1000, role: "fijos" };
  assert.equal(shown(manual, { spentByBank }), 1000);
});

t("TR sin bankIban NO recibe la regla de efectivo (no doble descuento)", () => {
  const gastos = [{ amount: 100, ent: "trade_republic", source: "macrodroid", category: "super" }];
  const spentByBank = ctx.gastoDelMesPorBanco(gastos, "trade_republic");
  const tr = { id: "t1", ent: "trade_republic", value: 5000, role: "diario", spendFrom: true };
  // Si la regla fuera «sin IBAN», restaría otra vez fuera de saldoCuentaGasto → 4800.
  assert.equal(shown(tr, { spentByBank }), 4900);
});

t("saque cajero: patrimonio igual; traspaso no es gasto del mes", () => {
  const st0 = {
    accounts: [
      { id: "sb", ent: "sabadell", value: 1000, role: "fijos" },
      { id: "ef", ent: "efectivo", value: 50, role: "fijos" },
    ],
    expenses: [],
    settings: { expenseBanks: ["trade_republic", "efectivo"] },
  };
  const liquido0 = st0.accounts.reduce(function(a, acc) {
    return a + shown(acc, { spentByBank: {} });
  }, 0);
  const st1 = ctx.applySaqueCajero(st0, "sabadell", 200);
  const spent = ctx.gastoDelMesPorBanco(st1.expenses, "trade_republic");
  const liquido1 = st1.accounts.reduce(function(a, acc) {
    return a + shown(acc, { spentByBank: spent });
  }, 0);
  assert.equal(+liquido1.toFixed(2), +liquido0.toFixed(2));
  const sb = st1.accounts.find(function(a){ return a.ent === "sabadell"; });
  const ef = st1.accounts.find(function(a){ return a.ent === "efectivo"; });
  assert.equal(sb.value, 800);
  assert.equal(ef.value, 250);
  assert.ok(st1.expenses.some(function(e){ return e.category === "traspaso" && e.ent === "sabadell" && e.amount === 200; }));
  // traspaso no cuenta como gasto (expenseCountsCash)
  assert.equal(st1.expenses.filter(function(e){ return ctx.expenseCountsCash(e, st1); }).length, 0);
});

t("saque desde OB (bankIban): no toca value del banco; sí sube efectivo", () => {
  const st0 = {
    accounts: [
      { id: "sb", ent: "sabadell", value: 1000, role: "fijos", bankIban: "ES00" },
      { id: "ef", ent: "efectivo", value: 50, role: "fijos" },
    ],
    expenses: [],
  };
  const st1 = ctx.applySaqueCajero(st0, "sabadell", 200);
  assert.equal(st1.accounts.find(function(a){ return a.ent === "sabadell"; }).value, 1000);
  assert.equal(st1.accounts.find(function(a){ return a.ent === "efectivo"; }).value, 250);
});

t("ATM keywords → traspaso SOLO en alta nueva, no en autoCategory", () => {
  assert.equal(ctx.isAtmWithdrawal("RETIRADA CAJERO AUTOMATICO"), true);
  assert.equal(ctx.isAtmWithdrawal("Mercadona"), false);
  // autoCategory NO debe convertir cajero (migrate lo usaría y tocaría el histórico)
  assert.equal(ctx.autoCategory("RETIRADA CAJERO AUTOMATICO"), "otros");
  assert.equal(ctx.categoryOfNewMerchant("RETIRADA CAJERO AUTOMATICO"), "traspaso");
  assert.equal(ctx.categoryOfNewMerchant("Mercadona"), ctx.autoCategory("Mercadona"));
});

t("migrate NO saca un cajero viejo de «otros»", () => {
  const st = {
    expenses: [{
      id: "old-atm",
      merchant: "RETIRADA CAJERO 4B",
      category: "otros",
      source: "ob",
      amount: 50,
      date: "2026-01-15T12:00:00.000Z",
      ent: "sabadell",
    }],
    accounts: [],
    settings: {},
  };
  const next = ctx.migrate(JSON.parse(JSON.stringify(st)));
  const e = (next.expenses || []).find(function(x){ return x.id === "old-atm"; });
  assert.ok(e);
  assert.equal(e.category, "otros", "el histórico en otros se queda en otros");
});

t("borrar efectivo: gastos se quedan; expenseBanks limpio; líquido sin el sobre", () => {
  const st0 = {
    accounts: [
      { id: "ef", ent: "efectivo", value: 100, role: "fijos" },
      { id: "tr", ent: "trade_republic", value: 5000, role: "diario", spendFrom: true },
    ],
    expenses: [
      { id: "g1", amount: 10, ent: "efectivo", category: "bares", date: new Date().toISOString(), source: "manual" },
    ],
    settings: { expenseBanks: ["trade_republic", "efectivo"] },
  };
  const st1 = ctx.removeEfectivoAccount(st0, "ef");
  assert.equal(st1.accounts.some(function(a){ return a.ent === "efectivo"; }), false);
  assert.equal(st1.expenses.length, 1);
  assert.equal(st1.expenses[0].ent, "efectivo");
  assert.ok(st1.settings.expenseBanks.indexOf("efectivo") < 0);
  const spent = ctx.gastoDelMesPorBanco(st1.expenses, "trade_republic");
  const liquido = st1.accounts.reduce(function(a, acc) {
    return a + shown(acc, { spentByBank: spent });
  }, 0);
  assert.equal(liquido, 5000);
});

t("ensureEfectivoAccount crea una sola y la mete en expenseBanks", () => {
  const st0 = { accounts: [], settings: { expenseBanks: ["trade_republic"] } };
  const st1 = ctx.ensureEfectivoAccount(st0, 80);
  assert.equal(st1.accounts.filter(function(a){ return a.ent === "efectivo"; }).length, 1);
  assert.equal(st1.accounts[0].value, 80);
  assert.ok(st1.settings.expenseBanks.indexOf("efectivo") >= 0);
  const st2 = ctx.ensureEfectivoAccount(st1, 999);
  assert.equal(st2.accounts.filter(function(a){ return a.ent === "efectivo"; }).length, 1);
  assert.equal(st2.accounts[0].value, 80);
});

/* HOTFIX 13/9 (suyo y de su padre): «el efectivo te lo crea automáticamente de gasto diario y
   recibo… al editar el efectivo no te da a elegir que solo sea para gasto diario». */
t("hotfix: el sobre nace SOLO para gasto diario (no «Gasto diario · Recibos»)", () => {
  const s = ctx.ensureEfectivoAccount({ accounts: [], settings: {} }, 50);
  assert.ok(s.settings.expenseBanks.includes("efectivo"), "cuenta para el día a día");
  assert.ok(s.settings.dailyOnlyBanks.includes("efectivo"), "y NO para recibos");
});

t("hotfix: un sobre de ANTES se corrige solo al cargar, sin duplicar", () => {
  const viejo = {
    accounts: [{ id: "c1", ent: "efectivo", name: "Efectivo", value: 80, role: "fijos" }, { id: "tr", ent: "trade_republic", role: "diario", spendFrom: true }],
    settings: { expenseBanks: ["efectivo"], dailyOnlyBanks: [] },
    expenses: [], flows: [], goals: [], debts: [], fixed: [], investments: [],
  };
  const una = ctx.seedFlows(JSON.parse(JSON.stringify(viejo)));
  assert.deepEqual(una.settings.dailyOnlyBanks, ["efectivo"]);
  const dos = ctx.seedFlows(JSON.parse(JSON.stringify(una)));
  assert.deepEqual(dos.settings.dailyOnlyBanks, ["efectivo"], "idempotente");
  assert.equal(dos.accounts.find((a) => a.id === "tr").role, "diario", "Trade Republic sigue siendo la diaria");
});

t("hotfix: si lo sacó del gasto diario a propósito, no se le vuelve a meter", () => {
  const s = ctx.seedFlows({
    accounts: [{ id: "c1", ent: "efectivo", value: 0, role: "fijos" }],
    settings: { expenseBanks: [], dailyOnlyBanks: [] },
    expenses: [], flows: [], goals: [], debts: [], fixed: [], investments: [],
  });
  assert.deepEqual(s.settings.dailyOnlyBanks, []);
  assert.deepEqual(s.settings.expenseBanks, []);
});

/* DOS SOBRES (14/12/2026). Quien separa «Cartera» y «Hucha», o crea uno en cada móvil, tiene dos de verdad:
   al sincronizar no se junta ni se borra ninguno, y lo que entra va a UNO (entrar 5 sumaba 10). */
const limpio = (x) => JSON.parse(JSON.stringify(x));
const sobre = (id, name, value) => ({ id: id, ent: "efectivo", name: name, value: value, role: "fijos" });
const conCuentas = (accounts) => ({ _dataVer: 6, accounts: accounts, settings: {}, expenses: [], investments: [] });
const valores = (s) => limpio(s.accounts).map((a) => a.id + ":" + a.value).sort();

for (const [caso, otro] of [["Cartera y Hucha", "Hucha"], ["dos con el mismo nombre", "Cartera"]])
  t("cuenta ya hecha, " + caso + ": el sobre creado aquí no desaparece al bajar la nube", () => {
    const nube = conCuentas([sobre("a", "Cartera", 20)]), aqui = conCuentas([sobre("a", "Cartera", 20), sobre("b", otro, 30)]);
    for (const base of [nube, conCuentas([sobre("a", "Cartera", 15)])]) for (const nuevo of [true, false]) {
      const prev = Object.assign({}, aqui, { _stateSync: ctx.estadoSyncPull(null, base, "u")._stateSync });
      const r = ctx.estadoSyncPull(prev, nube, "u", "r1", true, nuevo);
      assert.deepEqual(limpio(r.fusion.estado.accounts), limpio(aqui.accounts));
    }
  });

t("con dos sobres, lo que entra va solo al que se toca", () => {
  const st = conCuentas([sobre("a", "Cartera", 20), sobre("b", "Hucha", 30)]);
  assert.deepEqual(valores(ctx.applyEntradaEfectivo(st, 5, "b")), ["a:20", "b:35"]);
  assert.deepEqual(valores(ctx.applyEntradaEfectivo(st, 5, "a")), ["a:25", "b:30"]);
  assert.deepEqual(valores(ctx.applyEntradaEfectivo(st, 5)), ["a:25", "b:30"], "sin decir cuál, al primero");
  assert.deepEqual(valores(ctx.applyEntradaEfectivo(st, 5, "ya-no-esta")), ["a:25", "b:30"], "si se borró mientras, no se pierde");
});

t("con dos sobres, lo sacado del cajero entra una vez y el dinero total no cambia", () => {
  const st = conCuentas([{ id: "sb", ent: "sabadell", value: 100, role: "fijos" }, sobre("a", "Cartera", 20), sobre("b", "Hucha", 30)]);
  assert.deepEqual(valores(ctx.applySaqueCajero(st, "sabadell", 10, "b")), ["a:20", "b:40", "sb:90"]);
  assert.deepEqual(valores(ctx.applySaqueCajero(st, "sabadell", 10)), ["a:30", "b:30", "sb:90"]);
});

/* Estreno con lo de aquí sin subir. Cuando los sobres se juntaban, si el otro móvil tocaba el suyo antes de
   que este subiera, se perdía una de las dos partes (revisión del 14/12/2026). */
const estreno = (aqui, nube, nuevo) => {
  const prev = Object.assign({}, aqui, { _stateSync: ctx.estadoSyncPull(null, conCuentas([]), "u")._stateSync });
  return baja(prev, nube, nuevo);
};
const baja = (prev, nube, nuevo) => { const r = ctx.estadoSyncPull(prev, nube, "u", "r", true, nuevo);
  return Object.assign({}, prev, r.fusion ? limpio(r.fusion.estado) : {}, { _stateSync: r._stateSync }); };
const suma = (s) => s.accounts.reduce((n, a) => n + a.value, 0);

for (const nuevo of [false, true]) t("estreno: aquí 30 sin subir, la nube pasa de 50 a 60: son 90, con el reloj de aquí " + (nuevo ? "adelantado" : "atrasado"), () => {
  let s = estreno(conCuentas([sobre("L", "Efectivo", 30)]), conCuentas([sobre("O", "Efectivo", 50)]), nuevo);
  const otro = conCuentas([sobre("O", "Efectivo", 60)]);
  for (let i = 0; i < 3; i++) { s = baja(s, otro, nuevo); assert.deepEqual(valores(s), ["L:30", "O:60"]); }
  // Sube lo de aquí y el otro móvil, que tenía lo suyo, lo baja.
  const b = baja(Object.assign({}, otro, { _stateSync: ctx.estadoSyncPull(null, otro, "u")._stateSync }), s, !nuevo);
  assert.deepEqual(valores(b), ["L:30", "O:60"]); assert.equal(suma(b), 90);
});

for (const nuevo of [false, true]) t("estreno: la nube trae dos sobres, 50 y 20, y aquí hay 30: son 100 y entrar 5 suma 5 (" + nuevo + ")", () => {
  const nube = conCuentas([sobre("O1", "Efectivo", 50), sobre("O2", "Hucha", 20)]);
  let s = estreno(conCuentas([sobre("L", "Efectivo", 30)]), nube, nuevo);
  s = baja(s, nube, nuevo);
  assert.deepEqual(valores(s), ["L:30", "O1:50", "O2:20"]); assert.equal(suma(s), 100);
  for (const id of ["L", "O1", "O2", undefined]) assert.equal(suma(ctx.applyEntradaEfectivo(s, 5, id)), 105);
});

/* UN GASTO EN EFECTIVO RESTA UNA VEZ (14/12/2026). Cada sobre se restaba el gasto entero del mes: con 20 y 30,
   un gasto de 7 dejaba 36 en vez de 43. Lo lleva un solo sobre, el mismo que recibe lo que entra sin decir cuál
   y el mismo en los dos móviles, aunque tengan los sobres en otro orden. */
const haceMeses = (n) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() - n, 1, 12); };
const gasta = (s, n, cuando) => Object.assign({}, s, { expenses: [{ id: "g" + n, amount: n, ent: "efectivo", source: "manual", category: "bares", date: (cuando || haceMeses(0)).toISOString() }].concat(s.expenses) });
const pintados = (s) => { const i = ctx.insumosSaldoGasto(s); return limpio(s.accounts.map((a) => a.id + ":" + ctx.saldoCuentaMostrada(a, i))).sort(); };
const dos = () => conCuentas([sobre("a", "Cartera", 20), sobre("b", "Hucha", 30)]);
const girado = (s) => Object.assign({}, s, { accounts: s.accounts.slice().reverse() });

t("con dos sobres, un gasto de 7 resta en uno: 43, y en el mismo aunque el otro móvil los tenga al revés", () => {
  const s = gasta(dos(), 7);
  assert.deepEqual(pintados(s), ["a:13", "b:30"]);
  assert.deepEqual(pintados(girado(s)), ["a:13", "b:30"]);
  assert.deepEqual(valores(ctx.applyEntradaEfectivo(girado(s), 5)), ["a:25", "b:30"], "y lo que entra sin decir cuál, al mismo");
});

t("con dos sobres, el cierre del mes deja lo que se pintaba", () => {
  const p = haceMeses(1), tr = { id: "tr", ent: "trade_republic", value: 100, role: "diario", spendFrom: true, inject: 0 };
  for (const g of [(x) => x, girado]) {
    const s = gasta(g(conCuentas([tr].concat(dos().accounts))), 7, p);
    s.trAnchor = p.getFullYear() + "-" + String(p.getMonth() + 1).padStart(2, "0");
    assert.deepEqual(valores(ctx.reconcileTR(limpio(s))), ["a:13", "b:30", "tr:100"]);
  }
});

t("con dos sobres, corregir el saldo de cada uno deja lo tecleado y no mueve el otro", () => {
  for (const [id, otro] of [["a", "b:30"], ["b", "a:13"]]) {
    const s = gasta(dos(), 7), a = s.accounts.find((x) => x.id === id);
    const r = ctx.manualBalanceWrite(s, [{ id: id, typed: 50, expected: ctx.manualBalanceTarget(a) }]);
    assert.deepEqual(pintados(r), [id + ":50", otro].sort());
  }
});

t("borrar el sobre que lleva el gasto no mueve el saldo del que se queda", () => {
  const s = gasta(dos(), 7);
  assert.deepEqual(pintados(ctx.removeEfectivoAccount(s, "a")), ["b:30"]);
  assert.deepEqual(pintados(ctx.removeEfectivoAccount(s, "b")), ["a:13"]);
});

t("un sobre de gasto diario, si lo hubiera, es el que lleva el gasto: el otro no lo resta también", () => {
  const s = gasta(conCuentas([sobre("a", "Cartera", 20), Object.assign(sobre("b", "Hucha", 30), { role: "diario", spendFrom: true, inject: 0 })]), 7);
  assert.deepEqual(pintados(s), ["a:20", "b:23"]);
});

t("con un solo sobre, o dos sin id, el gasto también resta una vez", () => {
  assert.deepEqual(pintados(gasta(conCuentas([sobre("a", "Efectivo", 20)]), 7)), ["a:13"]);
  const s = gasta(conCuentas([sobre(undefined, "Cartera", 20), sobre(undefined, "Hucha", 30)]), 7), i = ctx.insumosSaldoGasto(s);
  assert.equal(s.accounts.reduce((n, a) => n + ctx.saldoCuentaMostrada(a, i), 0), 43);
});

/* EL CAJERO RESTA UNA VEZ (24/12/2026). En la cuenta de gasto diario el apunte del saque ya resta en su saldo; al bajar
   además el `value`, sacar 50 quitaba 100. Tabla cerrada: lo que se ve antes y después de sacar 50 con 100 en el sobre. */
const banco = (id, ent, value, role, x) => Object.assign({ id: id, ent: ent, name: id, value: value, role: role, spendFrom: role === "diario" || role === "ambos", inject: 0 }, x);
for (const [caso, cuentas, desde, despues] of [
  ["gasto diario sin IBAN", [banco("tr", "trade_republic", 1000, "diario")], "trade_republic", ["tr:950"]],
  ["gasto diario con IBAN", [banco("tr", "trade_republic", 1000, "diario", { bankIban: "IBAN-FICTICIO" })], "trade_republic", ["tr:950"]],
  ["una cuenta para todo, sin IBAN", [banco("sb", "sabadell", 1000, "ambos")], "sabadell", ["sb:950"]],
  ["cuenta de recibos sin IBAN", [banco("tr", "trade_republic", 1000, "diario"), banco("sb", "sabadell", 500, "fijos")], "sabadell", ["sb:450", "tr:1000"]],
  ["cuenta de recibos con IBAN: el −50 lo trae el banco", [banco("sb", "sabadell", 500, "fijos", { bankIban: "IBAN-FICTICIO" })], "sabadell", ["sb:500"]],
  ["dos cuentas de recibos del mismo banco", [banco("s1", "sabadell", 500, "fijos"), banco("s2", "sabadell", 300, "fijos")], "sabadell", ["s1:450", "s2:300"]],
  ["la diaria y otra del mismo banco", [banco("s1", "sabadell", 500, "fijos"), banco("s2", "sabadell", 300, "ambos")], "sabadell", ["s1:500", "s2:250"]],
]) t("cajero, " + caso + ": sacar 50 mueve 50 y una sola vez", () => {
  const s = Object.assign(conCuentas(cuentas.concat([sobre("zz", "Efectivo", 100)])), { settings: { expenseBanks: [] }, _netoUnaCuenta: true });
  assert.deepEqual(pintados(ctx.applySaqueCajero(s, desde, 50)), despues.concat(["zz:150"]));
});

t("cajero: el cierre del mes deja lo que se pintaba (950 y 150)", () => {
  const p = haceMeses(1), s = ctx.applySaqueCajero(Object.assign(conCuentas([banco("tr", "trade_republic", 1000, "diario"), sobre("zz", "Efectivo", 100)]), { _netoUnaCuenta: true }), "trade_republic", 50);
  s.expenses[0].date = p.toISOString();
  s.trAnchor = p.getFullYear() + "-" + String(p.getMonth() + 1).padStart(2, "0");
  assert.deepEqual(pintados(ctx.reconcileTR(limpio(s))), ["tr:950", "zz:150"]);
});

t("cajero: con el mes ya cerrado por otro móvil el apunte no resta, y baja la cuenta", () => {
  const sig = haceMeses(-1), s = Object.assign(conCuentas([banco("tr", "trade_republic", 1000, "diario"), sobre("zz", "Efectivo", 100)]), { _netoUnaCuenta: true, trAnchor: sig.getFullYear() + "-" + String(sig.getMonth() + 1).padStart(2, "0") });
  assert.deepEqual(pintados(ctx.applySaqueCajero(s, "trade_republic", 50)), ["tr:950", "zz:150"]);
});

/* EL SOBRE NACE CON LO CONTADO (24/12/2026). Lo pagado en metálico antes de crearlo ya no estaba en la cartera. */
for (const [caso, gastado, contado, sale] of [["sin gastos antes", 0, 100, 100], ["con 20 gastados antes", 20, 100, 100], ["sin contar nada", 20, 0, 0]])
  t("crear Efectivo " + caso + ": enseña lo contado, y lo de después resta", () => {
    const id = (s) => pintados(s).map((x) => x.split(":")[1]);
    let s = conCuentas([]);
    if (gastado) s = gasta(s, gastado);
    s = ctx.ensureEfectivoAccount(s, contado);
    assert.deepEqual(id(s), [String(sale)]);
    assert.deepEqual(id(gasta(s, 7)), [String(sale - 7)]);
  });

t("crear Efectivo con 20 gastados antes: al cerrar el mes sigue en 100", () => {
  const s = ctx.ensureEfectivoAccount(gasta(conCuentas([banco("tr", "trade_republic", 1000, "diario")]), 20), 100), p = haceMeses(1);
  s.expenses[0].date = p.toISOString();
  s.trAnchor = p.getFullYear() + "-" + String(p.getMonth() + 1).padStart(2, "0");
  assert.equal(pintados(ctx.reconcileTR(limpio(s))).filter((x) => x.endsWith(":100")).length, 1);
});

/* BORRAR O CORREGIR UN SAQUE MUEVE TAMBIÉN EL SOBRE (25/12/2026). Al restar una sola vez, borrar el apunte devolvía
   los 50 al banco y el sobre se quedaba con ellos: 1.150 de 1.100. Aquí corren el `set` de la app y el borrar, el
   deshacer y el guardar de Gastos tal como están escritos, no una copia. */
const trozo = (f, a, b) => { const s = fs.readFileSync(new URL("../src/modules/" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n"), i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, f + ": " + a); return s.slice(i, j); };
const montaGastos = vm.runInContext(`(function(caja,nada,saquesAlDia){
  const cloudMergeKey={current:"_nada"}, setStateRaw=function(f){ caja.s=f(caja.s); }, useCallback=function(f){ return f; };
  ${trozo("11-app-main.js", "const set=useCallback((updater,edited=true)", "  // En el propio commit (layout")}
  const undoTimerRef={current:null}, undoDeleteRef={current:null}, setUndoDelete=nada, setTimeout=nada, clearTimeout=nada, cloud={enabled:function(){ return false; }};
  const setEditExp=nada, showToast=nada, separarGemelo=nada;
  return { set:set, gastos:function(editExp){ const state=caja.s, keyOfE=keyOfExpense;
    ${trozo("04-tab-gastos.js", "  const delExpense=function(e){", "  /* Posible repetido OB")}
    ${trozo("04-tab-gastos.js", "  const saveEdit=function(orig, extra){", "  const todayKey=")}
    return { borra:delExpense, deshace:undoLastDelete, guarda:saveEdit }; } };
})`, ctx);
const app = (s, sinSaques) => {
  const caja = { s: s }, m = montaGastos(caja, () => {}, sinSaques ? (x) => x : ctx.saquesAlDia);
  const saque = () => caja.s.expenses.find((e) => e.merchant === "Cajero");
  return { caja, set: m.set, ve: () => pintados(caja.s), saque,
    saca: (ent, n, id) => m.set((x) => ctx.applySaqueCajero(x, ent, n, id)),
    borra: (e) => { const g = m.gastos(); g.borra(e || saque()); return g; },
    edita: (o) => { const e = saque(); m.gastos(Object.assign({ merchant: e.merchant, amount: String(e.amount), date: e.date.slice(0, 10) }, o)).guarda(e); },
    pon: (o) => m.set((x) => Object.assign({}, x, { expenses: x.expenses.map((e) => e.merchant === "Cajero" ? Object.assign({}, e, o) : e) })) };
};
const partida = (cuentas, sobres) => Object.assign(conCuentas(cuentas.concat(sobres || [sobre("zz", "Efectivo", 100)])), { settings: { expenseBanks: [] }, _netoUnaCuenta: true });
const diariaTR = (x) => banco("tr", "trade_republic", 1000, "diario", x), recibosSB = (x) => banco("sb", "sabadell", 1000, "fijos", x);
const IBAN = { bankIban: "IBAN-FICTICIO" };

for (const [caso, cuenta, antes, con50, con30] of [
  ["gasto diario a mano", diariaTR(), "tr:1000", "tr:950", "tr:970"],
  ["gasto diario con IBAN", diariaTR(IBAN), "tr:1000", "tr:950", "tr:970"],
  ["recibos a mano", recibosSB(), "sb:1000", "sb:950", "sb:970"],
  ["recibos con IBAN: el banco no se toca", recibosSB(IBAN), "sb:1000", "sb:1000", "sb:1000"],
]) {
  t("saque, " + caso + ": borrarlo lo devuelve, deshacer lo repone, y repetirlo no mueve nada más", () => {
    const a = app(partida([cuenta])); a.saca(cuenta.ent, 50);
    assert.deepEqual(a.ve(), [con50, "zz:150"]);
    const e = a.saque(), g = a.borra(e);
    assert.deepEqual(a.ve(), [antes, "zz:100"]);
    a.borra(e); assert.deepEqual(a.ve(), [antes, "zz:100"], "borrar dos veces");
    g.deshace(); assert.deepEqual(a.ve(), [con50, "zz:150"]);
    g.deshace(); a.set((x) => Object.assign({}, x, { expenses: x.expenses.slice() }));
    assert.deepEqual(a.ve(), [con50, "zz:150"], "deshacer dos veces");
  });
  t("saque, " + caso + ": corregir 50 a 30, volver a 50 y borrar", () => {
    const a = app(partida([cuenta])); a.saca(cuenta.ent, 50);
    a.edita({ amount: "30" }); assert.deepEqual(a.ve(), [con30, "zz:130"]);
    a.edita({ merchant: "Cajero", amount: "50" }); assert.deepEqual(a.ve(), [con50, "zz:150"]);
    a.edita({ amount: "30" }); a.borra(); assert.deepEqual(a.ve(), [antes, "zz:100"]);
  });
}

t("saque de antes, sin apuntar en el sobre: borrarlo o corregirlo no toca el sobre", () => {
  const viejo = () => { const s = limpio(ctx.applySaqueCajero(partida([diariaTR()]), "trade_republic", 50)); s.accounts.forEach((a) => { delete a.saques; }); return app(s); };
  const a = viejo(); a.borra(); assert.deepEqual(a.ve(), ["tr:1000", "zz:150"]);
  const b = viejo(); b.edita({ amount: "30" }); assert.deepEqual(b.ve(), ["tr:970", "zz:150"]);
});

t("saque con dos sobres: vuelve al que subió, y si ya no está no se toca el otro", () => {
  const s = partida([recibosSB()], [sobre("a", "Cartera", 20), sobre("b", "Hucha", 30)]);
  const a = app(s); a.saca("sabadell", 50, "b"); a.borra();
  assert.deepEqual(a.ve(), ["a:20", "b:30", "sb:1000"]);
  const b = app(s); b.saca("sabadell", 50, "b");
  b.set((x) => ctx.removeEfectivoAccount(x, "b")); b.borra();
  assert.deepEqual(b.ve(), ["a:20", "sb:1000"]);
});

t("saque borrado o corregido en el otro móvil: se mueve una vez, llegue antes la fila o el estado", () => {
  for (const [toca, sale] of [[(m) => m.borra(), ["tr:1000", "zz:100"]], [(m) => m.edita({ amount: "30" }), ["tr:970", "zz:130"]]]) for (const filaAntes of [true, false]) {
    const uno = app(partida([diariaTR()])); uno.saca("trade_republic", 50);
    const base = limpio(uno.caja.s), nube = (s) => { const n = limpio(s); delete n._stateSync; return n; };
    const otro = app(Object.assign(limpio(base), { _stateSync: ctx.estadoSyncPull(null, nube(base), "u")._stateSync }));
    toca(uno);
    const fila = () => otro.set((x) => Object.assign({}, x, { expenses: limpio(uno.caja.s.expenses), deleted: limpio(uno.caja.s.deleted), deletedAt: limpio(uno.caja.s.deletedAt) }), false);
    const estado = () => otro.set((x) => { const r = ctx.estadoSyncPull(x, nube(uno.caja.s), "u", "r", true, true); return Object.assign({}, x, r.fusion ? r.fusion.estado : {}, { expenses: x.expenses, _stateSync: r._stateSync }); }, false);
    if (filaAntes) { fila(); assert.deepEqual(otro.ve(), sale); }
    estado(); fila(); estado();
    assert.deepEqual(otro.ve(), sale);
  }
});

t("una lista a medias, sin constancia del borrado, no baja el sobre", () => {
  const a = app(partida([recibosSB()])); a.saca("sabadell", 50);
  const filas = a.caja.s.expenses;
  a.set((x) => Object.assign({}, x, { expenses: [] })); assert.deepEqual(a.ve(), ["sb:950", "zz:150"]);
  a.set((x) => Object.assign({}, x, { expenses: filas })); assert.deepEqual(a.ve(), ["sb:950", "zz:150"]);
});

t("cambiar el banco del saque: lo paga el nuevo y el sobre no se mueve", () => {
  const a = app(partida([diariaTR(), recibosSB()])); a.saca("trade_republic", 50);
  a.pon({ ent: "sabadell" }); assert.deepEqual(a.ve(), ["sb:950", "tr:1000", "zz:150"]);
  a.pon({ ent: "trade_republic" }); assert.deepEqual(a.ve(), ["sb:1000", "tr:950", "zz:150"]);
  a.borra().deshace(); assert.deepEqual(a.ve(), ["sb:1000", "tr:950", "zz:150"]);
  a.pon({ ent: "sabadell" }); a.borra(); assert.deepEqual(a.ve(), ["sb:1000", "tr:1000", "zz:100"]);
});

t("pasar el saque al mes anterior no lo deja sin pagar", () => {
  const a = app(partida([diariaTR()])); a.saca("trade_republic", 50);
  a.pon({ date: haceMeses(1).toISOString() }); assert.deepEqual(a.ve(), ["tr:950", "zz:150"]);
  a.borra(); assert.deepEqual(a.ve(), ["tr:1000", "zz:100"]);
});

/* CON LA APP ABIERTA DESDE DICIEMBRE (26/12/2026). El 2 de enero el mes aún no se ha cerrado: el saque del 31 ya no se
   pinta, pero lo restará el cierre. Se daba por cerrado y borrarlo dejaba 1.000/150: 50 de más, para siempre. */
const enFecha = (iso, fn) => { const D = ctx.Date, ms = Date.parse(iso); try { ctx.Date = class extends D { constructor(...a) { super(...(a.length ? a : [ms])); } static now() { return ms; } }; return fn(); } finally { ctx.Date = D; } };
const DIC = "2026-12-31T11:00:00Z", ENE = "2027-01-02T11:00:00Z", FEB = "2027-02-03T11:00:00Z";
const abreApp = (a) => a.set((s) => ctx.reconcileTR(limpio(s)), false);
for (const [rol, cuenta] of [["diaria", diariaTR()], ["ambos", banco("tr", "trade_republic", 1000, "ambos")]]) for (const [caso, toca, sale] of [
  ["borrarlo", (a) => a.borra(), ["sb:1000", "tr:1000", "zz:100"]],
  ["borrarlo y deshacer", (a) => a.borra().deshace(), ["sb:1000", "tr:950", "zz:150"]],
  ["corregirlo a 80", (a) => a.edita({ amount: "80" }), ["sb:1000", "tr:920", "zz:180"]],
  ["corregirlo a 30 y borrarlo", (a) => { a.edita({ amount: "30" }); a.borra(); }, ["sb:1000", "tr:1000", "zz:100"]],
  ["pasarlo al día 28", (a) => a.edita({ date: "2026-12-28" }), ["sb:1000", "tr:950", "zz:150"]],
  ["pasarlo a enero", (a) => a.edita({ date: "2027-01-01" }), ["sb:1000", "tr:950", "zz:150"]],
  ["pasarlo a noviembre, ya cerrado", (a) => a.edita({ date: "2026-11-20" }), ["sb:1000", "tr:950", "zz:150"]],
  ["cambiarlo de banco", (a) => a.pon({ ent: "sabadell" }), ["sb:950", "tr:1000", "zz:150"]],
  ["cambiarlo de banco y borrarlo", (a) => { a.pon({ ent: "sabadell" }); a.borra(); }, ["sb:1000", "tr:1000", "zz:100"]],
]) t("saque de diciembre con la app abierta en enero, " + rol + ": " + caso + " deja las cuentas justas", () => {
  const a = app(Object.assign(partida([cuenta, recibosSB()]), { trAnchor: "2026-12" }));
  enFecha(DIC, () => a.saca("trade_republic", 50));
  enFecha(ENE, () => { toca(a); abreApp(a); assert.deepEqual(a.ve(), sale); });
  enFecha(FEB, () => { abreApp(a); assert.deepEqual(a.ve(), sale); });
});

t("pagado por la de recibos, pasado a la diaria y cerrado ahí: devolverlo a la de recibos no lo cobra otra vez", () => {
  const a = app(Object.assign(partida([diariaTR(), recibosSB()]), { trAnchor: "2026-12" })), sale = ["sb:1000", "tr:950", "zz:150"];
  enFecha(DIC, () => { a.saca("sabadell", 50); a.pon({ ent: "trade_republic" }); assert.deepEqual(a.ve(), sale); });
  enFecha(ENE, () => {
    abreApp(a); a.pon({ ent: "sabadell" }); assert.deepEqual(a.ve(), sale, "devuelto");
    a.edita({ amount: "80" }); assert.deepEqual(a.ve(), sale, "corregido");
    a.borra().deshace(); assert.deepEqual(a.ve(), sale, "deshecho"); a.borra(); assert.deepEqual(a.ve(), sale, "borrado");
  });
});
t("cerrado en la diaria, pasado a enero y devuelto a la de recibos: tampoco lo cobra otra vez", () => {
  const a = app(Object.assign(partida([diariaTR(), recibosSB()]), { trAnchor: "2026-12" }));
  enFecha(DIC, () => { a.saca("sabadell", 50); a.pon({ ent: "trade_republic" }); });
  enFecha(ENE, () => { abreApp(a); a.edita({ date: "2027-01-01" }); a.pon({ ent: "sabadell" }); assert.deepEqual(a.ve(), ["sb:1000", "tr:950", "zz:150"]); });
});
t("con el mes abierto, el saque que vuelve a la de recibos lo paga ella, esté el sobre antes o después", () => {
  for (const alReves of [false, true]) {
    const s = partida([diariaTR(), recibosSB()]); if (alReves) s.accounts.reverse();
    const a = app(s); a.saca("sabadell", 50); a.pon({ ent: "trade_republic" }); a.pon({ ent: "sabadell" });
    assert.deepEqual(a.ve(), ["sb:950", "tr:1000", "zz:150"]); a.borra(); assert.deepEqual(a.ve(), ["sb:1000", "tr:1000", "zz:100"]);
  }
});
t("el que ya se había cobrado dos veces por esto se cura al borrarlo", () => {
  const y = { v: 50, k: "", ent: "sabadell", d: "2026-12-30T11:00:00.000Z" }, e = ctx.saqueFila("x", y); y.k = ctx.expenseDeletionKey(e);
  const a = app(Object.assign(partida([banco("tr", "trade_republic", 950, "diario"), Object.assign(recibosSB(), { value: 950, saques: { x: y } })], [Object.assign(sobre("zz", "Efectivo", 150), { saques: { x: Object.assign({ q: 1 }, y) } })]), { trAnchor: "2027-01", expenses: [e] }));
  enFecha(ENE, () => { a.borra(); assert.deepEqual(a.ve(), ["sb:1000", "tr:950", "zz:150"]); });
});

t("con el mes del saque ya cerrado en la diaria, borrarlo no quita dinero: el banco no lo devuelve y el sobre tampoco baja", () => {
  const p = haceMeses(1), s = ctx.applySaqueCajero(partida([diariaTR()]), "trade_republic", 50);
  s.expenses[0].date = p.toISOString(); s.accounts.forEach((a) => { if (a.saques) Object.values(a.saques)[0].d = s.expenses[0].date; });
  s.trAnchor = p.getFullYear() + "-" + String(p.getMonth() + 1).padStart(2, "0");
  const a = app(ctx.reconcileTR(limpio(s))); assert.deepEqual(a.ve(), ["tr:950", "zz:150"]);
  a.borra().deshace(); assert.deepEqual(a.ve(), ["tr:950", "zz:150"]);
  a.borra(); assert.deepEqual(a.ve(), ["tr:950", "zz:150"]);
});

/* EL SAQUE BORRADO EN EL OTRO MÓVIL SE VA TAMBIÉN DE ESTE (25/12/2026). La unión de gastos solo suma: la fila
   borrada en B seguía en la lista de A, el banco la seguía restando y el sobre bajaba: 950/100, 50 menos. Aquí hay
   dos móviles y una nube, con la fusión, la unión y la lectura de la app; la tabla solo la cambia lo que toca él. */
const dosMoviles = (cuentas, { sinSaques, sobres, mes, viejo } = {}) => {
  const nube = { estado: null, filas: new Map(), n: 0 };
  const sube = (m) => { nube.estado = limpio(ctx.slimForCloud(m.caja.s)); m.caja.s = ctx.estadoSyncAck(m.caja.s, "u", limpio(m.caja.s), (m.caja.s._stateSync || {}).revision, "r" + ++nube.n); };
  const hace = (m, fn) => {
    const antes = new Map(m.caja.s.expenses.map((e) => [e.id, JSON.stringify(e)])), r = fn(m), ahora = new Map(m.caja.s.expenses.map((e) => [e.id, e]));
    antes.forEach((_, id) => { if (!ahora.has(id)) nube.filas.delete(id); });
    ahora.forEach((e, id) => { if (antes.get(id) !== JSON.stringify(e)) nube.filas.set(id, limpio(e)); });
    return r;
  };
  const bajaEstado = (m) => m.set((prev) => {
    const c = limpio(nube.estado), nuevo = (prev._savedAt || 0) > (c._savedAt || 0);
    const lista = ctx.mergeExpenses(prev.expenses, c.expenses || [], ctx.expenseDeletedSet({ deleted: (c.deleted || []).concat(prev.deleted || []) })).list;
    const r = ctx.estadoSyncPull(prev, c, "u", "r" + nube.n, true, nuevo), out = nuevo ? Object.assign({}, prev) : Object.assign({}, prev, c);
    if (r.fusion) r.fusion.claves.forEach((k) => { if (k in r.fusion.estado) out[k] = r.fusion.estado[k]; else delete out[k]; });
    const s = Object.assign(out, { expenses: lista, _stateSync: r._stateSync }, ctx.lapidasUnion(prev, c));
    return ctx.reconcileTR(viejo && m === B ? s : ctx.saquesAlDia(s, prev));
  }, false);
  const bajaFilas = (m) => m.set((prev) => {
    const del = ctx.expenseDeletedSet(prev), todas = limpio([...nube.filas.values()]), entra = todas.filter((e) => !ctx.expenseIsTombstoned(e, del));
    const k = ctx.keepCategoryChoices(prev.expenses, entra, Date.now()), r = ctx.mergeExpensesFromCloud(k.prev, k.incoming, Date.now(), del, undefined, todas);
    return r.changed ? Object.assign({}, prev, { expenses: r.list }) : prev;
  }, false);
  const baja = (m) => { bajaEstado(m); bajaFilas(m); };
  const s0 = partida(cuentas, sobres), A = app(s0);
  if (mes) s0.trAnchor = mes;
  nube.estado = limpio(ctx.slimForCloud(s0));
  A.caja.s = Object.assign({}, s0, { _stateSync: ctx.estadoSyncPull(null, limpio(nube.estado), "u", "r0")._stateSync });
  const B = app(limpio(A.caja.s), sinSaques);
  const quieto = (txt) => { for (let i = 0; i < 3; i++) for (const m of [A, B]) {
    const a = JSON.stringify([m.caja.s.accounts, m.caja.s.expenses]), filas = JSON.stringify([...nube.filas]);
    baja(m); sube(m);
    assert.equal(JSON.stringify([m.caja.s.accounts, m.caja.s.expenses]), a, txt + ": la vuelta " + (i + 1) + " mueve algo");
    assert.equal(JSON.stringify([...nube.filas]), filas);
  } };
  return { A, B, nube, hace, sube, baja, bajaEstado, bajaFilas, quieto };
};
const TR = "trade_republic", otroGasto = () => ({ id: "compra", date: new Date().toISOString(), merchant: "Cajero", amount: 50, category: "otros", source: "manual", ent: TR });

for (const [caso, cuenta, antes, con50, con30] of [
  ["gasto diario a mano", diariaTR(), "tr:1000", "tr:950", "tr:970"],
  ["gasto diario con IBAN", diariaTR(IBAN), "tr:1000", "tr:950", "tr:970"],
  ["recibos a mano", recibosSB(), "sb:1000", "sb:950", "sb:970"],
  ["recibos con IBAN", recibosSB(IBAN), "sb:1000", "sb:1000", "sb:1000"],
]) for (const sinSaques of [false, true]) t("dos móviles, " + caso + (sinSaques ? ", el otro sin actualizar" : "") + ": borrar, deshacer, volver a borrar y corregir", () => {
  const d = dosMoviles([cuenta], { sinSaques }), { A, B } = d;
  const reparte = () => { d.sube(B); d.baja(A); d.sube(A); d.baja(B); };
  d.hace(A, (m) => m.saca(cuenta.ent, 50)); d.sube(A); d.baja(B);
  assert.deepEqual([A.ve(), B.ve()], [[con50, "zz:150"], [con50, "zz:150"]]);
  const e = B.saque();
  let g = d.hace(B, (m) => m.borra()); reparte();
  assert.deepEqual([A.ve(), B.ve()], [[antes, "zz:100"], [antes, "zz:100"]], "borrado");
  assert.equal(A.saque(), undefined); assert.equal(A.caja.s.borradosPend, undefined, "en este no se borra nada en la nube");
  d.quieto("borrado");
  d.hace(B, () => g.deshace()); reparte();
  assert.deepEqual([A.ve(), B.ve()], [[con50, "zz:150"], [con50, "zz:150"]], "deshecho");
  assert.equal(A.saque().id, e.id); d.quieto("deshecho");
  d.hace(B, (m) => m.edita({ amount: "30" })); reparte();
  assert.deepEqual([A.ve(), B.ve()], [[con30, "zz:130"], [con30, "zz:130"]], "corregido"); d.quieto("corregido");
  d.hace(B, (m) => m.borra()); reparte();
  assert.deepEqual([A.ve(), B.ve()], [[antes, "zz:100"], [antes, "zz:100"]], "corregido y borrado"); d.quieto("corregido y borrado");
});

t("dos móviles: en ningún paso de la lectura falta dinero, y la tabla leída antes de tiempo no trae el saque de vuelta", () => {
  const d = dosMoviles([diariaTR()]), { A, B } = d;
  d.hace(A, (m) => m.saca(TR, 50)); d.sube(A); d.baja(B);
  const vieja = new Map(d.nube.filas), g = d.hace(B, (m) => m.borra()), sin = d.nube.filas;
  d.bajaFilas(A); assert.deepEqual(A.ve(), ["tr:950", "zz:150"], "aún no sabe del borrado");
  d.sube(B); d.bajaEstado(A); assert.deepEqual(A.ve(), ["tr:1000", "zz:100"], "con el estado, antes de la tabla");
  d.nube.filas = vieja; d.bajaFilas(A); assert.deepEqual(A.ve(), ["tr:1000", "zz:100"], "el DELETE aún no había llegado");
  d.nube.filas = sin; d.hace(B, () => g.deshace());
  d.bajaFilas(A); assert.deepEqual(A.ve(), ["tr:1000", "zz:100"], "la fila vuelve antes que el estado");
  d.sube(B); d.baja(A); assert.deepEqual(A.ve(), ["tr:950", "zz:150"]);
});

t("dos móviles: de dos saques iguales el mismo día se va solo el borrado, y otro gasto igual se queda", () => {
  const d = dosMoviles([diariaTR()]), { A, B } = d;
  d.hace(A, (m) => { m.saca(TR, 50); m.saca(TR, 50); m.set((x) => Object.assign({}, x, { expenses: [otroGasto()].concat(x.expenses) })); });
  d.sube(A); d.baja(B);
  assert.deepEqual(A.ve(), ["tr:850", "zz:200"]);
  const ids = A.caja.s.expenses.map((e) => e.id), fuera = Object.keys(A.caja.s.accounts.find((a) => a.id === "zz").saques)[0];
  d.hace(B, (m) => m.borra(m.caja.s.expenses.find((e) => e.id === fuera))); d.sube(B); d.baja(A); d.sube(A); d.baja(B);
  assert.deepEqual([A.ve(), B.ve()], [["tr:900", "zz:150"], ["tr:900", "zz:150"]]);
  assert.deepEqual(limpio(A.caja.s.expenses.map((e) => e.id)).sort(), limpio(ids).filter((i) => i !== fuera).sort());
  d.quieto("dos iguales");
});

/* Pasarlo al mes anterior en el otro móvil (revisión de Grok, 25/12/2026): el estado baja con la lápida de la fila
   vieja y sin la nueva. Se devolvía como un borrado y, al llegar la fila, el apunte ya no restaba en este mes y nadie
   lo pagaba: 1.000/150, 50 de más para siempre. */
for (const [caso, cuentas, antes, con50] of [
  ["diaria a mano", [diariaTR()], "tr:1000", "tr:950"],
  ["recibos a mano", [recibosSB()], "sb:1000", "sb:950"],
  ["diaria con IBAN", [diariaTR(IBAN)], "tr:1000", null],
]) for (const sinSaques of [false, true]) for (const filasAntes of [false, true]) t("dos móviles, " + caso + (sinSaques ? ", el otro sin actualizar" : "") + ": pasado al mes anterior, " + (filasAntes ? "la tabla baja antes" : "el estado baja antes"), () => {
  const d = dosMoviles(cuentas, { sinSaques }), { A, B } = d;
  d.hace(A, (m) => m.saca(cuentas[0].ent, 50)); d.sube(A); d.baja(B);
  d.hace(B, (m) => m.edita({ date: haceMeses(1).toISOString() })); d.sube(B);
  if (filasAntes) d.bajaFilas(A);
  d.baja(A); d.sube(A); d.baja(B); d.sube(B);
  assert.deepEqual(A.ve(), B.ve()); assert.equal(A.ve()[1], "zz:150");
  // Con IBAN lo pone el banco en su próxima lectura: aquí solo se pide que no dependa del orden.
  if (con50) assert.equal(A.ve()[0], con50); else assert.equal(A.ve()[0], antes);
  d.quieto("mes anterior");
  d.hace(A, (m) => m.borra()); d.sube(A); d.baja(B); d.sube(B); d.baja(A);
  if (con50) { assert.deepEqual([A.ve(), B.ve()], [[antes, "zz:100"], [antes, "zz:100"]], "y borrado después"); d.quieto("borrado después"); }
});

t("dos móviles, mes ya cerrado: borrarlo en el otro no mueve ni el banco ni el sobre", () => {
  for (const sinSaques of [false, true]) {
    const p = haceMeses(1), d = dosMoviles([diariaTR()], { sinSaques, mes: p.getFullYear() + "-" + String(p.getMonth() + 1).padStart(2, "0") }), { A, B } = d;
    // Sacado el mes pasado, con la app sin abrir desde entonces: se fecha a mano, que corregirlo es otro caso.
    d.hace(A, (m) => { m.saca(TR, 50); const e = m.saque(); e.date = p.toISOString(); const y = m.caja.s.accounts.find((a) => a.id === "zz").saques[e.id]; y.d = e.date; y.k = ctx.expenseDeletionKey(e); });
    A.set((x) => ctx.reconcileTR(limpio(x))); d.sube(A); d.baja(B);
    assert.deepEqual([A.ve(), B.ve()], [["tr:950", "zz:150"], ["tr:950", "zz:150"]]);
    const g = d.hace(B, (m) => m.borra()); d.sube(B); d.baja(A); d.sube(A); d.baja(B);
    assert.deepEqual([A.ve(), B.ve()], [["tr:950", "zz:150"], ["tr:950", "zz:150"]], "borrado");
    d.quieto("cerrado y borrado");
    d.hace(B, () => g.deshace()); d.sube(B); d.baja(A); d.sube(A); d.baja(B);
    assert.deepEqual([A.ve(), B.ve()], [["tr:950", "zz:150"], ["tr:950", "zz:150"]], "deshecho");
  }
});

/* Uno lo borra o lo corrige el último día y el otro abre ya en el mes nuevo: cierra con el saque dentro del saldo y
   luego baja el sobre del primero, que ya lo había devuelto. Eran 950/100. Con la app abierta de un mes a otro el
   cierre va en la misma lectura, y ahí el saque ya no debe contar. */
for (const [caso, toca, cerrado, abierto] of [
  ["borrado", (m) => m.borra(), ["tr:950", "zz:150"], ["tr:1000", "zz:100"]],
  ["corregido a 30", (m) => m.edita({ amount: "30" }), ["tr:950", "zz:150"], ["tr:970", "zz:130"]],
]) for (const antesDeBajar of [true, false]) for (const primeroA of [true, false]) t("dos móviles, " + caso + " antes de acabar el mes y el otro " + (antesDeBajar ? "lo cierra sin saberlo" : "lo cierra al leerlo") + (primeroA ? ", y sube antes" : ""), () => {
  if (primeroA && !antesDeBajar) return;
  const p = haceMeses(1), d = dosMoviles([diariaTR()]), { A, B } = d;
  d.hace(A, (m) => m.saca(TR, 50)); d.sube(A); d.baja(B);
  d.hace(B, toca);
  // Todo eso pasó el mes pasado: se atrasa la fecha en los dos y en la nube, en cada sitio donde va escrita.
  const hoy = A.saque().date, atrasa = (x) => JSON.parse(JSON.stringify(x).split(hoy.slice(0, 10)).join(p.toISOString().slice(0, 10)));
  const mes = p.getFullYear() + "-" + String(p.getMonth() + 1).padStart(2, "0");
  for (const m of [A, B]) { m.caja.s = atrasa(m.caja.s); m.caja.s.trAnchor = mes; m.caja.s._stateSync.base.trAnchor = mes; }
  d.nube.estado = atrasa(d.nube.estado); d.nube.estado.trAnchor = mes; d.nube.filas = new Map(atrasa([...d.nube.filas]));
  if (antesDeBajar) { A.set((x) => ctx.reconcileTR(limpio(x))); assert.deepEqual(A.ve(), ["tr:950", "zz:150"]); }
  if (primeroA) { d.sube(A); d.baja(B); }
  d.sube(B); d.baja(A); d.sube(A); d.baja(B); d.sube(B);
  // Si B lee la nube ya cerrada, sabe que lo suyo fue antes y devuelve la diferencia: nunca salió del banco (27/12/2026).
  const sale = antesDeBajar && !primeroA ? cerrado : abierto;
  assert.deepEqual([A.ve(), B.ve()], [sale, sale]);
  d.quieto(caso);
});

/* EL MES CAMBIA CON UN MÓVIL SIN PONERSE AL DÍA (27/12/2026). Las cuentas bajan antes que la lista y el mes se cierra ahí:
   el saque del otro móvil quedaba fuera del cierre, 1.000/150 para siempre. Con «viejo», el otro lleva la versión
   publicada, que no ajusta nada al leer. */
const NOCHE = "2026-12-31T18:00:00Z", dosTR = [diariaTR(), recibosSB()], justo = ["sb:1000", "tr:950", "zz:150"], nada = ["sb:1000", "tr:1000", "zz:100"];
const alCambiarDeMes = (nombre, sale, dic, ene, op) => t("dos móviles, " + nombre, () => {
  const d = enFecha(DIC, () => { const x = dosMoviles(dosTR, Object.assign({ mes: "2026-12" }, op)); dic(x); return x; }), { A, B } = d;
  enFecha(ENE, () => {
    ene(d); if (op && op.ya) assert.deepEqual(op.ya(d).ve(), sale, "nada más leer");
    for (let i = 0; i < 2; i++) for (const m of [A, B]) { abreApp(m); d.baja(m); d.sube(m); }
    assert.deepEqual([A.ve(), B.ve()], [sale, sale]); d.quieto(nombre);
  });
  enFecha(FEB, () => { for (const m of [A, B]) { abreApp(m); d.baja(m); d.sube(m); } assert.deepEqual([A.ve(), B.ve()], [sale, sale], "en febrero"); });
});
const sacaA = (d) => { d.hace(d.A, (m) => m.saca(TR, 50)); }, sacaYsube = (d) => { sacaA(d); d.sube(d.A); }, losDos = (d) => { sacaYsube(d); d.baja(d.B); d.sube(d.B); d.baja(d.A); };
alCambiarDeMes("el otro lee el saque ya en enero", justo, sacaYsube, (d) => { d.baja(d.B); }, { ya: (d) => d.B });
alCambiarDeMes("el otro cerró diciembre antes de leer el saque", justo, sacaYsube, (d) => { abreApp(d.B); d.baja(d.B); }, { ya: (d) => d.B });
alCambiarDeMes("el saque sin subir, y el otro cierra y sube", justo, sacaA, (d) => { abreApp(d.B); d.sube(d.B); d.baja(d.A); d.sube(d.A); });
alCambiarDeMes("corregido a 80 sin subir, y el otro cierra y sube", ["sb:1000", "tr:920", "zz:180"], (d) => { losDos(d); d.hace(d.A, (m) => m.edita({ amount: "80" })); },
  (d) => { abreApp(d.B); d.sube(d.B); d.baja(d.A); d.sube(d.A); });
alCambiarDeMes("borrado en enero con diciembre abierto en los dos", nada, losDos, (d) => { d.hace(d.A, (m) => m.borra()); d.sube(d.A); d.baja(d.B); d.sube(d.B); });
alCambiarDeMes("borrado en enero sin subir, y el otro cierra y sube", nada, losDos, (d) => { d.hace(d.A, (m) => m.borra()); abreApp(d.B); d.sube(d.B); d.baja(d.A); d.sube(d.A); });
alCambiarDeMes("el banco cambiado en enero en el otro", ["sb:950", "tr:1000", "zz:150"], losDos, (d) => { d.hace(d.A, (m) => m.pon({ ent: "sabadell" })); d.sube(d.A); d.baja(d.B); d.sube(d.B); });
alCambiarDeMes("el otro sin actualizar lee el saque ya en enero", justo, sacaYsube, (d) => { d.baja(d.B); d.sube(d.B); d.baja(d.A); d.sube(d.A); }, { sinSaques: true, viejo: true });
alCambiarDeMes("el otro, sin actualizar, lo borra en enero antes de cerrar", nada, losDos, (d) => { d.hace(d.B, (m) => m.borra()); abreApp(d.A); abreApp(d.B); d.sube(d.B); d.baja(d.A); d.sube(d.A); }, { sinSaques: true, viejo: true });

t("dos móviles, el banco cambiado aquí sin subir no lo deshace otro saque que llega del otro", () => {
  enFecha(DIC, () => {
    const d = dosMoviles(dosTR, { mes: "2026-12" }), { A, B } = d; losDos(d);
    d.hace(B, (m) => m.pon({ ent: "sabadell" })); d.hace(A, (m) => m.saca(TR, 20)); d.sube(A); d.bajaEstado(B);
    assert.equal(B.caja.s.expenses.find((e) => e.amount === 50).ent, "sabadell");
  });
});

/* Cada condición de lo de arriba, suelta: lo que baja (`llega`) sobre lo que había aquí (`habia`), el 2 de enero. */
const saqueDe = (o) => { const e = ctx.saqueFila("x", Object.assign({ v: 50, d: "2026-12-30T11:00:00.000Z", ent: TR }, o)); return Object.assign({ v: e.amount, k: ctx.expenseDeletionKey(e), ent: e.ent, d: e.date }, o); };
const estadoCon = (ancla, tr, zz, ySobre, yBanco, x) => Object.assign(partida([banco("tr", TR, tr, "diario", yBanco ? { saques: { x: yBanco } } : {})], [Object.assign(sobre("zz", "Efectivo", zz), ySobre ? { saques: { x: ySobre } } : {})]), { trAnchor: ancla, deleted: [] }, x);
const alLeer = (habia, llega) => enFecha(ENE, () => { const s = ctx.saquesAlDia(llega, habia); return [valores(s).join(" "), s.expenses.length]; });
const IB = (s) => { s.accounts.forEach((a) => { if (a.id === "tr") a.bankIban = IBAN.bankIban; }); return s; };
t("mes cerrado aquí y el saque llega después: se resta una vez, y solo si falta", () => {
  const E = "2027-01", y = saqueDe(), no = ["tr:1000 zz:150", 0], habia = estadoCon(E, 1000, 100);
  assert.deepEqual(alLeer(habia, estadoCon(E, 1000, 150, y)), ["tr:950 zz:150", 0]);
  for (const [caso, h, l] of [
    ["ya lo pagó el otro", habia, estadoCon(E, 1000, 150, saqueDe({ q: 1 }))],
    ["borrado", habia, estadoCon(E, 1000, 150, y, null, { deleted: [y.k] })],
    ["con otra clave", habia, estadoCon(E, 1000, 150, saqueDe({ k: "otra" }))],
    ["ya apuntado en el banco", habia, estadoCon(E, 1000, 150, y, y)],
    ["con IBAN lo trae el banco", IB(estadoCon(E, 1000, 100)), IB(estadoCon(E, 1000, 150, y))],
    ["aquí ya se sabía", estadoCon(E, 1000, 150, y), estadoCon(E, 1000, 150, y)],
    ["de este mes, espera a su fila", habia, estadoCon(E, 1000, 150, saqueDe({ d: "2027-01-02T09:00:00.000Z" }))],
    ["aquí aún no se había cerrado", estadoCon("2026-12", 1000, 100), estadoCon(E, 1000, 150, y)],
  ]) if (caso !== "borrado") assert.deepEqual(alLeer(h, l), no, caso); else assert.equal(alLeer(h, l)[0].slice(0, 7), "tr:1000", caso);
  const D = "2026-12", aun = estadoCon(D, 1000, 100);
  assert.equal(alLeer(aun, estadoCon(D, 1000, 150, y))[1], 1, "sin cerrar, se escribe la fila");
  assert.equal(alLeer(aun, estadoCon(D, 1000, 150, y, null, { deleted: [y.k] }))[1], 0, "borrado, no vuelve");
});
t("lo cerró el otro sin el saque de aquí: se resta una vez, y solo si falta", () => {
  const D = "2026-12", E = "2027-01", y = saqueDe(), fila = { expenses: [ctx.saqueFila("x", y)] };
  const con = (s, nube) => Object.assign(s, { _stateSync: { base: nube } }), vio = estadoCon(D, 1000, 100), cerro = estadoCon(E, 1000, 100);
  const habia = con(estadoCon(D, 1000, 150, y, null, fila), vio), llega = (tr, ys) => estadoCon(E, tr, 150, ys || y, null, fila);
  assert.equal(alLeer(habia, con(llega(1000), cerro))[0], "tr:950 zz:150");
  // Aquí también se había cerrado ya, con el saque: el saldo que gana es el del otro, sin él.
  assert.equal(alLeer(con(estadoCon(E, 950, 150, y, null, fila), vio), con(llega(1000), cerro))[0], "tr:950 zz:150");
  for (const [caso, h, l, sale] of [
    ["el saldo no es el del otro", habia, con(llega(990), cerro), "tr:990 zz:150"],
    ["ya pagado", habia, con(llega(1000, saqueDe({ q: 1 })), cerro), "tr:1000 zz:150"],
    ["con IBAN lo trae el banco", IB(con(estadoCon(D, 1000, 150, y, null, fila), vio)), IB(con(llega(1000), IB(estadoCon(E, 1000, 100)))), "tr:1000 zz:150"],
    ["recién restado", con(estadoCon(E, 1000, 100), vio), con(estadoCon(E, 1000, 150, y), estadoCon(E, 950, 150, y)), "tr:950 zz:150"],
  ]) assert.equal(alLeer(h, l)[0], sale, caso);
});
t("un saque está sin cerrar entre `trAnchor` y el mes pasado", () => enFecha(ENE, () => {
  const s = estadoCon("2026-12", 1000, 100), de = (d, x) => Object.assign(ctx.saqueFila("x", { v: 50, d: d, ent: TR }), x);
  assert.equal(ctx.saqueSinCerrar(s, de("2026-12-30T11:00:00Z")), true);
  assert.equal(ctx.saqueSinCerrar(Object.assign({}, s, { trAnchor: undefined }), de("2026-12-30T11:00:00Z")), false);
  for (const e of [de("2026-11-30T11:00:00Z"), de("2027-01-01T11:00:00Z"), de("2026-12-30T11:00:00Z", { possibleDup: true })]) assert.equal(ctx.saqueSinCerrar(s, e), false);
}));

t("la lectura de la nube ajusta los saques antes de cerrar el mes", () => {
  assert.ok(fs.readFileSync(new URL("../src/modules/11-app-main.js", import.meta.url), "utf8").includes("reconcileTR(saquesAlDia(baseObj,prev))"));
});

t("sin ningún saque que mover, el mismo estado y la misma lista", () => {
  const a = app(partida([diariaTR()])); a.saca(TR, 50); a.saca(TR, 20);
  assert.equal(ctx.saquesAlDia(a.caja.s), a.caja.s);
  // La lápida de otro gasto, aunque su fila siga aquí, no es cosa del cajero.
  const e = otroGasto(), otro = Object.assign({}, a.caja.s, { expenses: [e].concat(a.caja.s.expenses) });
  const s = Object.assign({}, otro, ctx.lapidaPon(otro, ctx.expenseDeletionKey(e)));
  assert.equal(ctx.saquesAlDia(s), s);
  // Corregir un saque mueve cuentas, no la lista.
  const c = Object.assign({}, a.caja.s, { expenses: a.caja.s.expenses.map((x) => x.amount === 20 ? Object.assign({}, x, { amount: 10 }) : x) });
  assert.equal(ctx.saquesAlDia(c).expenses, c.expenses);
});

console.log("efectivo: OK");
