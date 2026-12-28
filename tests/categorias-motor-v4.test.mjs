#!/usr/bin/env node
/* CUARTA TANDA del motor de categorías (28/12/2026): arreglos pedidos en
   claude-aely-categorias-v4-arreglos-20261228013545. Datos públicos o inventados.
   1. Sin petición síncrona ni script en línea para el motor.
   2. Lo enseñado gana, también por variante y también «otros», en el banco y en el aviso del móvil.
   3. Marcas que son palabras corrientes. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";
import { createLogicSandbox } from "../scripts/load-pure-logic.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const leer = (p) => fs.readFileSync(path.join(root, p), "utf8");
function app() {
  const orden = JSON.parse(leer("src/build-order.json"));
  let js = orden.map((f) => leer("src/modules/" + f)).join("\n");
  js = js.slice(0, js.search(/\nclass ErrorBoundary\b/));
  const sb = createLogicSandbox(); vm.createContext(sb);
  vm.runInContext(js, sb);
  vm.runInContext(leer("supabase/functions/_shared/categorias_catalogo.js"), sb);
  vm.runInContext(leer("supabase/functions/_shared/categorias_motor.js"), sb);
  return sb;
}
const con = app();
vm.runInThisContext(leer("supabase/functions/_shared/categorias_catalogo.js"));
vm.runInThisContext(leer("supabase/functions/_shared/categorias_motor.js"));
const server = await import("data:text/javascript;base64," + Buffer.from(transformSync(leer("supabase/functions/_shared/ingest_logic.ts"), { loader: "ts", format: "esm" }).code).toString("base64"));

let ok = 0, failed = 0;
function t(name, fn) { try { fn(); ok++; console.log("  ✓ " + name); } catch (e) { failed++; console.error("  ✗ " + name + "\n      " + e.message); } }
const ensena = (pares) => {
  const o = {};
  for (const [k, v] of pares) o[con.catKey(k)] = v;
  con.__o = o;
  vm.runInContext("USER_OVERRIDES = __o", con);
  return o;
};
console.log("categorias-motor-v4");

t("1. el motor llega por <script src>: ni petición síncrona ni script en línea", () => {
  const core = leer("src/modules/00-core.js");
  assert.doesNotMatch(core, /categoriaMotorEspera/);
  assert.doesNotMatch(core, /XMLHttpRequest/);
  assert.match(core, /sc\.src="categorias-motor\.js"/);
  const main = leer("src/modules/11-app-main.js");
  assert.match(main, /Promise\.race\(\[globalThis\.FuvyMotorP,/);
  // El tope de 1500 ms no cuenta desde el arranque: lo pone la espera del banco, cuando va a clasificar.
  assert.doesNotMatch(core, /setTimeout\(ok,1500\)/);
  assert.match(main, /Promise\.race\(\[globalThis\.FuvyMotorP,new Promise\(ok=>setTimeout\(ok,1500\)\)\]\)/);
});

t("2a. banco: lo enseñado como «otros» por variante se respeta", () => {
  for (const n of ["Vips", "Cloudflare", "Decathlon", "Ikea", "Taller Manolo", "Forn de Dalt"]) {
    ensena([[n + " 1234", "otros"]]);
    assert.equal(con.categoryOfBankTx({ merchant: n + " 5678" }), "otros", n);
    assert.equal(con.categoryOfNewMerchant(n + " 5678"), "otros", n + " alta");
  }
  ensena([["Vips 1234", "otros"]]);
  assert.equal(con.categoryOfBankTx({ merchant: "Vips" }), "otros");
});

t("2b. aviso del móvil: el servidor guarda lo enseñado (exacta y variante, normal y «otros») y la app lo enseña", () => {
  const casos = [
    ["cloudflare", "ocio", "cloudflare"], ["cloudflare", "ocio", "CLOUDFLARE 123"], ["cloudflare", "otros", "cloudflare"],
    ["Vips 1234", "otros", "Vips 5678"], ["Vips 1234", "ocio", "Vips 5678"], ["Decathlon 1234", "otros", "Decathlon 5678"],
    ["Ikea 1234", "compras", "Ikea 5678"], ["Cloudflare", "ocio", "Cloudflare"],
  ];
  for (const [ens, cat, n] of casos) {
    const ov = ensena([[ens, cat]]);
    const guardado = globalThis.FuvyLoEnsenado(ov, n) || server.categorizar(n);
    assert.equal(guardado, cat, ens + "=" + cat + " → " + n + " servidor");
    // La fila nueva: si el servidor guardó «otros» enseñado, lleva la marca ob_name = comercio.
    const fila = { id: "f1", fecha: "2026-12-20T10:00:00.000Z", comercio: n, importe: 12.5, cat: guardado, source: "macrodroid" };
    if (guardado === "otros" && globalThis.FuvyLoEnsenado(ov, n) === "otros") fila.ob_name = n;
    assert.equal(con.expenseFromRow(fila).category, cat, n + " app");
    assert.equal(con.categoryOfNewMerchant(n), cat, n + " alta");
    assert.equal(con.categoryOfBankTx({ merchant: n }), cat, n + " banco");
  }
  const ov = ensena([["Mercadona", "super"]]);
  assert.equal(globalThis.FuvyLoEnsenado(ov, "Lidl"), null, "otro comercio no hereda");
  assert.equal(globalThis.FuvyLoEnsenado(null, "Lidl"), null);
  const ingest = leer("supabase/functions/ingest/index.ts");
  assert.match(ingest, /FuvyLoEnsenado/);
  assert.match(ingest, /catOverrides/);
  assert.match(ingest, /select\("ov:data->catOverrides"\)/, "solo lee catOverrides");
  assert.doesNotMatch(ingest, /stOv\?\.data/, "no lee el estado entero para lo enseñado");
  assert.match(ingest, /cat !== "traspaso"/, "el cajero no cambia");
});

t("3. marcas que son palabras corrientes: solo si son el nombre entero", () => {
  const esperado = {
    "Suma Gestion Tributaria": "tasas", "Suma Fitness": "deporte", "Suma y Sigue Asesores": "otros", "Tier Veterinaria": "mascotas",
    "Tier One Padel": "padel", "Tier Garden": "otros", "Bird Libreria": "compras", "Bird Watching Tour": "otros",
    "Rest House Hotel": "viajes", "Sleep and Rest Colchones": "otros", "Tiger Sushi": "bares", "La Vida Normal": "otros",
    "Aguas Bravas Rafting": "otros", "Balneario Aguas Vivas": "otros",
    "SUMA": "super", "TIER": "transporte", "BIRD": "transporte", "Normal": "compras", "Action": "compras", "Tiger": "compras",
    "SUMA SUPERMERCADOS": "super", "ACTION 1234 MADRID": "compras", "NORMAL 0451": "compras", "TIGER STORES 22": "compras",
    "FLYING TIGER COPENHAG": "compras", "BOLT.EU 112": "taxi", "REST. CASA LOLA": "bares", "RTE CASA LOLA": "bares",
    "RTTE. CASA PEPE": "bares", "Aguas de Barcelona": "agua",
  };
  for (const [n, c] of Object.entries(esperado)) {
    ensena([]);
    assert.equal(con.categoryOfNewMerchant(n), c, n);
    assert.equal(server.categorizar(n), c, n + " servidor");
  }
});

t("3b. 60 nombres propios: ninguno peor que la base 2e56c7034 (categoría de la base o la esperada)", () => {
  // [nombre, lo que daba la base]. Si la base acertaba o dejaba «otros», aquí no puede salir otra cosa peor.
  const base = [["Suma Energia Solar", "luz"], ["Suma Dental Clinica", "salud"], ["Suma Gourmet", "otros"], ["Supermercados Suma Alicante", "super"],
    ["Tier Mobility Madrid", "otros"], ["Tier Patinetes", "otros"], ["Tier Seguros", "seguros"], ["Bird Scooters", "otros"], ["Bird House Cafe", "bares"],
    ["Normal Tiendas Barcelona", "compras"], ["Action Store 441", "compras"], ["Tiger Valencia", "compras"], ["Flying Tiger Madrid", "compras"],
    ["Tiger Gym", "deporte"], ["Lime Scooter", "otros"], ["Lime Fresh Market", "super"], ["Bolt Eu", "taxi"], ["Bolt Ferreteria", "taxi"],
    ["Wic Movilidad", "otros"], ["Podoactiva Clinica", "salud"], ["Cursor Ai Pro", "ia"], ["Avia Estacion", "otros"], ["Station Avia Girona", "otros"],
    ["Restobar El Puerto", "otros"], ["Rest. Bar Manolo", "bares"], ["Rte. La Tasca", "otros"], ["Aguas de Murcia", "otros"], ["Aguas de Cordoba", "otros"],
    ["Aguas del Valle Hotel", "viajes"], ["Aguas Termales Spa", "belleza"], ["Suma Fitness Club", "deporte"], ["Tier Uno Padel Club", "padel"],
    ["Bird Cafe Libreria", "bares"], ["Normal People Bar", "bares"], ["Action Sport Padel", "padel"], ["Tiger Sushi Bar", "bares"],
    ["La Vida Normal Peluqueria", "compras"], ["Suma Farmacia", "salud"], ["Bird Veterinario", "mascotas"], ["Tier Parking", "parking"], ["Lime Hotel", "viajes"],
    ["Bolt Taxi", "taxi"], ["Podo Luz", "otros"], ["Cursor Suscripcion", "ia"], ["Avia Gasolinera", "gasolina"], ["Suma Panaderia", "pan"],
    ["Tier Taller Mecanico", "coche"], ["Bird Floristeria", "regalos"], ["Normal Ropa", "ropa"], ["Action Bazar", "compras"], ["Tiger Libreria", "compras"],
    ["Lime Cine", "cine"], ["Wic Parking", "parking"], ["Podo Podologo", "salud"], ["Avia Taller", "coche"], ["Rest House Hostel", "viajes"],
    ["Aguas Vivas Piscina", "otros"], ["Suma Asesoria Fiscal", "otros"], ["Tier Garden Center", "otros"], ["Bird Watching Safari", "otros"]];
  assert.equal(base.length, 60);
  ensena([]);
  // Distintos de los 14 del encargo.
  const encargo = ["Suma Gestion Tributaria", "Suma Fitness", "Suma y Sigue Asesores", "Tier Veterinaria", "Tier One Padel", "Tier Garden", "Bird Libreria", "Bird Watching Tour", "Rest House Hotel", "Sleep and Rest Colchones", "Tiger Sushi", "La Vida Normal", "Aguas Bravas Rafting", "Balneario Aguas Vivas"];
  for (const [n, b] of base) {
    assert.ok(!encargo.includes(n), n);
    const a = con.categoryOfNewMerchant(n);
    if (a === b) continue;
    // Cambió: solo vale si mejora lo que daba la base (la base daba «otros» o algo que no era el negocio).
    assert.ok(b === "otros" && a !== "otros", n + " base=" + b + " ahora=" + a);
  }
});

t("paridad app/servidor en los nombres de esta tanda", () => {
  ensena([]);
  for (const n of ["Suma Gestion Tributaria", "Tier Veterinaria", "Bird Libreria", "Tiger Sushi", "La Vida Normal", "Rest House Hotel", "Aguas de Barcelona", "Aguas Bravas Rafting", "REST. CASA LOLA", "SUMA", "BP", "WALLAPOP ENVIO", "CLOUDFLARE"]) {
    assert.equal(server.categorizar(n), con.categoryOfNewMerchant(n), n);
  }
});

// QUINTA VUELTA (claude-aely-categorias-v5-envoltura-20261228023949): la envoltura de categoryOfBankTx.
t("v5 1. gasolinera a secas: lo enseñado por variante (gasolina u otra) se respeta con MCC que no es de combustible", () => {
  const casos = [
    ["Repsol S.A.", "gasolina", "REPSOL"], ["Repsol 1234", "gasolina", "REPSOL"], ["Shell 22", "gasolina", "SHELL"],
    ["Repsol S.A.", "otros", "REPSOL"], ["Shell 22", "otros", "SHELL"], ["Repsol 1234", "bares", "REPSOL"],
  ];
  for (const [ens, cat, n] of casos) for (const mcc of ["5411", "5812", "5999"]) {
    ensena([[ens, cat]]);
    const esperado = cat === "otros" ? (mcc === "5411" ? "super" : mcc === "5812" ? "bares" : "otros") : cat;
    assert.equal(con.categoryOfBankTx({ merchant: n, mcc, card: true }), esperado, ens + "=" + cat + " → " + n + " MCC " + mcc);
  }
  // MCC de taxi: lo enseñado como gasolina por variante también manda, como en la base.
  ensena([["Repsol S.A.", "gasolina"]]);
  assert.equal(con.categoryOfBankTx({ merchant: "REPSOL", mcc: "4121", card: true }), "gasolina", "variante gasolina + MCC 4121");
  ensena([]);
});

t("v5 1b. concepto: lo enseñado como gasolina por variante o clave exacta manda sobre el MCC de taxi", () => {
  for (const ens of ["Shell 22", "SHELL"]) {
    ensena([[ens, "gasolina"]]);
    assert.equal(con.categoryOfBankTx({ merchant: "REPSOL", concept: "SHELL", mcc: "4121", card: true }), "gasolina", ens + "=gasolina, concepto SHELL");
  }
  // «otros» enseñado por variante en el concepto no vuelve desde el concepto, como en la base.
  ensena([["Shell 22", "otros"]]);
  assert.equal(con.categoryOfBankTx({ merchant: "REPSOL", concept: "SHELL", mcc: "4121", card: true }), "taxi", "variante otros en el concepto");
  ensena([["SHELL", "otros"]]);
  assert.equal(con.categoryOfBankTx({ merchant: "REPSOL", concept: "SHELL", mcc: "4121", card: true }), "otros", "exacto otros en el concepto");
  ensena([]);
});

t("v5 2. «BP» a secas con MCC que no es de combustible ni de taxi: lo que dice el MCC, como la base; sin MCC, gasolina", () => {
  ensena([]);
  const esperado = { "5411": "super", "5462": "pan", "5812": "bares", "5813": "bares", "5814": "bares", "5999": "otros", "1234": "otros" };
  for (const [mcc, cat] of Object.entries(esperado)) {
    assert.equal(con.categoryOfBankTx({ merchant: "BP", mcc, card: true }), cat, "BP MCC " + mcc);
  }
  assert.equal(con.categoryOfBankTx({ merchant: "BP", card: true }), "gasolina", "BP sin MCC");
  assert.equal(con.categoryOfBankTx({ merchant: "BP" }), "gasolina", "BP alta");
  assert.equal(con.categoryOfBankTx({ merchant: "BP", mcc: "5541", card: true }), "gasolina", "BP MCC 5541");
  assert.equal(con.categoryOfBankTx({ merchant: "BP", mcc: "4121", card: true }), "taxi", "BP MCC 4121");
  // Lo enseñado para BP (clave exacta; «BP» no aprende por variante) sigue mandando.
  ensena([["BP", "otros"]]);
  assert.equal(con.categoryOfBankTx({ merchant: "BP", mcc: "5411", card: true }), "otros", "BP enseñado otros");
  ensena([["BP", "gasolina"]]);
  assert.equal(con.categoryOfBankTx({ merchant: "BP", mcc: "5812", card: true }), "gasolina", "BP enseñado gasolina");
  ensena([]);
  // Repsol, Cepsa, Shell y Galp a secas, sin enseñar, siguen en transporte con esos MCC.
  for (const n of ["Repsol", "CEPSA", "Shell", "GALP"]) for (const mcc of ["5411", "5812", "5999"]) {
    assert.equal(con.categoryOfBankTx({ merchant: n, mcc, card: true }), "transporte", n + " MCC " + mcc);
  }
});

console.log(`categorias-motor-v4: ${ok} ok, ${failed} fallos`);
if (failed) process.exit(1);
