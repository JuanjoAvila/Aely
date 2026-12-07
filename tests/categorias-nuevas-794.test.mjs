#!/usr/bin/env node
/**
 * #794 (05/12, «Si dale»): Ropa y calzado, Seguros, Deporte y Comisiones bancarias (Coche ya existía).
 * Solo las ALTAS caen en ellas: lo guardado no se mueve (autoCategory igual que antes), lo elegido a
 * mano manda, y no roban al Supermercado ni a los Recibos de verdad. App y servidor dicen lo mismo.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const src = fs.readFileSync(path.join(root, "supabase/functions/_shared/ingest_logic.ts"), "utf8");
const js = transformSync(src, { loader: "ts", format: "esm" }).code;
const { categorizar } = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
const cli = loadPureLogicFromFile();
const ev = (x) => vm.runInNewContext(x, cli);

let failed = 0;
function t(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); }
  catch (e) { failed++; console.error(`  ✗ ${name}\n      ${e.message}`); }
}
console.log("categorias-nuevas-794");

const ALTAS = [
  ["ZARA ESPANA SA", "ropa"], ["Primark Barcelona", "ropa"], ["PULL&BEAR 123", "ropa"], ["H&M Diagonal", "ropa"],
  ["Zapateria Lopez", "ropa"], ["Massimo Dutti", "ropa"], ["Deichmann", "ropa"],
  ["MAPFRE SEGUROS", "seguros"], ["Linea Directa Aseguradora", "seguros"], ["Recibo poliza hogar", "seguros"], ["Allianz", "seguros"],
  ["BASIC FIT SPAIN", "deporte"], ["Gimnasio Municipal", "deporte"], ["Decathlon Sant Boi", "deporte"], ["Synergym", "deporte"], ["Holmes Place", "deporte"],
  ["COMISION MANTENIMIENTO", "comisiones"], ["Comisión por descubierto", "comisiones"], ["Cuota anual tarjeta", "comisiones"], ["Comissió de manteniment", "comisiones"],
  ["Taller Garcia ITV", "coche"],
];
// Vodafone, Movistar y Netflix: desde la taxonomía del 06/12 van a Teléfono y Suscripciones (también solo altas).
const NO_ROBAN = [
  ["Mercadona", "super"], ["Lidl", "super"], ["Carrefour Market", "super"], ["Vodafone", "telefonia"], ["Movistar", "telefonia"],
  ["Securitas Direct", "recibos"], ["Zara Home", "compras"], ["Amazon", "compras"], ["Netflix", "suscripciones"], ["Sports Bar Pepe", "bares"],
  ["Sanitas", "salud"], ["Comisiones Obreras", "otros"], ["Diego Fito", "otros"], ["Seguridad Social", "tasas"],
];

t("las altas caen en su categoría nueva, en la app y en el servidor", () => {
  const mal = [];
  for (const [m, e] of ALTAS) {
    const app = cli.categoryOfNewMerchant(m), srv = categorizar(m);
    if (app !== e || srv !== e) mal.push(`«${m}» app=${app} srv=${srv} (debería ${e})`);
  }
  assert.deepEqual(mal, []);
});

t("no roban al súper, a los recibos ni a lo que ya era otra cosa", () => {
  const mal = [];
  for (const [m, e] of NO_ROBAN) {
    const app = cli.categoryOfNewMerchant(m), srv = categorizar(m);
    if (app !== e || srv !== e) mal.push(`«${m}» app=${app} srv=${srv} (debería ${e})`);
  }
  assert.deepEqual(mal, []);
});

t("lo guardado no cambia: autoCategory (relectura y migrate) no conoce las nuevas", () => {
  const antes = [["ZARA ESPANA SA", "compras"], ["MAPFRE SEGUROS", "recibos"], ["BASIC FIT SPAIN", "ocio"], ["COMISION MANTENIMIENTO", "otros"]];
  for (const [m, e] of antes) assert.equal(cli.autoCategory(m), e, m);
  for (const id of ["ropa", "seguros", "deporte", "comisiones"]) {
    assert.ok(!ev("KW")[id], `KW.${id} movería el histórico`);
    assert.equal(cli.resolveCategory(id, "Mercadona"), id, `una fila guardada como ${id} se queda`);
  }
});

t("la elegida a mano nunca se pisa", () => {
  ev("USER_OVERRIDES={'zara espana sa':'regalos'}");
  try { assert.equal(cli.categoryOfNewMerchant("ZARA ESPANA SA"), "regalos"); }
  finally { ev("USER_OVERRIDES={}"); }
  assert.equal(cli.sugerenciaApuntar({ concepto: "Primark", tocadaAMano: true }).kwCat, null);
  assert.equal(cli.sugerenciaApuntar({ concepto: "Primark" }).kwCat, "ropa");
});

t("están en el catálogo con icono, color y nombre en es/en/ca", () => {
  const i18n = fs.readFileSync(path.join(root, "src/modules/01-i18n.js"), "utf8");
  for (const id of ["ropa", "seguros", "deporte", "comisiones", "coche"]) {
    const c = ev("CAT")[id];
    assert.ok(c && c.icon && /^#[0-9A-F]{6}$/i.test(c.color), id);
    assert.ok(ev("XC").some((x) => x.id === id), `${id} se puede elegir`);
    assert.equal((i18n.match(new RegExp(`[ {,]cat_${id}:"`, "g")) || []).length, 3, `cat_${id} en 3 idiomas`);
  }
});

if (failed) { console.error(`\n${failed} fallo(s)`); process.exit(1); }
console.log("OK");
