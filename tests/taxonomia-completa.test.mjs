#!/usr/bin/env node
/**
 * TAXONOMÍA COMPLETA (06/12, «todas y mas… que no se me escape nada»): ocho categorías nuevas solo para
 * ALTAS (vivienda, telefonia, suscripciones, juego, tabaco, hijos, donaciones, autonomo), subs para casi
 * todas las principales y los ingresos, y tres fallos de palabra clave que ya salían mal (PokerStars en
 * bares, Grimaldi en el súper, BiciMAD en salud). Préstamos va como subs de Deudas, no como categoría.
 * Lo guardado no cambia: `autoCategory` (relectura y migrate) dice lo mismo que antes. App y servidor igual.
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
console.log("taxonomia-completa");

const NUEVAS = ["vivienda", "telefonia", "suscripciones", "juego", "tabaco", "hijos", "donaciones", "autonomo"];
// [comercio, alta nueva, lo que dice HOY autoCategory (relectura del histórico)]
const ALTAS = [
  ["Comunidad de propietarios Mallorca 12", "vivienda", "recibos"], ["Recibo hipoteca", "vivienda", "otros"], ["Fotocasa", "vivienda", "otros"],
  ["Alquiler vivienda diciembre", "vivienda", "recibos"], ["Bluespace trastero", "vivienda", "otros"],
  ["Movistar", "telefonia", "recibos"], ["VODAFONE ESPANA SAU", "telefonia", "recibos"], ["Digi Mobil", "telefonia", "recibos"],
  ["Jazztel", "telefonia", "recibos"], ["ADAMO TELECOM IBERIA", "telefonia", "recibos"], ["Orange Espana", "telefonia", "recibos"],
  ["Netflix.com", "suscripciones", "ocio"], ["Spotify AB", "suscripciones", "ocio"], ["Disney Plus", "suscripciones", "ocio"],
  ["Disney+", "suscripciones", "ocio"], ["Movistar Plus", "suscripciones", "ocio"], ["Amazon Prime", "suscripciones", "ocio"], ["Dropbox", "suscripciones", "ocio"],
  ["Loterias y Apuestas del Estado", "juego", "otros"], ["Bet365", "juego", "otros"], ["Sportium Apuestas", "juego", "ocio"],
  ["RETABET", "juego", "otros"], ["Gran Casino Barcelona", "juego", "otros"], ["Juegos ONCE", "juego", "mascotas"],
  ["Estanco n 5", "tabaco", "otros"], ["Expendeduria de tabacos 12", "tabaco", "otros"], ["IQOS store", "tabaco", "otros"],
  ["Guarderia Patitos", "hijos", "educacion"], ["Escola bressol El Niu", "hijos", "educacion"], ["Juguettos", "hijos", "otros"],
  ["Kids&Us Sants", "hijos", "otros"], ["AMPA Escola Pia", "hijos", "educacion"],
  ["Cruz Roja Espanola", "donaciones", "otros"], ["Unicef Comite", "donaciones", "otros"], ["Patreon", "donaciones", "otros"],
  ["Cuota autonomos", "autonomo", "otros"], ["TGSS RETA", "autonomo", "tasas"], ["Seguridad Social autonomos", "autonomo", "tasas"],
  ["Coworking Poblenou", "autonomo", "otros"], ["Holded", "autonomo", "otros"],
];
// Los tres fallos que ya había (rojo antes de esta tanda): solo cambia el alta, no el histórico.
const FALLOS = [["POKERSTARS", "juego", "bares"], ["GRIMALDI LINES", "viajes", "super"], ["BiciMAD", "transporte", "salud"]];
// Lo que NO se pueden llevar.
const NO_ROBAN = [
  ["Mercadona", "super"], ["Aldi Sant Boi", "super"], ["Securitas Direct", "recibos"], ["Alquiler coche Sixt", "transporte"],
  ["Seguridad Social", "tasas"], ["Gestoria Lopez", "tasas"], ["Reta Construcciones", "otros"], ["Discreta SL", "otros"],
  ["Guarderia canina Rex", "educacion"], ["Disneyland Paris", "ocio"], ["Telepizza", "bares"], ["Lampara Ikea", "hogar"],
  ["Restaurante Once", "bares"], ["Farmacia Cima", "salud"], ["ChatGPT Plus", "ia"], ["Steam", "gaming"],
  ["Hospital Cruz Roja", "salud"], ["Netflix", "suscripciones"], ["Comisiones Obreras", "otros"],
];

t("cada categoría nueva recoge sus altas, igual en la app y en el servidor", () => {
  const mal = [];
  for (const [m, e] of ALTAS) {
    const app = cli.categoryOfNewMerchant(m), srv = categorizar(m);
    if (app !== e || srv !== e) mal.push(`«${m}» app=${app} srv=${srv} (debería ${e})`);
  }
  assert.deepEqual(mal, []);
  for (const id of NUEVAS) assert.ok(ALTAS.some((a) => a[1] === id), `${id} sin caso`);
});

t("PokerStars, Grimaldi y BiciMAD ya no salen como bares, súper y salud al darse de alta", () => {
  const mal = [];
  for (const [m, e] of FALLOS) {
    const app = cli.categoryOfNewMerchant(m), srv = categorizar(m);
    if (app !== e || srv !== e) mal.push(`«${m}» app=${app} srv=${srv} (debería ${e})`);
  }
  assert.deepEqual(mal, []);
});

t("no roban lo que es de otra", () => {
  const mal = [];
  for (const [m, e] of NO_ROBAN) {
    const app = cli.categoryOfNewMerchant(m), srv = categorizar(m);
    if (app !== e || srv !== e) mal.push(`«${m}» app=${app} srv=${srv} (debería ${e})`);
  }
  assert.deepEqual(mal, []);
});

t("lo guardado no cambia: autoCategory, resolveCategory y KW no conocen nada de esto", () => {
  const mal = [];
  for (const [m, , hist] of ALTAS.concat(FALLOS)) {
    if (cli.autoCategory(m) !== hist) mal.push(`«${m}» histórico=${cli.autoCategory(m)} (era ${hist})`);
    if (cli.resolveCategory("otros", m) !== hist) mal.push(`«${m}» resolveCategory(otros)=${cli.resolveCategory("otros", m)}`);
  }
  assert.deepEqual(mal, []);
  for (const id of NUEVAS) {
    assert.ok(!ev("KW")[id], `KW.${id} movería el histórico`);
    assert.equal(cli.resolveCategory(id, "Mercadona"), id, `una fila guardada como ${id} se queda`);
  }
});

t("la elegida a mano manda y Apuntar sugiere las nuevas", () => {
  ev("USER_OVERRIDES={'netflix.com':'ocio'}");
  try { assert.equal(cli.categoryOfNewMerchant("Netflix.com"), "ocio"); }
  finally { ev("USER_OVERRIDES={}"); }
  assert.equal(cli.sugerenciaApuntar({ concepto: "Spotify" }).kwCat, "suscripciones");
  assert.equal(cli.sugerenciaApuntar({ concepto: "Estanco" }).kwCat, "tabaco");
  assert.equal(cli.sugerenciaApuntar({ concepto: "Estanco", tocadaAMano: true }).kwCat, null);
});

t("catálogo: icono y color propios, elegibles, nombre en es/en/ca", () => {
  const i18n = fs.readFileSync(path.join(root, "src/modules/01-i18n.js"), "utf8");
  const cats = ev("CATEGORIES");
  const especiales = ["INGRESO_CAT", "INVERSION_CAT", "TRASPASO_CAT", "DEUDA_CAT", "APORTE_HOGAR_CAT"].map(ev);
  for (const id of NUEVAS) {
    const c = ev("CAT")[id];
    assert.ok(c && c.icon && /^#[0-9A-F]{6}$/i.test(c.color), id);
    assert.ok(ev("XC").some((x) => x.id === id), `${id} se puede elegir`);
    const otras = cats.concat(especiales).filter((x) => x.id !== id);
    assert.ok(!otras.some((x) => x.icon === c.icon), `${id} repite icono`);
    assert.ok(!otras.some((x) => x.color.toUpperCase() === c.color.toUpperCase()), `${id} repite color`);
    assert.equal((i18n.match(new RegExp(`[ {,]cat_${id}:"`, "g")) || []).length, 3, `cat_${id} en 3 idiomas`);
  }
  assert.ok(!ev("CAT").prestamos, "préstamos no es categoría: son subs de Deudas");
});

t("subs: ids únicos, ninguno es id de categoría, todas las principales existen y Deudas lleva los préstamos", () => {
  const S = ev("SUBCATS");
  const ids = Object.values(S).flat();
  assert.equal(new Set(ids).size, ids.length, "id de sub repetido");
  assert.ok(ids.length >= 140, `solo ${ids.length} subs`);
  const catIds = ev("CATEGORIES").map((c) => c.id).concat(["ingreso", "inversion", "traspaso", "deudas", "hogar_aporte"]);
  for (const id of ids) assert.ok(catIds.indexOf(id) < 0, `sub ${id} se llama como una categoría`);
  for (const cat of Object.keys(S)) assert.ok(catIds.indexOf(cat) >= 0, `principal ${cat} no existe`);
  for (const id of NUEVAS) assert.ok(cli.subsOf(id).length >= 2, `${id} sin subs`);
  assert.deepEqual(Array.from(cli.subsOf("deudas")), ["cuota_prestamo", "financiacion", "tarjeta_credito", "intereses_deuda"]);
  assert.equal(cli.subsOf("ingreso").length, 15);
  assert.equal(cli.subsOf("super").length, 0, "el súper sigue sin subs");
  assert.equal(cli.resolveSub("ingreso", "nomina"), "nomina");
  assert.equal(cli.resolveSub("bares", "nomina"), null);
});

if (failed) { console.error(`\n${failed} fallo(s)`); process.exit(1); }
console.log("OK");
