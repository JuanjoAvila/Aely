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
/* Un móvil sin actualizar corrige un gasto con una de dentro que no conoce. `subPon` y `subRekey` tal cual en la 4.26.337. */
const v337 = loadPureLogicFromFile();
vm.runInNewContext(`SUBCATS.bares=["cafe","restaurante","delivery","comida_rapida","copas"];
  SUBCATS.salud=["farmacia","dentista","optica","medico","fisio","psicologo","analisis"];
  subLee=function(m,e){ return m[keyOfExpense(e)]; }; subSanea=function(m){ return m; };
  subPon=function(map,e,sub){
    const k=keyOfExpense(e),v=sub==null?null:resolveSub(e&&e.category,sub);
    if(sub!=null&&!v) return map;
    const out=Object.assign({},map||{});
    if(v) out[k]=v; else delete out[k];
    return out;
  };
  subRekey=function(s,old,next){
    const m=s&&s.subcats,k=old&&keyOfExpense(old),v=m&&typeof m==="object"&&k?m[k]:null;
    if(!v||!next||keyOfExpense(next)===k&&resolveSub(next.category,v))return s;
    const out=Object.assign({},m);delete out[k];
    const nv=resolveSub(next.category,v);if(nv)out[keyOfExpense(next)]=nv;
    return Object.assign({},s,{subcats:out});
  };`, v337);
t("un móvil sin las subs nuevas no las borra al tocar otro gasto, y al volver siguen", () => {
  const p = g("1", "Podólogo Ruiz", "salud"), f = g("2", "Farmacia Sol", "salud"), m = cli.subPon({}, p, "podologia");
  // Allí se lee la más parecida de las que conoce.
  assert.equal(v337.subOf(p, { subcats: m }), "medico");
  assert.equal(cli.subOf(p, { subcats: v337.subPon(m, f, "farmacia") }), "podologia");
});

const NUEVAS = [["salud", "podologia", "dentista"], ["salud", "parafarmacia", "dentista"], ["bares", "tapas", "restaurante"]], PAREJA = { podologia: "medico", parafarmacia: "farmacia", tapas: "cafe" };
const FILAS = { "a mano": { source: "manual" }, "del banco": { source: "ob", ent: "sabadell", extId: "r1" }, "del banco sin referencia": { source: "ob", ent: "sabadell" } };
const CORRIGE = { importe: { amount: 99 }, fecha: { date: "2026-09-01T12:00:00Z" }, nombre: { merchant: "Otro Nombre" } };
for (const fila in FILAS) t(`${fila}: la elegida aguanta que un móvil sin actualizar corrija el gasto, dos veces`, () => {
  for (const [cat, id] of NUEVAS) for (const que in CORRIGE) {
    const e = g("a1", "Consulta Inventada", cat, FILAS[fila]), e2 = Object.assign({}, e, CORRIGE[que]), e3 = Object.assign({}, e2, { amount: 7 });
    const s = v337.subRekey(v337.subRekey({ subcats: cli.subPon({}, e, id) }, e, e2), e2, e3);
    assert.equal(cli.subOf(e3, s), id, `${id} ${que}`); assert.equal(v337.subOf(e3, s), PAREJA[id]);
    // De vuelta en el nuevo se corrige, se cambia y se quita como cualquiera, y no reaparece.
    const e4 = Object.assign({}, e3, { amount: -8 }), s4 = cli.subRekey(s, e3, e4);
    assert.equal(cli.subOf(e4, s4), id);
    assert.deepEqual(plano(cli.subPon(s4.subcats, e4, null)), {}, `${id} ${que}: al quitarla no queda resto`);
  }
});
t("lo que se elija después en el móvil sin actualizar gana, y corregirlo allí no trae la de antes", () => {
  for (const [cat, id, otra] of NUEVAS) {
    const e = g("a1", "Consulta Inventada", cat), e2 = Object.assign({}, e, { amount: 99 }), m = v337.subPon(cli.subPon({}, e, id), e, otra);
    assert.equal(cli.subOf(e, { subcats: m }), otra); assert.equal(cli.subOf(e2, v337.subRekey({ subcats: m }, e, e2)), otra);
    assert.deepEqual(Object.values(plano(cli.subRekey({ subcats: m }, e, e2).subcats)), [otra]);
  }
});
t("el mismo cargo leído por dos móviles con ids distintos conserva la suya, y quitarla en uno vale en los dos", () => {
  const e = g("a1", "Consulta Inventada", "salud", FILAS["del banco"]), b = Object.assign({}, e, { id: "b2", amount: 99 });
  const s = v337.subRekey({ subcats: cli.subPon({}, e, "podologia") }, Object.assign({}, e, { id: "b2" }), b);
  assert.equal(cli.subOf(b, s), "podologia"); assert.equal(cli.subOf(Object.assign({}, b, { id: "a1" }), { subcats: cli.subPon(s.subcats, b, null) }), null);
  // Elegir allí justo la que lee un móvil viejo tampoco deja la nueva en el otro.
  assert.equal(cli.subOf(Object.assign({}, b, { id: "a1" }), { subcats: cli.subPon(cli.subPon({}, Object.assign({}, b, { id: "a1" }), "podologia"), b, "medico") }), "medico");
  // La misma referencia en otro banco, o de signo contrario, es otro cargo: la marca no es suya.
  for (const otro of [{ ent: "caixabank" }, { amount: -99 }]) assert.notEqual(cli.subOf(Object.assign({}, b, otro), s), "podologia");
});
t("sin referencia, el mismo cargo con otro id la conserva; y elegir la que lee un móvil viejo no deja resto", () => {
  const e = g("a1", "Consulta Inventada", "salud", FILAS["del banco sin referencia"]), m = cli.subPon({}, e, "podologia");
  assert.equal(cli.subOf(Object.assign({}, e, { id: "b2" }), { subcats: m }), "podologia");
  assert.deepEqual(plano(cli.subPon(m, e, "medico")), { [cli.keyOfExpense(e)]: "medico" });
});
t("elegida con el cargo pendiente, sigue cuando se contabiliza con otra referencia", () => {
  const p = g("a1", "Consulta Inventada", "salud", Object.assign({}, FILAS["del banco"], { obPending: true })), b = Object.assign({}, p, { id: "b2", extId: "r2", obPendingRef: "r1", obPending: undefined, amount: 30 });
  assert.equal(cli.subOf(b, { subcats: v337.subRekey({ subcats: cli.subPon({}, p, "podologia") }, p, b).subcats }), "podologia");
});
t("elegida antes de tener referencia, sigue al llegar, y se quita", () => {
  const e = g("a1", "Consulta Inventada", "salud", FILAS["del banco sin referencia"]), b = Object.assign({}, e, { extId: "r1", amount: 30 }), s = { subcats: v337.subRekey({ subcats: cli.subPon({}, e, "podologia") }, e, b).subcats };
  assert.equal(cli.subOf(b, s), "podologia"); assert.deepEqual(plano(cli.subPon(s.subcats, b, null)), {});
});
/* Quitar una no puede resucitar otra (23/12/2026). A, al día, elige Podología; B, sin actualizar, elige Farmacia y
   luego la quita: volvía Podología en los tres, también al actualizarse B y en un móvil recién instalado (C). */
