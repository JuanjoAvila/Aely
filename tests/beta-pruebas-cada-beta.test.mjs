#!/usr/bin/env node
/**
 * CADA BETA LE LLEGA CON SUS PRUEBAS.
 *
 * Bug suyo, 12/12: «antes cada beta me llegaba con las pruebas; ahora ya no salen». Desde la
 * 4.26.268 (29/11) todas las notas se publicaron con `tandas:[]` y el panel beta se quedó sin
 * nada que probar durante veinte versiones. Ningún test lo vio: `tandas:[]` es legal (es lo que
 * queda al retirar una tanda aprobada).
 *
 * Arreglo: `betaNotes` (lo que ensambla el build) da a toda nota moderna con `tandas:[]` una
 * tanda automática con sus propios puntos numerados. Este test carga las notas de verdad, las pasa
 * por el mismo camino que el build y por el panel del bundle, y falla si la versión que se publica
 * sale sin pruebas — salvo que la nota diga por qué con `sinPruebas`.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import * as br from "../scripts/beta-revisions.mjs";
const { betaNotes, betaDelivery } = br;
const betaAutoTanda = (n) => { assert.equal(typeof br.betaAutoTanda, "function", "falta betaAutoTanda"); return br.betaAutoTanda(n); };
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const VERSION = fs.readFileSync(new URL("../VERSION", import.meta.url), "utf8").trim();
const fuente = JSON.parse(fs.readFileSync(new URL("../src/data/release-notes.json", import.meta.url), "utf8"));
let failed = 0;
function t(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); }
  catch (e) { failed++; console.error(`  ✗ ${name}\n      ${e.message}`); }
}
console.log("beta-pruebas-cada-beta");

const notas = betaNotes(fuente);
const actual = notas.find((n) => n.v === VERSION);

t("la versión que se publica sale con pruebas numeradas en es/en/ca", () => {
  assert.ok(actual, "VERSION " + VERSION + " sin nota en release-notes.json");
  const src = fuente.find((n) => n.v === VERSION);
  if (src.sinPruebas) { assert.ok(String(src.sinPruebas).trim().length > 10, "`sinPruebas` necesita el motivo"); return; }
  assert.ok(actual.tandas && actual.tandas.length > 0,
    "la beta " + VERSION + " sale sin nada que probar en el panel: escribe su tanda o deja `tandas:[]` para la automática");
  actual.tandas.forEach((g) => ["es", "en", "ca"].forEach((lg) => {
    const items = g.items && g.items[lg];
    assert.ok(Array.isArray(items) && items.length, g.id + ": sin pasos en " + lg);
    items.forEach((it, i) => assert.ok(String(it).startsWith((i + 1) + ". "), g.id + "/" + lg + ": paso " + (i + 1) + " sin numerar"));
  }));
});

t("ninguna beta desde la 4.26.268 se queda sin pruebas (las veinte perdidas vuelven)", () => {
  const vacias = notas.filter((n) => /^4\.26\.\d+$/.test(n.v) && +n.v.split(".")[2] >= 268
    && !fuente.find((s) => s.v === n.v).sinPruebas && !(n.tandas && n.tandas.length)).map((n) => n.v);
  assert.deepEqual(vacias, []);
});

t("el panel del bundle enseña la tanda automática de la versión que corre", () => {
  const cli = loadPureLogicFromFile();
  cli.RELEASE_NOTES = notas;
  cli.window._mcProdEntregas = null; cli.window._mcProdApkRevisiones = null;
  const pack = cli.betaChecklist(VERSION, "4.26.267", 9999);
  const ids = Array.from(pack.tandas, (g) => String(g.id));
  assert.ok(ids.some((id) => id.startsWith(VERSION + "/")), "el panel no trae nada de la " + VERSION + ": " + ids.join(", "));
  // Lo que ya está en producción se retira por versión: no se le pide probar lo publicado.
  const prod = cli.betaChecklist(VERSION, VERSION, 9999);
  assert.equal(Array.from(prod.tandas).filter((g) => String(g.id).includes("/pruebas-")).length, 0);
});

t("tanda escrita a mano manda; `sinPruebas` y las antiguas no estrenan automática", () => {
  const items = { es: ["Algo nuevo."], en: ["Something new."], ca: ["Una cosa nova."] };
  assert.equal(betaAutoTanda({ v: "4.26.300", t: { es: "X" }, items, tandas: [{ id: "a" }] }), null);
  assert.equal(betaAutoTanda({ v: "4.26.300", t: { es: "X" }, items, tandas: [], sinPruebas: "solo tooling" }), null);
  assert.equal(betaAutoTanda({ v: "4.26.267", t: { es: "X" }, items, tandas: [] }), null);
  const auto = betaAutoTanda({ v: "4.27.0", t: { es: "X", en: "Y", ca: "Z" }, items, tandas: [] });
  assert.equal(auto.id, "pruebas-4.27.0");
  assert.deepEqual(auto.items.es, ["1. Comprueba: Algo nuevo."]);
  assert.deepEqual(auto.items.ca, ["1. Comprova: Una cosa nova."]);
});

t("la entrega publicada registra la prueba automática sin pedirle alcance", () => {
  const d = betaDelivery(notas);
  assert.ok(d.pruebas["pruebas-" + VERSION], "beta-delivery.json sin la prueba de la " + VERSION);
  assert.equal(Object.hasOwn(d.web, "pruebas-" + VERSION), false, "una automática no acredita código");
});

console.log(failed ? `\n${failed} fallo(s)` : "\nbeta-pruebas-cada-beta: OK");
process.exit(failed ? 1 : 0);
