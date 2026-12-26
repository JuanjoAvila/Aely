#!/usr/bin/env node
/**
 * 23/12/2026, pedido por la familia: no encontraban «medicinas» ni «un café». Estaban DENTRO
 * de Salud y de Bares. Buscar mira dentro, por nombre y por sinónimo. Nada se pone solo.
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
  for (const [c, s] of [["salud", "farmacia"], ["bares", "cafe"], ["bares", "restaurante"]])
    assert.equal(cli.resolveSub(c, s), s);
  assert.equal(cli.subName("farmacia"), "Farmacia y medicinas");
});

const CASOS = {
  es: { medicinas: "salud/farmacia", MEDICINA: "salud/farmacia", pastillas: "salud/farmacia", "podólogo": "salud", podologa: "salud",
    parafarmacia: "salud", "caña": "bares", cervezas: "bares", tapas: "bares", "un café": "bares/cafe", desayuno: "bares/cafe",
    desayunos: "bares/cafe", bar: "bares", bares: "bares", salud: "salud", farm: "salud/farmacia" },
  en: { medicines: "salud/farmacia", podiatrist: "salud", beer: "bares", breakfast: "bares/cafe", "a coffee": "bares/cafe" },
  ca: { medicaments: "salud/farmacia", "podòleg": "salud", canya: "bares", esmorzar: "bares/cafe", "un cafè": "bares/cafe", tapes: "bares" },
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
  for (const [l, q, pie] of [["es", "medicinas", "podólogo"], ["en", "medicines", "podiatrist"], ["ca", "medicaments", "podòleg"]]) {
    const de = LANG[l], es = LANG.es; LANG[l] = Object.assign({}, de); LANG.es = l === "es" ? LANG[l] : Object.assign({}, es);
    delete LANG[l].cat_sinonimos; delete LANG.es.cat_sinonimos;
    try { enIdioma(l, () => { assert.equal(busca(q)[0], "salud/farmacia"); assert.equal(busca(pie)[0], "salud"); }); }
    finally { LANG.es = es; LANG[l] = de; }
  }
});
t("ninguna búsqueda lleva a una de dentro que la 4.26.337 no tenga", () => {
  // Un id nuevo elegido a mano se perdía al corregir ese gasto en un móvil sin actualizar.
  assert.deepEqual(plano(ev("SUBCATS")).bares, ["cafe", "restaurante", "delivery", "comida_rapida", "copas"]);
  assert.deepEqual(plano(ev("SUBCATS")).salud, ["farmacia", "dentista", "optica", "medico", "fisio", "psicologo", "analisis"]);
});

/* Principal y de dentro van juntas: o las dos o ninguna. Con las funciones REALES de Gastos (setSub, setCat y lo
   que hace la hoja «Todas» de Modificar al elegir); solo se sustituyen React y la nube. */
const gastos = fs.readFileSync("src/modules/04-tab-gastos.js", "utf8").replace(/\r\n/g, "\n");
const entre = (a, b) => { const i = gastos.indexOf(a), j = gastos.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return gastos.slice(i, j); };
const ancla = "items:catList,selected:exp.category,onPick:", desde = gastos.lastIndexOf(ancla) + ancla.length;
const alElegir = gastos.slice(desde, gastos.indexOf("}}),", desde) + 1);
const banco = (mas) => g("550e8400-e29b-41d4-a716-446655440000", "Farmacia ficticia", "salud", Object.assign({ amount: 31, source: "ob", ent: "caixabank" }, mas));
function elige(cat, sub, { fila = banco(), sFila, subs, ocupada = "" } = {}) {
  cli.__s = plano({ expenses: sFila === null ? [] : [sFila || fila], subcats: subs || cli.subPon({}, fila, "farmacia"), _historyOwner: "u" });
  cli.__exp = fila; cli.__nube = []; cli.__retiradas = 0;
  const antes = plano(cli.__s);
  ev(`(function(){ const exp=__exp, set=function(f){ __s=f(__s); }, showToast=null, recognizeWithdrawal=function(){ __retiradas++; };
    const withdrawalPending={current:${ocupada === "retirada" ? "{[exp.id]:true}" : "{}"}}, sourceActionBusy=function(id){ return ${ocupada === "accion"}&&id===exp.id; };
    const cloud={enabled:function(){ return true; },setExpenseCat:function(e,c){ __nube.push(c); return Promise.resolve(0); }};
    ${entre("  const setSub=function(", "  // `sub`: la de dentro elegida a la vez")}
    ${entre("  const setCat=function(", "\n  };\n")}\n  };
    return ${alElegir}; })()`)(cat, sub);
  const e = plano(cli.__s).expenses[0];
  return { cat: e && e.category, sub: e && cli.subOf(e, cli.__s), subcats: plano(cli.__s.subcats), igual: JSON.stringify(plano(cli.__s)) === JSON.stringify(antes), nube: plano(cli.__nube), retiradas: cli.__retiradas };
}
for (const ocupada of ["accion", "retirada"]) t(`con una operación en curso (${ocupada}) elegir no cambia nada: ni la principal ni la de dentro`, () => {
  for (const [c, s] of [["bares", "cafe"], ["salud", "dentista"], ["bares", null], ["salud", null]]) {
    const r = elige(c, s, { ocupada });
    assert.deepEqual([r.cat, r.sub, r.igual, r.nube.length], ["salud", "farmacia", true, 0], `${c}/${s}`);
  }
});
t("sin nada en curso se ponen las dos, y solo la principal limpia la de antes", () => {
  for (const [c, s] of [["bares", "cafe"], ["salud", "dentista"], ["bares", null], ["coche", "taller"]]) {
    const r = elige(c, s); assert.deepEqual([r.cat, r.sub, r.nube], [c, s, [c]], `${c}/${s}`); assert.equal(Object.keys(r.subcats).length, s ? 1 : 0);
  }
  // Volver a tocar su misma principal no quita la que ya tenía, como hasta ahora.
  assert.equal(elige("salud", null).sub, "farmacia");
});
t("la de dentro se guarda en el gasto de ahora, no en el que se pintó", () => {
  const r = elige("bares", "cafe", { sFila: banco({ merchant: "Farmacia renombrada" }), subs: {} });
  assert.deepEqual([r.cat, r.sub], ["bares", "cafe"]); assert.equal(Object.keys(r.subcats).length, 1);
});
t("si el gasto ya no está, no queda apuntada ninguna de dentro", () => {
  assert.deepEqual(elige("bares", "cafe", { sFila: null, subs: {} }).subcats, {});
});
t("una retirada de efectivo va por su confirmación y no toca la de dentro", () => {
  const r = elige("traspaso", null); assert.deepEqual([r.retiradas, r.cat, r.sub, r.igual], [1, "salud", "farmacia", true]);
});
t("una de dentro que no es de esa principal no se guarda", () => {
  const r = elige("bares", "dentista"); assert.deepEqual([r.cat, r.sub, Object.keys(r.subcats).length], ["bares", null, 0]);
});

if (failed) { console.error(`\n${failed} fallo(s)`); process.exit(1); }
