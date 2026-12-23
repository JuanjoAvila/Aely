#!/usr/bin/env node
/**
 * 23/12/2026, pedido por la familia: no encontraban «medicinas», «podología» ni «un café». Estaban (o debían
 * estar) DENTRO de Salud y de Bares. Buscar mira dentro, por nombre y por sinónimo. Nada se pone solo.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const cli = loadPureLogicFromFile();
const ev = (x) => vm.runInNewContext(x, cli);
const LANG = ev("LANG");
for (const l of ["en", "ca"]) LANG[l] = Object.assign({}, LANG[l], JSON.parse(fs.readFileSync(`public/i18n/${l}.json`, "utf8")));
const plano = (x) => JSON.parse(JSON.stringify(x));
const IDS = Array.from(ev("XC")).map((c) => c.id);

let failed = 0;
function t(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); }
  catch (e) { failed++; console.error(`  ✗ ${name}\n      ${e.message}`); }
}
const enIdioma = (l, fn) => { ev(`CURLANG=${JSON.stringify(l)}`); try { return fn(); } finally { ev('CURLANG="es"'); } };
const busca = (q, ids = IDS) => plano(cli.buscaCategorias(q, ids)).map((r) => r.cat + (r.sub ? "/" + r.sub : ""));
console.log("categorias-buscar");

t("las que piden están, y Farmacia conserva su id", () => {
  for (const [c, s] of [["salud", "podologia"], ["salud", "parafarmacia"], ["salud", "farmacia"], ["bares", "tapas"], ["bares", "cafe"], ["bares", "restaurante"]])
    assert.equal(cli.resolveSub(c, s), s);
  assert.equal(cli.subName("farmacia"), "Farmacia y medicinas");
});

const CASOS = {
  es: { medicinas: "salud/farmacia", MEDICINA: "salud/farmacia", pastillas: "salud/farmacia", "podólogo": "salud/podologia", podologa: "salud/podologia",
    parafarmacia: "salud/parafarmacia", "caña": "bares/tapas", cervezas: "bares/tapas", tapas: "bares/tapas", "un café": "bares/cafe", desayuno: "bares/cafe",
    desayunos: "bares/cafe", bar: "bares", bares: "bares", salud: "salud", farm: "salud/farmacia" },
  en: { medicines: "salud/farmacia", podiatrist: "salud/podologia", beer: "bares/tapas", breakfast: "bares/cafe", "a coffee": "bares/cafe" },
  ca: { medicaments: "salud/farmacia", "podòleg": "salud/podologia", canya: "bares/tapas", esmorzar: "bares/cafe", "un cafè": "bares/cafe", tapes: "bares/tapas" },
};
for (const l of Object.keys(CASOS)) t(`${l}: cada palabra lleva la suya la primera`, () => enIdioma(l, () => {
  for (const q in CASOS[l]) assert.equal(busca(q)[0], CASOS[l][q], q);
}));

t("solo ofrece las principales de quien pregunta; vacío y desconocido no dan nada", () => {
  assert.deepEqual(busca("medicinas", ["bares"]), []);
  for (const q of ["", "   ", "¿?", "zzzz", "[", "\\"]) assert.deepEqual(busca(q), [], q);
});
t("con varias palabras tienen que casar todas, y un trozo de en medio pide tres letras", () => {
  assert.deepEqual(busca("medicinas zzzz"), []);
  assert.ok(busca("mercado").includes("super"));
  assert.ok(!busca("er").includes("super"));
});
t("los sinónimos apuntan a ids que existen, en los tres idiomas y con los mismos ids", () => {
  const claves = {};
  for (const l of ["es", "en", "ca"]) enIdioma(l, () => { claves[l] = Object.keys(cli.catSinonimos()).sort(); });
  assert.deepEqual(claves.en, claves.es); assert.deepEqual(claves.ca, claves.es);
  const subs = new Set(Object.values(ev("SUBCATS")).flat());
  for (const k of claves.es) assert.ok(k[0] === "@" ? ev(`catOf("${k.slice(1)}").id`) === k.slice(1) : subs.has(k), k);
});

const g = (id, merchant, category, mas) => Object.assign({ id, merchant, category, amount: 10, date: "2026-12-23T09:00:00Z", source: "auto" }, mas);
t("la principal que sale hoy no cambia por las palabras nuevas", () => {
  // Foto de la 4.26.337.
  const FOTO = { "Farmacia Sol": "salud", "Podologo Ruiz": "salud", Parafarmacia: "salud", medicinas: "otros", "Podologia Ruiz": "otros", "Bar Pepe": "bares", "un cafe": "bares", "cana": "otros", cerveza: "otros" };
  for (const m in FOTO) assert.equal(cli.categoryOfNewMerchant(m), FOTO[m], m);
});
t("con los idiomas de la versión anterior en caché, lo nuevo se lee y se encuentra igual", () => {
  const quita = ["sub_tapas", "sub_podologia", "sub_parafarmacia", "cat_sinonimos"];
  for (const [l, tapas, q] of [["es", "Bares y tapas", "medicinas"], ["en", "Bars & tapas", "medicines"], ["ca", "Bars i tapes", "medicaments"]]) {
    const de = LANG[l], es = LANG.es; LANG[l] = Object.assign({}, de); LANG.es = l === "es" ? LANG[l] : Object.assign({}, es);
    for (const k of quita) { delete LANG[l][k]; delete LANG.es[k]; }
    try { enIdioma(l, () => { assert.equal(cli.subName("tapas"), tapas); assert.equal(busca(q)[0], "salud/farmacia"); assert.equal(busca("podol")[0] || busca("podia")[0], "salud/podologia"); }); }
    finally { LANG.es = es; LANG[l] = de; }
  }
});
t("un móvil sin las subs nuevas no las borra al tocar otro gasto, y al volver siguen", () => {
  const p = g("1", "Podólogo Ruiz", "salud"), f = g("2", "Farmacia Sol", "salud"), m = cli.subPon({}, p, "podologia");
  const viejo = loadPureLogicFromFile();
  vm.runInNewContext('SUBCATS.salud=["farmacia","dentista","optica","medico","fisio","psicologo","analisis"]', viejo);
  assert.equal(viejo.subOf(p, { subcats: m }), null); assert.equal(viejo.subEtiqueta(p, { subcats: m }), "");
  assert.equal(cli.subOf(p, { subcats: viejo.subPon(m, f, "farmacia") }), "podologia");
});

if (failed) { console.error(`\n${failed} fallo(s)`); process.exit(1); }
