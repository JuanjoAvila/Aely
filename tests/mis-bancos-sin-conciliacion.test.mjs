#!/usr/bin/env node
/**
 * FUERA «¿CUADRAN TUS RECIBOS CON EL BANCO?» DE MIS BANCOS (orden de Juanjo, 1/12/2026):
 * «por favor quita lo de "¿Cuadran tus recibos con el banco?", no sirve de absolutamente nada».
 *
 * Se va la tarjeta y el componente que solo la pintaba (`Reconcile`) con sus textos. La lógica
 * de conciliación (`reconcileBank`) se queda: la usan los recibos para saber qué está pagado.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const c = loadPureLogicFromFile();
const app = readFileSync(new URL("../src/modules/10-app-components.js", import.meta.url), "utf8");
const i18n = readFileSync(new URL("../src/modules/01-i18n.js", import.meta.url), "utf8");
let fallos = 0;
const t = (nombre, fn) => {
  try { fn(); console.log(`  ✓ ${nombre}`); }
  catch (e) { fallos++; console.error(`  ✗ ${nombre}\n      ${e.message}`); }
};
console.log("Mis bancos sin la tarjeta de conciliación");

t("Mis bancos ya no pinta la tarjeta", () => {
  assert.ok(!/data-bank-reconcile|Reconcile,\{/.test(app), "la tarjeta sigue en Mis bancos");
});
t("el componente que solo servía a la tarjeta ya no existe", () => {
  assert.equal(typeof c.Reconcile, "undefined");
});
t("y su título tampoco queda en los textos", () => {
  assert.ok(!/rec_title|Cuadran tus recibos/.test(i18n), "quedan sus textos");
});
t("la lógica de conciliación sigue viva para los recibos", () => {
  assert.equal(typeof c.reconcileBank, "function");
});

if (fallos) { console.error(`\n${fallos} fallo(s)`); process.exit(1); }
console.log("\nOK");
