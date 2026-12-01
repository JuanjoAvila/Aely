#!/usr/bin/env node
/**
 * MIS BANCOS SEGUÍA ENSEÑANDO LOS BANCOS QUE ÉL YA HABÍA QUITADO DE CARTERA (1/12/2026).
 * Sus palabras: «Quité las cuentas en cartera pero al ir a settings a la zona de bancos aún
 * aparecen la Caixa y Revolut». Salían con «—» de saldo y su «caduca en…», como bancos activos.
 *
 * Causa: quitar una cuenta en Cartera (`removeObAccount` / la ficha de la cuenta) la apunta en
 * `settings.obHidden` para que el sync no la resucite, pero NO toca la conexión con el banco
 * (la fila de `bank_links`, el consentimiento de Enable Banking). Y Mis bancos pinta una fila por
 * cada conexión, tenga o no cuentas en Cartera.
 *
 * Ahora: una conexión a la que no le queda ninguna cuenta en Cartera (todas las que trae están
 * escondidas por él) sale de la lista de cuentas y va a «Sin cuentas en Cartera», con su botón de
 * quitar la conexión (el mismo `remove` de la ficha, que pregunta antes; no borra movimientos).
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
console.log("Mis bancos: conexiones sin cuentas en Cartera");

const links = [
  { aspsp_name: "Revolut", status: "active", accounts: [{ uid: "rv-1", iban: "LT01" }, { uid: "rv-2", iban: "LT02" }] },
  { aspsp_name: "CaixaBank", status: "active", accounts: [{ uid: "cx-1", iban: "ES21" }] },
  { aspsp_name: "Banco Sabadell", status: "active", accounts: [{ uid: "sb-1", iban: "ES08" }] },
];
const base = {
  settings: {},
  accounts: [{ id: "a1", ent: "sabadell", name: "Nómina", bankIban: "ES08", bankUid: "sb-1", value: 3626.11 }],
  obAccounts: [
    { key: "rv-1", ent: "revolut", iban: "LT01", aspsp: "Revolut", value: 10 },
    { key: "rv-2", ent: "revolut", iban: "LT02", aspsp: "Revolut", value: 20 },
    { key: "cx-1", ent: "caixabank", iban: "ES21", aspsp: "CaixaBank", value: 5 },
  ],
};
// Lo que hace Cartera al quitar cada cuenta (la función real).
let quitadas = base;
for (const k of ["rv-1", "rv-2", "cx-1"]) quitadas = c.removeObAccount(quitadas, k);

t("antes de quitar nada, las tres conexiones son bancos activos", () => {
  assert.equal(typeof c.bankLinkSinCuentas, "function", "falta bankLinkSinCuentas");
  for (const l of links) assert.equal(c.bankLinkSinCuentas(base, l), false, l.aspsp_name);
});

t("quitadas en Cartera sus cuentas, Caixa y Revolut ya no son bancos activos", () => {
  assert.equal(c.bankLinkSinCuentas(quitadas, links[0]), true, "Revolut");
  assert.equal(c.bankLinkSinCuentas(quitadas, links[1]), true, "CaixaBank");
  assert.equal(c.bankLinkSinCuentas(quitadas, links[2]), false, "Sabadell conserva su cuenta");
});

t("si le queda UNA cuenta del banco en Cartera, sigue siendo activo", () => {
  const una = c.removeObAccount(base, "rv-1");
  assert.equal(c.bankLinkSinCuentas(una, links[0]), false);
});

t("quitar la cuenta con rol (promocionada) también cuenta", () => {
  const s = c.hideBankAccount(Object.assign({}, base, { accounts: [] }), { key: "sb-1", iban: "ES08", ent: "sabadell" });
  assert.equal(c.bankLinkSinCuentas(s, links[2]), true);
});

t("un banco recién conectado, sin leer aún, NO se esconde (no escondió nada él)", () => {
  const nuevo = { aspsp_name: "BBVA", status: "active", accounts: [{ uid: "bb-1" }] };
  assert.equal(c.bankLinkSinCuentas(base, nuevo), false);
  assert.equal(c.bankLinkSinCuentas(base, { aspsp_name: "BBVA", status: "pending", accounts: [] }), false);
});

t("conexión sin lista de cuentas: vale con que él escondiera alguna de ese banco y no quede ninguna", () => {
  assert.equal(c.bankLinkSinCuentas(quitadas, { aspsp_name: "CaixaBank", status: "active" }), true);
});

/* Guardián de la pantalla: Mis bancos separa esas conexiones y deja quitarlas desde la lista. */
const src = readFileSync(new URL("../src/modules/10-app-components.js", import.meta.url), "utf8");
t("Mis bancos filtra con bankLinkSinCuentas y ofrece quitar la conexión", () => {
  assert.match(src, /bankLinkSinCuentas\(state,\s*l\)/, "la lista de cuentas no filtra las conexiones sin cuentas");
  assert.match(src, /data-bk-huerfano/, "falta la sección de conexiones sin cuentas");
  assert.match(src, /"data-act":"bk-quitar-conexion"[^\n]*remove\(/, "el botón de quitar la conexión debe usar remove() (pregunta antes)");
});

if (fallos) { console.error(`\n${fallos} fallo(s)`); process.exit(1); }
console.log("\nOK");
