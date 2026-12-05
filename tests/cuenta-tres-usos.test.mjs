#!/usr/bin/env node
/** UNA CUENTA, TRES USOS (#754, 04/12/2026): «TRADE republic da el caso que puede hacer las 3 cosas
    inversiones, gastos y recibos». Antes «Para inversiones» excluía recibos y día a día.

    · Modelo: `role` sigue siendo el rol de DINERO; `invierte` es la marca aparte «también invierto».
    · Marcar inversiones en TR no le quita el gasto diario ni los recibos, ni mueve su saldo.
    · La última marcada no se apaga.
    · Migración: la «solo inversión» guardada antes conserva su marca al combinar. */
import assert from "node:assert/strict";
import { mock } from "node:test";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-15T12:00:00Z") });
const ctx = loadPureLogicFromFile();
function t(name, fn) {
  try { fn(); console.log("  ✓ " + name); }
  catch (e) { console.error("  ✗ " + name); throw e; }
}
console.log("cuenta-tres-usos");

function totalsDe(s) {
  const ins = ctx.insumosSaldoGasto(s);
  return { paidNetByBank: ins.paidNetByBank, spentByBank: ins.spentByBank, injTR: ins.injTR,
    roundupThisMonth: ins.roundup, monthlyInvestThisMonth: ins.monthlyInvest,
    curYear: ins.curYear, curMonth: ins.curMonth, today: ins.today };
}
function pintado(s, id) {
  const tt = totalsDe(s);
  const a = s.accounts.find((x) => x.id === id);
  return +ctx.saldoCuentaMostrada(a, { injTR: tt.injTR, spentByBank: tt.spentByBank, paidNetByBank: tt.paidNetByBank,
    roundup: tt.roundupThisMonth, monthlyInvest: tt.monthlyInvestThisMonth }).toFixed(2);
}
function estado() {
  return {
    accounts: [
      { id: "tr", ent: "trade_republic", name: "TR", value: 8130.6, role: "ambos", spendFrom: true },
      { id: "mi", ent: "myinvestor", name: "MyInvestor", value: 40.8, role: "inversion" },
    ],
    fixed: [{ id: "f1", name: "Móvil", amount: 20, day: 1, freq: "mes", account: "trade_republic" }],
    flows: [], oneoffs: [], debts: [], goals: [], investments: [], assets: [], settings: {},
    expenses: [{ id: "g1", date: "2026-12-10", amount: 4.5, category: "ocio", ent: "trade_republic", source: "manual:trade_republic" }],
  };
}
const usos = (a) => JSON.parse(JSON.stringify(ctx.accUsos(a)));

t("cada rol se lee como su combinación de usos", () => {
  assert.deepEqual(usos({ role: "fijos" }), { recibos: true, diario: false, inversion: false });
  assert.deepEqual(usos({ role: "diario" }), { recibos: false, diario: true, inversion: false });
  assert.deepEqual(usos({ role: "ambos", invierte: true }), { recibos: true, diario: true, inversion: true });
  assert.deepEqual(usos({ role: "inversion" }), { recibos: false, diario: false, inversion: true });
  assert.deepEqual(usos({ role: "extra" }), { recibos: false, diario: false, inversion: true });
  assert.deepEqual(usos({ spendFrom: true }), { recibos: false, diario: true, inversion: false });
});

t("TR marca las tres: sigue siendo de recibos y de gasto diario, y además invierte", () => {
  const s = estado();
  const antes = pintado(s, "tr");
  const u = ctx.alternaUso(ctx.accUsos(s.accounts[0]), "inversion");
  assert.equal(ctx.rolDeUsos(u), "ambos");               // el rol de dinero no cambia
  const n = ctx.conMarcaInvierte(s, "tr", u.inversion);
  const tr = n.accounts.find((a) => a.id === "tr");
  assert.equal(tr.invierte, true);
  assert.equal(ctx.accDaily(tr), true);
  assert.equal(ctx.accFixed(tr), true);
  assert.equal(ctx.accInvierte(tr), true);
  assert.equal(ctx.accInversion(tr), false);              // no es «solo inversión»: su gasto cuenta
  assert.equal(tr.spendFrom, true);
  assert.equal(tr.value, 8130.6);
  assert.equal(pintado(n, "tr"), antes);                  // el saldo no se mueve
  assert.deepEqual(usos(tr), { recibos: true, diario: true, inversion: true });
});

