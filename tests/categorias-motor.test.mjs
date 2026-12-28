#!/usr/bin/env node
/* MOTOR NUEVO DE CATEGORÍAS DE COMERCIOS Y SU ADAPTADOR (pieza de categorías, 28/12/2026).
   Datos inventados. Se carga la app desde src/ (como el adaptador), no desde public/, para que la
   prueba mida la fuente aunque public/ no se haya vuelto a generar. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { createLogicSandbox } from "../scripts/load-pure-logic.mjs";
import clasificar from "../tools/categorias/clasificar.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const leer = (p) => fs.readFileSync(path.join(root, p), "utf8");
function app(conMotor) {
  const orden = JSON.parse(leer("src/build-order.json"));
  let js = orden.map((f) => leer("src/modules/" + f)).join("\n");
  js = js.slice(0, js.search(/\nclass ErrorBoundary\b/));
  const sb = createLogicSandbox(); vm.createContext(sb);
  vm.runInContext(js, sb);
  if (conMotor) {
    vm.runInContext(leer("supabase/functions/_shared/categorias_catalogo.js"), sb);
    vm.runInContext(leer("supabase/functions/_shared/categorias_motor.js"), sb);
  }
  return sb;
}
const con = app(true), sin = app(false);
let ok = 0, failed = 0;
function t(name, fn) { try { fn(); ok++; console.log("  ✓ " + name); } catch (e) { failed++; console.error("  ✗ " + name + "\n      " + e.message); } }
console.log("categorias-motor");

t("el adaptador es síncrono y devuelve una cadena", () => {
  const r = clasificar("WALLAPOP");
  assert.equal(typeof r, "string");
  assert.equal(r, "compras");
});

t("el adaptador llama al motor de la app: misma respuesta que categoryOfNewMerchant", () => {
  for (const n of ["WALLAPOP", "MEDIA MARK", "ALIMERKA 23", "PODOLOGIA CENTRO", "MERCADONA 1234", "GRIMALDI LINES", "POKERSTARS", "NAILS BAR", "RETIRADA CAJERO", "BIZUM A PERSONA EJEMPLO", "OKINDEGIA EREDUA", "PEPCO MADRID"]) {
    assert.equal(clasificar(n), con.categoryOfNewMerchant(n), n);
  }
});

t("cada respuesta del motor lleva categoría, tipo, seguridad y motivo", () => {
  const r = con.FuvyCategoriasMotor.clasificar("WALLAPOP");
  for (const k of ["categoria", "tipo", "seguridad", "motivo"]) assert.ok(k in r, k);
  assert.equal(r.motivo, "marca:wallapop");
});

t("lo que hoy caía en «otros» se completa con marca, nombre cortado o palabra", () => {
  const debe = [["WALLAPOP", "compras"], ["MEDIA MARK", "compras"], ["ALIMERKA 23", "super"], ["PODOLOGIA CENTRO", "salud"],
    ["OKINDEGIA EREDUA", "pan"], ["FARMAZIA EREDUA", "salud"], ["ILEAPAINDEGIA EREDUA", "pelu"],
    ["PAYPAL *VINTED", "compras"], ["PEPCO MADRID", "compras"], ["INPOST", "hogar"]];
  for (const [n, c] of debe) {
    assert.equal(sin.categoryOfNewMerchant(n), "otros", n + " debería partir de otros sin motor");
    assert.equal(con.categoryOfNewMerchant(n), c, n);
  }
});

t("lo que hoy ya tenía categoría no cambia", () => {
  // REPSOL sale de esta lista: Claude cambió la regla en el añadido de la segunda tanda
  // (claude-aely-categorias-tanda2-anadido-20261228005414): REPSOL, CEPSA, SHELL y GALP → gasolina
  // en un alta nueva. Lo guardado sigue sin moverse: se comprueba debajo con autoCategory y resolveCategory.
  for (const n of ["MERCADONA 1234", "ZARA", "NETFLIX", "GRIMALDI LINES", "POKERSTARS", "NAILS BAR", "FARMACIA EJEMPLO SL", "GLOVO", "CABIFY", "BENETTON"]) {
    assert.equal(con.categoryOfNewMerchant(n), sin.categoryOfNewMerchant(n), n);
  }
  for (const n of ["REPSOL", "CEPSA", "SHELL", "GALP"]) assert.equal(con.categoryOfNewMerchant(n), "gasolina", n + " alta nueva");
  for (const n of ["REPSOL", "CEPSA", "SHELL", "GALP"]) {
    assert.equal(con.autoCategory(n), sin.autoCategory(n), n + " guardado: autoCategory no cambia");
    assert.equal(con.resolveCategory("transporte", n), sin.resolveCategory("transporte", n), n + " guardado: resolveCategory no cambia");
    assert.equal(con.resolveCategory("transporte", n), "transporte", n + " guardado como transporte sigue en transporte");
  }
});

t("trampas: marca dentro de otra, Bizum, transferencia, persona, genérico → sin categoría inventada", () => {
  assert.equal(con.categoryOfNewMerchant("GRIMALDI LINES"), "viajes");
  assert.equal(con.categoryOfNewMerchant("POKERSTARS"), "juego");
  assert.equal(con.categoryOfNewMerchant("NAILS BAR"), "belleza");
  for (const n of ["BIZUM A PERSONA EJEMPLO", "TRANSFERENCIA A PERSONA EJEMPLO", "PERSONA EJEMPLO", "COMPRA", "MOVIMIENTO"]) {
    assert.equal(con.categoryOfNewMerchant(n), "otros", n);
  }
  assert.equal(con.categoryOfNewMerchant("RETIRADA CAJERO"), "traspaso");
  assert.equal(clasificar("RETIRADA CAJERO"), "traspaso");
});

t("lo enseñado por el usuario gana, también en variantes del nombre", () => {
  vm.runInContext("USER_OVERRIDES={'wallapop 1111':'regalos','podologia centro 1':'ocio','alimerka 5':'hogar'};", con);
  assert.equal(con.categoryOfNewMerchant("WALLAPOP 1111"), "regalos");
  assert.equal(con.categoryOfNewMerchant("WALLAPOP 2222"), "regalos", "variante");
  assert.equal(con.categoryOfNewMerchant("PODOLOGIA CENTRO 7"), "ocio", "variante");
  assert.equal(con.categoryOfNewMerchant("ALIMERKA 99"), "hogar", "variante");
  vm.runInContext("USER_OVERRIDES={};", con);
});

t("el histórico no se mueve: autoCategory no usa el motor nuevo", () => {
  for (const n of ["WALLAPOP", "ALIMERKA 23", "PODOLOGIA CENTRO", "MEDIA MARK"]) {
    assert.equal(con.autoCategory(n), "otros", n);
    assert.equal(con.resolveCategory("otros", n), "otros", n);
  }
});

t("MCC: en un cargo de tarjeta va antes que las palabras y después de las marcas", () => {
  // Nombre sin marca ni palabra: el MCC 5912 (farmacia) decide.
  assert.equal(con.categoryOfBankTx({ merchant: "COMERCIO EREDUA 55", mcc: "5912", card: true }), "salud");
  // Sin tarjeta, el MCC no se inventa una compra.
  assert.equal(con.categoryOfBankTx({ merchant: "COMERCIO EREDUA 55", mcc: "5912", card: false }), "otros", "sin tarjeta el MCC no decide");
  // La palabra «barbershop» diría peluquería, pero el MCC 7997 (gimnasio) va antes.
  // «ileapaindegia» (peluquería en euskera) con MCC 7997 (gimnasio): manda el MCC.
  assert.equal(con.categoryOfNewMerchant("ILEAPAINDEGIA EREDUA"), "pelu");
  assert.equal(con.categoryOfBankTx({ merchant: "ILEAPAINDEGIA EREDUA", mcc: "7997", card: true }), "deporte");
  // Y una marca va antes que el MCC: Wallapop con MCC de restaurante sigue en compras.
  assert.equal(con.categoryOfBankTx({ merchant: "WALLAPOP", mcc: "5812", card: true }), "compras");
  // Palabra después del MCC: sin MCC, «podologia» dice salud.
  assert.equal(con.categoryOfBankTx({ merchant: "PODOLOGIA CENTRO", card: true }), "salud");
  // MCC de siempre sigue igual.
  assert.equal(con.categoryOfBankTx({ merchant: "MOVIMIENTO", mcc: "5411", card: true }), sin.categoryOfBankTx({ merchant: "MOVIMIENTO", mcc: "5411", card: true }));
});

t("el catálogo lleva el aviso BSD-3 del Name Suggestion Index", () => {
  const c = leer("supabase/functions/_shared/categorias_catalogo.js");
  assert.match(c, /BSD 3-Clause/);
  assert.match(c, /name-suggestion-index contributors/);
  assert.match(c, /Redistributions of source code must retain/);
});

t("el adaptador está en frío: no depende de lo enseñado en otra carga", () => {
  assert.equal(clasificar("WALLAPOP 2222"), "compras");
});

console.log(`\ncategorias-motor: ${ok} ok, ${failed} fallos`);
process.exit(failed ? 1 : 0);
