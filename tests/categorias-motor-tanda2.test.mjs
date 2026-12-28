#!/usr/bin/env node
/* SEGUNDA TANDA del motor de categorías (28/12/2026). Datos públicos o inventados.
   Carga la app desde src/ y el motor desde su fuente, igual que el adaptador. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";
import { transformSync } from "esbuild";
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
const con = app(true);

// Servidor con el motor cargado: los ficheros del motor se evalúan antes, sobre globalThis.
vm.runInThisContext(leer("supabase/functions/_shared/categorias_catalogo.js"));
vm.runInThisContext(leer("supabase/functions/_shared/categorias_motor.js"));
const server = await import("data:text/javascript;base64," + Buffer.from(transformSync(leer("supabase/functions/_shared/ingest_logic.ts"), { loader: "ts", format: "esm" }).code).toString("base64"));

let ok = 0, failed = 0;
function t(name, fn) { try { fn(); ok++; console.log("  ✓ " + name); } catch (e) { failed++; console.error("  ✗ " + name + "\n      " + e.message); } }
console.log("categorias-motor-tanda2");

t("servicios digitales: CLOUDFLARE y parecidos no quedan en otros", () => {
  for (const n of ["CLOUDFLARE", "CLOUDFLARE INC"]) assert.equal(clasificar(n), "suscripciones", n);
});

t("nombre de persona con palabra de oficio → otros", () => {
  for (const n of ["PEDRO BARBERO", "MARIA BARROSO FORN", "JUAN PANADERO", "ANA CARNICERO", "LUIS MOLINERO"]) {
    assert.equal(clasificar(n), "otros", n);
  }
  assert.equal(clasificar("BARBERIA PEDRO"), "pelu");
});

t("LUPA y SUMA son cadenas de supermercado como palabra entera", () => {
  assert.equal(clasificar("LUPA"), "super");
  assert.equal(clasificar("SUMA"), "super");
  assert.equal(clasificar("LUPA SUPERMERCADOS"), "super");
});

t("índices sin prototipo: constructor y parecidos no heredan una función", () => {
  for (const n of ["CONSTRUCTOR", "TOSTRING", "HASOWNPROPERTY", "VALUEOF"]) {
    assert.equal(clasificar(n), "otros", n);
    const r = con.FuvyCategoriasMotor.clasificar(n);
    assert.equal(typeof r.categoria, "string", n);
  }
});

t("CASA, CAN y EL RINCON DE quedan en otros con sugerencia bares", () => {
  // REST. CASA LOLA sale de esta lista: REST es abreviatura de restaurante, así que es bares
  // (corrección de la tercera tanda). Se comprueba en la prueba siguiente.
  for (const n of ["CASA PEPE", "CASA ANA", "CAN MIQUEL", "EL RINCON DE ANA"]) {
    assert.equal(clasificar(n), "otros", n);
    const r = con.FuvyCategoriasMotor.clasificar(n);
    assert.equal(r.sugerencia, "bares", n);
    assert.equal(r.manda, true, n);
  }
});

t("REST es abreviatura de restaurante: REST. CASA LOLA es bares; CASA, CAN y EL RINCON DE solos siguen en otros", () => {
  for (const n of ["REST. CASA LOLA", "RTE CASA LOLA", "RTTE. CASA PEPE"]) assert.equal(clasificar(n), "bares", n);
  for (const n of ["CASA PEPE", "CASA ANA", "EL RINCON DE ANA"]) {
    assert.equal(clasificar(n), "otros", n);
    assert.equal(con.FuvyCategoriasMotor.clasificar(n).sugerencia, "bares", n);
  }
  assert.equal(server.categorizar("REST. CASA LOLA"), "bares", "servidor");
});

t("forma del nombre: abreviaturas, palabra cortada, gasolineras, luz, agua, bazar", () => {
  const debe = [["RTE EL PUERTO", "bares"], ["MESON SOL", "bares"], ["LA BODEGUETA", "bares"],
    ["MARISQUERI EL PUERTO", "bares"], ["BAZAR ORIENTAL", "compras"], ["CURENERGIA", "luz"],
    ["AGUAS DE BARCELONA", "agua"], ["E.S. LA PLANA", "gasolina"], ["GALP", "gasolina"],
    ["REPSOL", "gasolina"], ["CEPSA", "gasolina"], ["SHELL", "gasolina"],
    ["REPSOL BUTANO", "gas"], ["REPSOL LUZ", "luz"]];
  for (const [n, c] of debe) assert.equal(clasificar(n), c, n);
});

t("pasarela SUMUP *: manda el comercio de detrás", () => {
  assert.equal(clasificar("SUMUP *PANADERIA LUNA"), "pan");
  assert.equal(clasificar("SUMUP *BAR PEPE"), "bares");
  assert.equal(clasificar("SUMUP *"), "otros");
});

t("el cajero no cambia", () => {
  assert.equal(clasificar("RETIRADA CAJERO"), "traspaso");
  assert.equal(con.categoryOfNewMerchant("RETIRADA CAJERO"), "traspaso");
});

t("lo enseñado por el usuario gana a la respuesta segura del motor", () => {
  vm.runInContext('USER_OVERRIDES={"repsol":"otros","cloudflare":"compras"}', con);
  assert.equal(con.categoryOfNewMerchant("REPSOL"), "otros");
  assert.equal(con.categoryOfNewMerchant("CLOUDFLARE"), "compras");
  vm.runInContext("USER_OVERRIDES={}", con);
  assert.equal(con.categoryOfNewMerchant("REPSOL"), "gasolina");
});

t("paridad app/servidor con el motor cargado en los dos", () => {
  assert.ok(globalThis.FuvyCategoriasMotor && globalThis.FuvyCategoriasMotor.listo(), "servidor sin motor");
  const nombres = ["REPSOL", "CEPSA", "SHELL", "CLOUDFLARE", "PEDRO BARBERO", "MARIA BARROSO FORN", "LUPA", "SUMA",
    "CASA PEPE", "CAN MIQUEL", "EL RINCON DE ANA", "SUMUP *BAR PEPE", "SUMUP *PANADERIA LUNA", "WALLAPOP",
    "MERCADONA 1234", "RETIRADA CAJERO", "RTE EL PUERTO", "BAZAR ORIENTAL", "GALP", "REPSOL LUZ", "CONSTRUCTOR"];
  for (const n of nombres) {
    const appCat = con.categoryOfNewMerchant(n);
    const srv = server.categorizar(n);
    assert.equal(srv, appCat, n + " app=" + appCat + " servidor=" + srv);
  }
});

t("el build apunta el catálogo en el SHELL del service worker", () => {
  const build = leer("scripts/build-app.mjs");
  assert.match(build, /categorias-motor\.js/);
  assert.match(build, /sw\.js/);
  const sw = leer("public/sw.js");
  assert.match(sw, /"\.\/categorias-motor\.js"/);
});

t("tres subcategorías: pareja conocida por un móvil viejo y marca nueva", () => {
  const e = { id: "e1", date: "2026-12-01", amount: 10, merchant: "PODOLOGIA CENTRO", category: "salud", source: "manual" };
  const map = con.subPon({}, e, "podologia");
  const k = con.keyOfExpense(e);
  assert.equal(map[k], "medico");
  assert.equal(map["~" + k], "podologia");
  assert.equal(map["#e1"], "podologia");
  assert.equal(con.subOf(e, { subcats: map }), "podologia");
  assert.ok(con.subsElegibles("salud").includes("podologia"));
  assert.ok(con.subsElegibles("salud").includes("parafarmacia"));
  assert.ok(con.subsElegibles("bares").includes("bares_tapas"));
  assert.deepEqual(Array.from(vm.runInContext("SUBCATS.salud", con)), ["farmacia", "dentista", "optica", "medico", "fisio", "psicologo", "analisis"]);
  // Un móvil viejo muda la clave y deja la marca del id: la subcategoría nueva sigue leyéndose.
  const next = { ...e, amount: 12 };
  const viejo = Object.assign({}, map);
  delete viejo[k];
  viejo[con.keyOfExpense(next)] = "medico";
  assert.equal(con.subOf(next, { subcats: viejo }), "podologia");
  const st = con.subRekey({ subcats: map }, e, next);
  assert.equal(con.subOf(next, st), "podologia");
});

t("búsqueda: la principal sale antes que la subcategoría nueva", () => {
  for (const [l, q, padre, sub] of [["es", "podologo", "salud", "podologia"], ["en", "podiatrist", "salud", "podologia"], ["ca", "podoleg", "salud", "podologia"], ["es", "tapas", "bares", "bares_tapas"]]) {
    vm.runInContext("CURLANG=" + JSON.stringify(l), con);
    const r = con.buscaCategorias(q, ["salud", "bares", "compras"]);
    assert.equal(r[0].cat, padre, l + " " + q);
    assert.equal(r[0].sub, null, l + " " + q);
    assert.ok(r.some((x) => x.sub === sub), l + " " + q + " no encuentra " + sub);
  }
  vm.runInContext('CURLANG="es"', con);
});

t("tercera tanda: una marca corta o una palabra no pisa una coincidencia más larga ni la palabra principal", () => {
  const debe = [["BAR RESTAURANTE EL RINCON", "bares"], ["BARBERIA EL CORTE", "pelu"], ["CARREFOUR ONLINE", "super"],
    ["MOVISTAR PLUS", "suscripciones"], ["CENTRO DE MASAJES", "belleza"], ["FREE NOW 033", "taxi"], ["PEAJE AUTOPISTA AP7", "peajes"],
    ["ALQUILER PISO CENTRO", "vivienda"], ["AMAZON PRIME*1A2B", "suscripciones"], ["CABIFY 12AB", "taxi"], ["PRIME VIDEO*1A2B", "suscripciones"],
    ["FLIXBUS 033", "transporte"], ["UBER", "taxi"], ["REPSOL", "gasolina"], ["PELUQUERIA CANINA GUAU", "mascotas"], ["NAILS BAR", "belleza"]];
  for (const [n, c] of debe) {
    assert.equal(clasificar(n), c, n);
    assert.equal(server.categorizar(n), c, n + " servidor");
  }
});

t("tercera tanda: cargo de tarjeta de gasolinera a secas conserva el MCC de antes", () => {
  assert.equal(con.categoryOfBankTx({ merchant: "Repsol", mcc: "4121", card: true }), "taxi");
  assert.equal(con.categoryOfBankTx({ merchant: "Repsol", mcc: "5411", card: true }), "transporte");
  assert.equal(con.categoryOfBankTx({ merchant: "Repsol", mcc: "5542", card: true }), "gasolina");
  assert.equal(con.categoryOfBankTx({ merchant: "Repsol" }), "gasolina");
  assert.equal(con.categoryOfBankTx({ merchant: "Repsol EV charging" }), "transporte");
});

t("tercera tanda: lo enseñado por el usuario gana a la respuesta segura afinada", () => {
  vm.runInContext("USER_OVERRIDES={'movistar plus':'ocio','bar restaurante el rincon':'pan'};", con);
  assert.equal(con.categoryOfNewMerchant("MOVISTAR PLUS"), "ocio");
  assert.equal(con.categoryOfNewMerchant("BAR RESTAURANTE EL RINCON"), "pan");
  vm.runInContext("USER_OVERRIDES={};", con);
});

console.log("\ncategorias-motor-tanda2: " + ok + " ok, " + failed + " fallos");
process.exit(failed ? 1 : 0);