t("quitar inversiones de la combinación deja recibos y día a día como estaban", () => {
  const s = ctx.conMarcaInvierte(estado(), "tr", true);
  const u = ctx.alternaUso(ctx.accUsos(s.accounts[0]), "inversion");
  assert.equal(ctx.rolDeUsos(u), "ambos");
  const n = ctx.conMarcaInvierte(s, "tr", u.inversion);
  const tr = n.accounts.find((a) => a.id === "tr");
  assert.equal("invierte" in tr, false);
  assert.equal(ctx.accInvierte(tr), false);
  assert.equal(ctx.conMarcaInvierte(n, "tr", false), n);  // sin cambio, mismo objeto
});

t("la «solo inversión» suma recibos sin perder la inversión", () => {
  const s = ctx.migraUsosCuentas(estado());
  const mi = s.accounts.find((a) => a.id === "mi");
  const u = ctx.alternaUso(ctx.accUsos(mi), "recibos");
  assert.deepEqual(JSON.parse(JSON.stringify(u)), { recibos: true, diario: false, inversion: true });
  assert.equal(ctx.rolDeUsos(u), "fijos");
  let n = ctx.applyAccountRole(s, totalsDe(s), "mi", "fijos");
  n = ctx.conMarcaInvierte(n, "mi", u.inversion);
  const mi2 = n.accounts.find((a) => a.id === "mi");
  assert.equal(ctx.accFixed(mi2), true);
  assert.equal(ctx.accInversion(mi2), false);
  assert.equal(ctx.accInvierte(mi2), true);
  assert.equal(ctx.accDaily(n.accounts.find((a) => a.id === "tr")), true);   // TR sigue siendo la diaria
});

t("sin recibos ni día a día queda «solo inversión»; la última marcada no se apaga", () => {
  assert.equal(ctx.rolDeUsos({ recibos: false, diario: false, inversion: true }), "inversion");
  assert.equal(ctx.alternaUso({ recibos: false, diario: false, inversion: true }, "inversion"), null);
  assert.equal(ctx.alternaUso({ recibos: true, diario: false, inversion: false }, "recibos"), null);
  assert.equal(ctx.rolDeUsos(ctx.alternaUso({ recibos: true, diario: true, inversion: true }, "diario")), "fijos");
});

t("migración: lo marcado antes como inversión se conserva y es idempotente", () => {
  const s = estado();
  s.accounts.push({ id: "rv", ent: "revolut", name: "Revolut", value: 400, role: "extra" });
  const m = ctx.migraUsosCuentas(s);
  assert.equal(m.accounts.find((a) => a.id === "mi").invierte, true);
  assert.equal(m.accounts.find((a) => a.id === "rv").invierte, true);
  assert.equal(m.accounts.find((a) => a.id === "mi").role, "inversion");     // el rol de dinero no cambia
  assert.equal(m.accounts.find((a) => a.id === "tr"), s.accounts[0]);         // lo demás, intacto
  assert.equal("invierte" in m.accounts[0], false);
  assert.equal(ctx.migraUsosCuentas(m), m);                                   // segunda pasada: nada
  const sinInv = { accounts: [{ id: "x", role: "fijos" }] };
  assert.equal(ctx.migraUsosCuentas(sinInv), sinInv);
  assert.equal(ctx.migraUsosCuentas({}).accounts, undefined);
});

t("la marca no cambia qué cuenta para el gasto ni el banco de reserva", () => {
  const s = estado();
  const n = ctx.conMarcaInvierte(s, "tr", true);
  assert.deepEqual(JSON.parse(JSON.stringify(totalsDe(n).spentByBank)), JSON.parse(JSON.stringify(totalsDe(s).spentByBank)));
  assert.equal(ctx.apuntarBancoReserva(n), ctx.apuntarBancoReserva(s));
});
console.log("OK");
