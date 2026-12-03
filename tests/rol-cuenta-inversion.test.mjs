#!/usr/bin/env node
/** «PARA INVERSIONES», EL CUARTO USO DE UNA CUENTA (petición suya, 2/12/2026): «MyInvestor solo la
    utilizo para inversiones y Revolut también».

    Lo que no puede pasar, y pasaba con el rol sin más:
    · `applyAccountRole` trataba todo lo que no fuera «fijos» como diaria: le quitaba el gasto
      diario a TR y le ponía `spendFrom` a MyInvestor, así que sus compras pasaban a contar.
    · Una de inversión no lleva recibos: ni carga el neto del banco ni se ofrece para domiciliar.
    · Su saldo NO se mueve al marcarla y sigue en el líquido (es dinero suyo).

    ⚠ Siempre con un recibo domiciliado en el banco de inversión: sin él, una implementación que la
    tratara como de recibos pintaría lo mismo y el test pasaría por acierto. */
import assert from "node:assert/strict";
import { mock } from "node:test";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-15T12:00:00Z") });
const ctx = loadPureLogicFromFile();

function t(name, fn) {
  try { fn(); console.log("  ✓ " + name); }
  catch (e) { console.error("  ✗ " + name); throw e; }
}

console.log("rol-cuenta-inversion");

// Los insumos salen de `insumosSaldoGasto`, la misma función que usa `totals` (sin dobles).
function totalsDe(s) {
  const ins = ctx.insumosSaldoGasto(s);
  return {
    paidNetByBank: ins.paidNetByBank, spentByBank: ins.spentByBank, injTR: ins.injTR,
    roundupThisMonth: ins.roundup, monthlyInvestThisMonth: ins.monthlyInvest,
    curYear: ins.curYear, curMonth: ins.curMonth, today: ins.today,
  };
}
function pintado(s, id) {
  const tt = totalsDe(s);
  const a = (s.accounts || []).find((x) => x.id === id);
  return +ctx.saldoCuentaMostrada(a, {
    injTR: tt.injTR, spentByBank: tt.spentByBank, paidNetByBank: tt.paidNetByBank,
    roundup: tt.roundupThisMonth, monthlyInvest: tt.monthlyInvestThisMonth,
  }).toFixed(2);
}
function estado() {
  return {
    accounts: [
      { id: "tr", ent: "trade_republic", name: "TR", value: 900, role: "diario", spendFrom: true },
      { id: "mi", ent: "myinvestor", name: "MyInvestor", value: 2500, role: "fijos" },
      { id: "rv", ent: "revolut", name: "Revolut", value: 400, role: "fijos" },
    ],
    // 20 € domiciliados en MyInvestor con el día ya pasado: lo que haría saltar el neto.
    fixed: [{ id: "f1", name: "Comisión", amount: 20, day: 1, freq: "mes", account: "myinvestor" }],
    flows: [], oneoffs: [], expenses: [], debts: [], goals: [], investments: [], assets: [],
    settings: { expenseBanks: ["revolut"] },
  };
}
const gasto = (ent) => ({ id: "g-" + ent, date: "2026-12-10", amount: 30, category: "super", ent, source: "manual:" + ent });

t("marcar MyInvestor no le quita el gasto diario a TR ni le pone spendFrom", () => {
  const s = estado();
  const n = ctx.applyAccountRole(s, totalsDe(s), "mi", "inversion");
  const tr = n.accounts.find((a) => a.id === "tr"), mi = n.accounts.find((a) => a.id === "mi");
  assert.equal(ctx.accRole(tr), "diario");
  assert.equal(tr.spendFrom, true);
  assert.equal(ctx.accRole(mi), "inversion");
  assert.equal(mi.spendFrom, false);
  assert.equal(ctx.accDaily(mi), false);
  assert.equal(ctx.accFixed(mi), false);
  assert.equal(ctx.accInversion(mi), true);
});

t("el saldo pintado no se mueve al marcarla, y lo de TR tampoco", () => {
  const s = estado();
  const antesMi = pintado(s, "mi"), antesTr = pintado(s, "tr");
  const n = ctx.applyAccountRole(s, totalsDe(s), "mi", "inversion");
  assert.equal(pintado(n, "mi"), antesMi);
  assert.equal(pintado(n, "tr"), antesTr);
  // Y sin neto de recibos: lo pintado es su `value` tal cual.
  assert.equal(pintado(n, "mi"), n.accounts.find((a) => a.id === "mi").value);
});

t("no carga los recibos de su banco ni se cuenta como de recibos", () => {
  const s = estado();
  const n = ctx.applyAccountRole(s, totalsDe(s), "mi", "inversion");
  assert.equal(ctx.cuentaDelNetoDeBanco(n.accounts, "myinvestor"), null);
  assert.equal(totalsDe(n).paidNetByBank.myinvestor, undefined);
});

t("si era la diaria, deja de haber diaria y sus compras dejan de contar", () => {
  const s = estado();
  s.accounts[0] = Object.assign({}, s.accounts[0], { ent: "revolut", id: "rvd" });
  const n = ctx.applyAccountRole(s, totalsDe(s), "rvd", "inversion");
  assert.equal(n.accounts.some((a) => ctx.accDaily(a)), false);
  assert.equal(n.accounts.find((a) => a.id === "rvd").spendFrom, false);
  // Sin `expenseBanks` (lo quita la ficha, `pickRole`), Revolut no es banco de gasto diario.
  const sinLista = Object.assign({}, n, { settings: {} });
  assert.equal(ctx.expenseBankEnts(sinLista).length, 0);   // array de otro realm: deepEqual no casa
});

t("una compra en el banco de inversión no suma al día a día; en el diario sí", () => {
  const s = estado();
  const n = ctx.applyAccountRole(s, totalsDe(s), "mi", "inversion");
  assert.equal(ctx.expenseCountsCash(gasto("myinvestor"), n), false);
  assert.equal(ctx.expenseCountsCash(gasto("trade_republic"), n), true);
});

t("Apuntar no usa un banco de inversión como reserva", () => {
  const s = {
    accounts: [
      { id: "sb", ent: "sabadell", role: "fijos", value: 1000 },
      { id: "mi", ent: "myinvestor", role: "inversion", value: 2500 },
    ],
    settings: { widgetBank: "myinvestor", expenseBanks: ["sabadell", "myinvestor"] },
  };
  assert.equal(ctx.apuntarBancoReserva(s), null);
});

t("promocionar una cuenta de Open Banking como de inversión entra con el saldo del banco", () => {
  const s = estado();
  s.obAccounts = [{ key: "ob-rv2", ent: "myinvestor", value: 777.5, cur: "EUR", name: "Cuenta 2" }];
  const n = ctx.promoteObAccount(s, totalsDe(s), "ob-rv2", "inversion", "nueva");
  const a = n.accounts.find((x) => x.id === "nueva");
  assert.equal(ctx.accRole(a), "inversion");
  assert.equal(a.spendFrom, false);
  assert.equal(a.value, 777.5);
  // Y no le roba el neto a la de recibos del mismo banco ni le quita la diaria a TR.
  assert.equal(n.accounts.find((x) => x.id === "tr").spendFrom, true);
});

console.log("rol-cuenta-inversion: OK");
