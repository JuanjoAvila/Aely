#!/usr/bin/env node
/**
 * #754 punto 3 (04/12/2026, petición del dueño): «lo del round up y saveback debería estar dentro de
 * inversiones no ahí donde está y teniendo en cuenta que no sólo sea TRADE republic porque hay otros
 * bancos que permiten una u otra o ambas cosas».
 *   · Cada cuenta guarda su propio Round up / Saveback (multiplicador, interruptor y destino), y el
 *     destino se elige entre las posiciones de ESE banco (el banco invierte en su casa).
 *   · Los datos viejos de Trade Republic siguen igual: mismos campos en la misma cuenta.
 *   · La tarjeta deja de ir suelta bajo «Tus inversiones»: va dentro de la ficha desplegada del bróker.
 * Nombres y cifras inventados.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const ctx = loadPureLogicFromFile();
let failed = 0;
function t(name, fn) {
  try { fn(); console.log("  ✓ " + name); }
  catch (e) { failed++; console.error("  ✗ " + name + "\n" + e.stack); }
}
console.log("recompensas-cualquier-banco");

function base() {
  return {
    accounts: [
      { id: "tr", ent: "trade_republic", role: "diario", spendFrom: true, value: 1000, roundup: 2, saveback: true, rewardInv: "ftse", savebackInv: "acwi" },
      { id: "rv", ent: "revolut", role: "fijos", value: 300, roundup: 1, rewardInv: "rv1" },
      { id: "mi", ent: "myinvestor", role: "inversion", value: 40 },
    ],
    investments: [
      { id: "ftse", ent: "trade_republic", name: "Fondo Uno", value: 1000 },
      { id: "acwi", ent: "trade_republic", name: "Fondo Dos", value: 500 },
      { id: "rv1", ent: "revolut", name: "Hucha Revolut", value: 200 },
      { id: "mi1", ent: "myinvestor", name: "Fondo Tres", value: 3000 },
    ],
    expenses: [], fixed: [], debts: [], oneoffs: [], flows: [], assets: [], goals: [],
  };
}

t("las posiciones elegibles son las del propio banco", () => {
  assert.deepEqual(ctx.posicionesRecompensa(base(), "revolut").map((i) => i.id), ["rv1"]);
  assert.deepEqual(ctx.posicionesRecompensa(base(), "myinvestor").map((i) => i.id), ["mi1"]);
  assert.deepEqual(ctx.posicionesTR(base()).map((i) => i.id), ["ftse", "acwi"]);
});

t("el destino se lee de la cuenta de ese banco; sin banco, Trade Republic como siempre", () => {
  const s = base();
  assert.equal(ctx.destinoRecompensa(s, "roundup", "revolut").id, "rv1");
  // Saveback sin destino propio: el de siempre (`rewardInv`).
  assert.equal(ctx.destinoRecompensa(s, "saveback", "revolut").id, "rv1");
  assert.equal(ctx.destinoRecompensa(s, "roundup").id, "ftse");
  assert.equal(ctx.destinoRecompensa(s, "saveback").id, "acwi");
  // Un destino de OTRO banco no vale.
  s.accounts[1].rewardInv = "ftse";
  assert.equal(ctx.destinoRecompensa(s, "roundup", "revolut"), null);
  assert.equal(ctx.destinoRecompensa(s, "roundup", "myinvestor"), null);
});

t("cuentaRecompensa: la cuenta de ese banco; la de gasto diario si hay dos del mismo", () => {
  const s = base();
  assert.equal(ctx.cuentaRecompensa(s, "revolut").id, "rv");
  s.accounts.unshift({ id: "tr2", ent: "trade_republic", role: "fijos", value: 5 });
  assert.equal(ctx.cuentaRecompensa(s, "trade_republic").id, "tr");
  assert.equal(ctx.cuentaRecompensa(s, "bbva"), null);
});

t("recompensaActiva: round up, saveback o ambos, en cualquier banco", () => {
  const s = base();
  assert.equal(ctx.recompensaActiva(s.accounts[0]), true);
  assert.equal(ctx.recompensaActiva(s.accounts[1]), true);
  assert.equal(ctx.recompensaActiva(s.accounts[2]), false);
  assert.equal(ctx.recompensaActiva({ ent: "bbva", saveback: true }), true);
});

const V06 = fs.readFileSync(new URL("../src/modules/06-sync-brokers.js", import.meta.url), "utf8");
t("la tarjeta va dentro de la ficha desplegada del bróker, no suelta bajo la lista", () => {
  const ini = V06.indexOf("groups.map(function(g){");
  const fin = V06.indexOf("\n}\n", ini);
  const lista = V06.slice(ini, fin);
  const drop = lista.slice(lista.indexOf("open && React.createElement(\"div\",{className:\"v4-inv-drop\""));
  assert.match(drop.slice(0, 600), /React\.createElement\(InvestmentRewards,\{state:state,set:set,ent:g\[0\]\}\)/);
  // Suelta bajo la lista ya no; solo el resto de datos viejos sin ninguna posición de su banco.
  assert.doesNotMatch(lista, /React\.createElement\(InvestmentRewards,\{state:state,set:set\}\)/);
  assert.match(lista, /recompensaActiva\(g\) && !posicionesRecompensa\(state, g\.ent\)\.length/);
  // Ni la tarjeta ni el selector buscan ya Trade Republic a fuego.
  const card = V06.slice(V06.indexOf("function InvestmentRewards("), V06.indexOf("/* Tipo de una posición"));
  assert.doesNotMatch(card, /a\.spendFrom\?Object\.assign/);
  const sel = V06.slice(V06.indexOf("function DestinoRecompensas("), V06.indexOf("function InvestmentRewards("));
  assert.doesNotMatch(sel, /"trade_republic"/);
});

if (failed) { console.error(`\n${failed} fallo(s)`); process.exit(1); }
console.log("  ok");