function casa(cat, id, fila, orden) {
  const nube = { filas: [plano(g("a1", "Consulta Inventada", cat, FILAS[fila]))], blob: null, rev: 0 };
  let reloj = Date.parse("2026-12-23T10:00:00Z");
  const movil = (c, state = { expenses: [], subcats: {}, _savedAt: 1 }) => {
    const m = { state }, e = () => m.state.expenses[0];
    const pon = (x) => { m.state = Object.assign({}, m.state, plano(x), { _savedAt: reloj += 1000 }); };
    const estado = () => { if (!nube.blob) return; const s = m.state, r = plano(nube.blob), mas = s._savedAt > r._savedAt, y = c.estadoSyncPull(s, r, "u1", nube.rev, !!s._stateSync, mas);
      const o = mas ? Object.assign({}, s) : Object.assign({}, s, r); if (y.fusion) for (const k of y.fusion.claves) o[k] = y.fusion.estado[k];
      m.state = Object.assign(o, { _stateSync: y._stateSync, expenses: s.expenses }); };
    const filas = () => { m.state = Object.assign({}, m.state, { expenses: plano(nube.filas) }); };
    m.sinc = () => { if (orden === "claves antes") { estado(); filas(); } else { filas(); estado(); }
      const x = { subcats: plano(m.state.subcats), _savedAt: m.state._savedAt }; if (nube.blob && JSON.stringify(nube.blob.subcats) === JSON.stringify(x.subcats)) return;
      nube.blob = x; nube.rev++; m.state = m.state._stateSync ? c.estadoSyncAck(m.state, "u1", x, m.state._stateSync.revision, nube.rev) : Object.assign({}, m.state, { _stateSync: c.estadoSyncPull(null, x, "u1", nube.rev)._stateSync }); };
    m.sub = (v) => pon({ subcats: c.subPon(m.state.subcats, e(), v) });
    m.cambia = (x) => { const n = Object.assign({}, e(), x), s = c.subRekey(m.state, e(), n); pon({ expenses: [n], subcats: s.subcats }); nube.filas = [plano(n)]; };
    m.ve = () => c.subOf(e(), m.state); m.estado = () => plano(m.state);
    return m;
  };
  const a = movil(cli), b = movil(v337), v = () => { for (let i = 0; i < 2; i++) { a.sinc(); b.sinc(); } };
  v(); a.sub(id); v();
  return { a, b, v, fin: () => { v(); const antes = a.ve(), b2 = movil(cli, b.estado()); a.sinc(); b2.sinc(); a.sinc(); b2.sinc(); const c = movil(cli); c.sinc(); c.sinc(); return [antes, a.ve(), b2.ve(), c.ve()]; } };
}
const HISTORIAS = {
  "elige otra y la quita": [(m, o) => m.b.sub(o), (m) => m.b.sub(null), () => null],
  "la quita": [(m) => m.b.sub(null), () => null],
  "elige otra y no la quita": [(m, o) => m.b.sub(o), (m, o) => o],
  "la quita y luego elige la que allí se lee": [(m) => m.b.sub(null), (m, o, p) => m.b.sub(p), (m, o, p) => p],
  "elige otra y luego la que allí se lee": [(m, o) => m.b.sub(o), (m, o, p) => m.b.sub(p), (m, o, p) => p],
  "cambia la principal y vuelve": [(m) => m.b.cambia({ category: "coche" }), (m, o, p, cat) => m.b.cambia({ category: cat }), () => null],
  "corrige el importe": [(m) => m.b.cambia({ amount: 99 }), (m, o, p, cat, id) => id],
  "corrige, elige otra y la quita": [(m) => m.b.cambia({ amount: 99 }), (m, o) => m.b.sub(o), (m) => m.b.sub(null), () => null],
  "la quita y el móvil al día la vuelve a elegir": [(m) => m.b.sub(null), (m, o, p, cat, id) => m.a.sub(id), (m, o, p, cat, id) => id],
  "el móvil al día elige otra y allí la quitan": [(m, o) => m.a.sub(o), (m) => m.b.sub(null), () => null],
  "el móvil al día elige la pareja y allí corrigen": [(m, o, p) => m.a.sub(p), (m) => m.b.cambia({ amount: 99 }), (m, o, p) => p],
};
for (const h in HISTORIAS) t(`en un móvil sin actualizar (${h}): lo mismo en los tres, y sigue al actualizarlo`, () => {
  for (const [cat, id, otra] of NUEVAS) for (const fila in FILAS) for (const orden of ["claves antes", "filas antes"]) {
    const m = casa(cat, id, fila, orden), pasos = HISTORIAS[h], da = (f) => f(m, otra, PAREJA[id], cat, id);
    for (const p of pasos.slice(0, -1)) { da(p); m.v(); }
    const q = da(pasos[pasos.length - 1]); assert.deepEqual(m.fin(), [q, q, q, q], `${id}, ${fila}, ${orden}`);
  }
});
t("con la fila corregida convive la de antes: basta con que a una le valga la marca", () => {
  const e = g("a1", "Consulta Inventada", "salud", FILAS["del banco sin referencia"]), e2 = Object.assign({}, e, { amount: 32 });
  const m = plano(v337.subRekey({ subcats: cli.subPon({}, e, "podologia") }, e, e2).subcats);
  for (const filas of [[e, e2], [e2, e]]) assert.equal(cli.subOf(e2, { subcats: cli.subSanea(m, filas) }), "podologia");
});
t("las que ya existían se guardan exactamente como en la 4.26.337", () => {
  for (const [cat, , sub] of NUEVAS) for (const fila in FILAS) {
    const e = g("a1", "Consulta Inventada", cat, FILAS[fila]), e2 = Object.assign({}, e, { amount: 99 }), m = plano(cli.subPon({}, e, sub));
    assert.deepEqual(m, plano(v337.subPon({}, e, sub))); assert.deepEqual(plano(cli.subRekey({ subcats: m }, e, e2)), plano(v337.subRekey({ subcats: m }, e, e2)));
    const x = Object.assign({}, e, { category: "coche" }); assert.deepEqual(plano(cli.subRekey({ subcats: cli.subPon({}, e, "podologia") }, e, x).subcats), {});
  }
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
    const subeCat=function(e,c){ __nube.push(c); };
    ${entre("  const setSub=function(", "  // Durable en la tabla")}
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
t("cambiar la principal en este móvil no deja que vuelva sola la que un móvil viejo dejó marcada", () => {
  const fila = banco({ category: "otros" }), m = cli.subPon({}, banco(), "podologia"); delete m[cli.keyOfExpense(fila)];
  assert.ok(Object.keys(m).length); const r = elige("salud", null, { fila, subs: m }); assert.deepEqual([r.cat, r.sub], ["salud", null]);
  assert.deepEqual(Object.keys(plano(cli.subSanea(r.subcats, [Object.assign({}, fila, { category: "salud" })]))), [], "y al sincronizar no queda resto");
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
