#!/usr/bin/env node
import assert from "node:assert/strict";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const ctx = loadPureLogicFromFile();

function t(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); }
  catch (e) { console.error(`  ✗ ${name}`); throw e; }
}

console.log("onboarding");

t("buildEmpty: arranque vacío sin datos demo", () => {
  const s = ctx.buildEmpty();
  assert.equal(s.onboarded, false);
  assert.equal(s.setupHint, true);
  assert.equal(s.tourSeen, false);
  assert.equal((s.accounts || []).length, 0);
  assert.equal((s.debts || []).length, 0);
  assert.equal((s.investments || []).length, 0);
  assert.equal(s.budget, 0);
  assert.equal(s.monthStartNet, 0);
});

t("seedFlows: legacy sin onboarded se marca como ya onboarded", () => {
  const s = ctx.seedFlows({ accounts: [{ id: "x", ent: "sabadell", name: "Test", value: 100 }] });
  assert.equal(s.onboarded, true);
  assert.equal(s.tourSeen, true);
});

t("seedFlows: usuario nuevo conserva setupHint y tourSeen", () => {
  const s = ctx.seedFlows(ctx.buildEmpty());
  assert.equal(s.onboarded, false);
  assert.equal(s.setupHint, true);
  assert.equal(s.tourSeen, false);
});

t("bienvenida que no llegó: vuelve solo si sigue todo por estrenar", () => {
  const caja = {}, antes = ctx.localStorage;
  ctx.localStorage = { getItem: (k) => caja[k] ?? null, setItem: (k, v) => { caja[k] = v; }, removeItem: (k) => { delete caja[k]; } };
  const s = (x) => ({ ...ctx.buildEmpty(), onboarded: true, budget: 700, ...x });
  try {
    assert.equal(ctx.bienvenidaDebida(s()), false, "sin la marca, nunca");
    caja._bienvPend = "1";
    assert.equal(ctx.bienvenidaDebida(s()), true);
    assert.equal(ctx.bienvenidaDebida(s()), true, "mirar no la gasta");
    assert.equal(ctx.bienvenidaDebida(s({ monthStartNet: 0, history: [0], ahorroMes: null, budgetByMonth: { "2026-12": 700 } })), true, "lo que la app pone sola al entrar no cuenta como uso");
    for (const x of [{ expenses: [{ id: "g" }] }, { accounts: [{ id: "c" }] }, { obAccounts: [{ uid: "b" }] }, { fixed: [{ id: "f" }] }, { goals: [{ id: "m" }] }, { shared: [{ id: "h" }] }, { categoryBudgets: { ocio: 50 } }, { budget: 900 },
      { monthStartNet: 1200 }, { history: [0, 1200] }, { ahorroMes: 0 }, { ahorroMes: 150 }, { budgetByMonth: { "2026-11": 900, "2026-12": 700 } }, { _entra: "u1" }, { _historyOwner: "u1" }]) {
      caja._bienvPend = "1";
      assert.equal(ctx.bienvenidaDebida(s(x)), false, JSON.stringify(x));
      assert.equal(ctx.bienvenidaDebida(s()), false, "con algo hecho se borra: vaciarla después no la trae");
    }
  } finally { ctx.localStorage = antes; }
});

console.log("\nonboarding: OK");
