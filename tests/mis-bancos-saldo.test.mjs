#!/usr/bin/env node
/**
 * MIS BANCOS Y CARTERA DABAN DOS SALDOS DISTINTOS PARA LA MISMA CUENTA (2/12/2026).
 * Su captura (beta 4.26.275): Sabadell 3.626,11 € en Mis bancos y 753,67 € en Cartera; Trade
 * Republic 7.080,66 € frente a 8.645,66 €. El bueno es el de Cartera (lo confirma él).
 *
 * Causa: Mis bancos sumaba el `value` crudo de la cuenta, que no es un saldo sino la BASE del
 * anclaje (saldo leído − neto del mes). Cartera pinta `saldoCuentaMostrada` sobre esa base. Ahora
 * los dos salen de la misma función (`saldoDeBancoEnlazado` → `saldoCuentaMostrada`).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const c = loadPureLogicFromFile();
let fallos = 0;
const t = (nombre, fn) => {
  try { fn(); console.log(`  ✓ ${nombre}`); }
  catch (e) { fallos++; console.error(`  ✗ ${nombre}\n      ${e.message}`); }
};
console.log("Mis bancos: el saldo de cada banco es el mismo que pinta Cartera");

const r2 = (x) => Math.round(x * 100) / 100;
// Bases como las de su móvil: Sabadell de recibos con −2.872,44 de neto del mes; TR de diario y
// recibos con +2.050 del traspaso y 485 € gastados (8.645,66 en Cartera).
const sab = { id: "a1", ent: "sabadell", name: "Cuenta corriente", role: "fijos", value: 3626.11, bankIban: "ES08", bankUid: "sb-1" };
const tr = { id: "a2", ent: "trade_republic", name: "Efectivo", role: "ambos", spendFrom: true, value: 7080.66, bankIban: "DE01" };
const ins = { injTR: 0, spentByBank: { trade_republic: 485 }, paidNetByBank: { sabadell: -2872.44, trade_republic: 2050 }, roundup: 0, monthlyInvest: 0 };
const state = { settings: {}, accounts: [sab, tr], obAccounts: [] };
const lSab = { aspsp_name: "Banco de Sabadell", status: "active" };
const lTr = { aspsp_name: "Trade Republic", status: "active" };

t("existe saldoDeBancoEnlazado", () => assert.equal(typeof c.saldoDeBancoEnlazado, "function"));

t("Sabadell: 753,67 como Cartera, no la base 3.626,11", () => {
  assert.equal(r2(c.saldoCuentaMostrada(sab, ins)), 753.67, "Cartera");
  assert.equal(r2(c.saldoDeBancoEnlazado(state, lSab, ins)), 753.67);
});

t("Trade Republic: 8.645,66 como Cartera, no la base 7.080,66", () => {
  assert.equal(r2(c.saldoCuentaMostrada(tr, ins)), 8645.66, "Cartera");
  assert.equal(r2(c.saldoDeBancoEnlazado(state, lTr, ins)), 8645.66);
});

t("las extra del banco (sin rol) suman su saldo tal cual, como su fila de Cartera", () => {
  const s = Object.assign({}, state, { obAccounts: [{ key: "sb-2", ent: "sabadell", aspsp: "Banco de Sabadell", value: 100, cur: "EUR" }] });
  assert.equal(r2(c.saldoDeBancoEnlazado(s, lSab, ins)), 853.67);
});

t("una cuenta anclada solo por uid (sin IBAN) también cuenta", () => {
  const s = Object.assign({}, state, { accounts: [Object.assign({}, sab, { bankIban: null })] });
  assert.equal(r2(c.saldoDeBancoEnlazado(s, lSab, ins)), 753.67);
});

t("banco sin ninguna cuenta leída → null («—»)", () => {
  assert.equal(c.saldoDeBancoEnlazado(state, { aspsp_name: "CaixaBank" }, ins), null);
});

const src = readFileSync(new URL("../src/modules/10-app-components.js", import.meta.url), "utf8");
t("Mis bancos usa saldoDeBancoEnlazado con los insumos de totals", () => {
  assert.match(src, /saldoDeBancoEnlazado\(state,\s*l,/);
  assert.match(src, /paidNetByBank:tt\.paidNetByBank/);
});

if (fallos) { console.error(`\n${fallos} fallo(s)`); process.exit(1); }
console.log("OK");
