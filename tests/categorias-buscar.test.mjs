#!/usr/bin/env node
/**
 * 23/12/2026, pedido por la familia: no encontraban «medicinas», «podología» ni «un café». Estaban (o debían
 * estar) DENTRO de Salud y de Bares. Buscar mira dentro, por nombre y por sinónimo; y al entrar un gasto nuevo
 * la de dentro se pone sola, sin mover jamás la principal ni lo ya guardado.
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
t("los sinónimos apuntan a ids que existen, en los tres idiomas y con los mismos ids", () => {
  const claves = {};
  for (const l of ["es", "en", "ca"]) enIdioma(l, () => { claves[l] = Object.keys(cli.catSinonimos()).sort(); });
  assert.deepEqual(claves.en, claves.es); assert.deepEqual(claves.ca, claves.es);
  const subs = new Set(Object.values(ev("SUBCATS")).flat());
  for (const k of claves.es) assert.ok(k[0] === "@" ? ev(`catOf("${k.slice(1)}").id`) === k.slice(1) : subs.has(k), k);
});

const g = (id, merchant, category, mas) => Object.assign({ id, merchant, category, amount: 10, date: "2026-12-23T09:00:00Z", source: "auto" }, mas);
t("sub sola: la que dice el nombre, bajo la principal que ya tiene", () => {
  const casos = [["salud", "FARMACIA COLLADO 0453", "farmacia"], ["salud", "Parafarmacia Sol", "parafarmacia"], ["salud", "Podólogo Ruiz", "podologia"],
    ["bares", "Bar Pepe", "tapas"], ["bares", "Cafetería Luna", "cafe"], ["bares", "un café", "cafe"], ["bares", "Restaurante Mar", "restaurante"],
    ["bares", "Bar Restaurante Mar", null], ["bares", "PASTABAR BARCELONA", null], ["salud", "Bar Pepe", null], ["super", "Farmacia Sol", null], ["salud", "", null], ["salud", null, null]];
  for (const [c, m, s] of casos) assert.equal(cli.subDeAlta(c, m), s, c + " " + m);
});
t("la principal que sale hoy no cambia por las palabras nuevas", () => {
  // Foto de la 4.26.335.
  const FOTO = { "Farmacia Sol": "salud", "Podologo Ruiz": "salud", Parafarmacia: "salud", medicinas: "otros", "Podologia Ruiz": "otros", "Bar Pepe": "bares", "un cafe": "bares", "cana": "otros", cerveza: "otros" };
  for (const m in FOTO) assert.equal(cli.categoryOfNewMerchant(m), FOTO[m], m);
});
t("altas del banco: no pisa la que haya, no toca ingresos ni las filas", () => {
  const a = g("1", "Farmacia Sol", "salud"), b = g("2", "Farmacia Luna", "salud"), c = g("3", "Farmacia Mar", "salud", { amount: -5 });
  const antes = JSON.stringify([a, b, c]), m0 = cli.subPon({}, b, "optica");
  const m = cli.subsDeAltas(m0, [a, b, c]);
  assert.equal(cli.subOf(a, { subcats: m }), "farmacia"); assert.equal(cli.subOf(b, { subcats: m }), "optica");
  assert.equal(Object.keys(m).length, 2); assert.equal(JSON.stringify([a, b, c]), antes);
  assert.equal(cli.subsDeAltas(m0, [c, g("4", "Tienda", "compras")]), m0, "sin nada que poner, el mismo mapa");
  assert.equal(cli.subsDeAltas(undefined, []), undefined);
});
/* REGLA ÚNICA (23/12/2026): la de dentro se pone sola donde NACE el gasto, y lo que elige la persona no se
   deshace. Dos móviles con el importador y la fusión de verdad. */
const bancoTx = (id, date, merchant) => ({ ent: "sabadell", id, date, amount: 12, merchant, status: "BOOK", acc: "A" });
const BASE = () => ({ _savedAt: 1, settings: { expenseBanks: ["sabadell"] }, accounts: [{ ent: "sabadell", role: "diario", spendFrom: true, value: 100 }],
  expenses: [g("o", "Super Luz", "super", { ent: "sabadell" })], fixed: [], debts: [], goals: [], deleted: [], subcats: {} });
// Como `sync` en 11: importa y, a las altas, la de dentro.
const importa = (s, tx) => { const add = Array.from(cli.importObExpenses(s, [tx]) || []);
  return { add, s: Object.assign({}, s, { expenses: add.concat(s.expenses) }, cli.subsAltasEstado(s, add)) }; };
const junta = (base, l, n) => cli.fusionarEstado3(cli.estadoSyncBase(base), l, n).estado.subcats;

t("lo que baja de la nube no se asigna solo: no queda camino que lo haga", () => {
  assert.equal(cli.subsDeBajada, undefined);
  const app = fs.readFileSync("src/modules/11-app-main.js", "utf8");
  assert.equal((app.match(/subsAltasEstado\(/g) || []).length, 1); assert.match(app, /subsAltasEstado\(r\.state,obAdded\)/); assert.doesNotMatch(app, /subsDeAltas\(/);
  // Lo único que hace la bajada es mudar la que ya había: sin ninguna, ni toca el estado.
  const e = g("1", "Farmacia Sol", "salud"), s = { ...BASE(), expenses: [e] }; assert.equal(cli.subsAlBajar(s, BASE()), s);
});
t("«Sin concretar» elegido: gana al móvil que da de alta la misma compra sin saberlo, guarde quien guarde el último", () => {
  const b = BASE(), tx = bancoTx("t1", "2026-12-22", "Farmacia Sol"), A = importa(b, tx), B = importa(b, tx), e = A.add[0];
  assert.equal(cli.subOf(e, A.s), "farmacia"); assert.equal(cli.keyOfExpense(e), cli.keyOfExpense(B.add[0]));
  const quita = Object.assign({}, A.s, { subcats: cli.subElige(A.s.subcats, e, null) });
  assert.equal(cli.subOf(e, quita), null);
  assert.equal(cli.subsDeAltas(quita.subcats, [e]), quita.subcats, "otra alta de la misma compra tampoco la vuelve a poner");
  const otra = Object.assign({}, A.s, { subcats: cli.subElige(A.s.subcats, e, "optica") });
  for (const [x, queda] of [[quita, null], [otra, "optica"]]) for (const [ta, tb] of [[2, 3], [3, 2]]) {
    const a = Object.assign({}, x, { _savedAt: ta }), c = Object.assign({}, B.s, { _savedAt: tb });
    assert.equal(cli.subOf(e, { subcats: junta(b, a, c) }), queda, `A baja lo de B (${ta}/${tb})`);
    assert.equal(cli.subOf(e, { subcats: junta(b, c, a) }), queda, `B baja lo de A (${ta}/${tb})`);
  }
});
t("dos elecciones a mano que chocan: la última, como siempre", () => {
  const b = BASE(), e = g("1", "Tienda Salud", "salud"), l = { ...b, _savedAt: 5, subcats: cli.subElige({}, e, "optica") }, n = { ...b, _savedAt: 4, subcats: cli.subElige({}, e, "dentista") };
  assert.equal(cli.subOf(e, { subcats: junta(b, l, n) }), "optica"); assert.equal(cli.subOf(e, { subcats: junta(b, n, l) }), "optica");
});
t("«Sin concretar» sigue puesto al editar el gasto, y la 335 lo lee como sin concretar", () => {
  const e = g("1", "Farmacia Sol", "salud"), upd = Object.assign({}, e, { amount: 14 }), m = cli.subElige({ x: "cafe" }, e, null);
  const r = cli.subRekey({ subcats: m }, e, upd);
  assert.equal(cli.subsDeAltas(r.subcats, [upd]), r.subcats); assert.equal(cli.subOf(upd, r), null); assert.equal(Object.keys(r.subcats).length, 2);
  // La 335 resuelve contra su lista: lo que no está en ella es «sin concretar», y su fusión lo conserva.
  assert.equal(cli.resolveSub("salud", m[cli.keyOfExpense(e)]), null);
});
t("fecha: un gasto viejo que el banco trae tarde queda igual en los dos móviles, por el camino que sea", () => {
  const b = BASE(), tx = bancoTx("t9", "2026-12-01", "Farmacia Mar"), A = importa(b, tx), B = importa(b, tx), e = A.add[0];
  assert.equal(A.add.length, 1); assert.equal(cli.subOf(e, A.s), "farmacia");
  const a = Object.assign({}, A.s, { _savedAt: 2 });
  assert.equal(cli.subOf(e, { subcats: junta(b, b, a) }), "farmacia", "el que solo lo baja");
  assert.equal(cli.subOf(e, { subcats: junta(b, Object.assign({}, B.s, { _savedAt: 3 }), a) }), "farmacia", "el que también lo importa");
});
t("«Sin concretar» en el pendiente vale para el cargo firme que llega como fila nueva; otro importe es otra compra", () => {
  const b = BASE(), p = importa(b, Object.assign(bancoTx("p1", "2026-12-21", "Farmacia Sol"), { status: "PDNG" })), m = cli.subElige(p.s.subcats, p.add[0], null);
  const firme = importa(Object.assign({}, p.s, { subcats: m }), bancoTx("b9", "2026-12-22", "Farmacia Sol"));
  assert.equal(firme.add.length, 1); assert.equal(firme.s.subcats, m);
  assert.equal(Object.values(cli.subsDeAltas(m, [g("1", "Farmacia Sol", "salud")])).includes("farmacia"), true);
});
t("un posible repetido no se asigna: la compra ya estaba apuntada y su dueño decidió", () => {
  for (const mas of [{ possibleDup: true }, { autoGemelo: "otro" }]) { const m = {}; assert.equal(cli.subsDeAltas(m, [g("1", "Farmacia Sol", "salud", mas)]), m); }
});

/* El caché renueva los ficheros uno a uno: la página nueva puede abrir con los idiomas de la 335. */
const NUEVAS = ["sub_tapas", "sub_podologia", "sub_parafarmacia", "cat_sinonimos"], FARM = { es: "Farmacia", en: "Pharmacy", ca: "Farmàcia" };
t("con los idiomas de antes no sale ninguna clave cruda y se encuentra lo mismo; al llegar los nuevos se cura solo", () => {
  const nuevo = {}, viejo = {};
  for (const l of ["es", "en", "ca"]) { nuevo[l] = LANG[l]; viejo[l] = Object.assign({}, LANG[l], { sub_farmacia: FARM[l] }); for (const k of NUEVAS) delete viejo[l][k]; }
  const nombres = (l) => enIdioma(l, () => ["tapas", "podologia", "parafarmacia", "farmacia"].map((x) => cli.subName(x)));
  const alDia = Object.fromEntries(["es", "en", "ca"].map((l) => [l, nombres(l)]));
  try {
    for (const con of ["los tres de antes", "solo el español nuevo"]) for (const l of ["es", "en", "ca"]) {
      Object.assign(LANG, viejo); if (con !== "los tres de antes") { if (l === "es") continue; LANG.es = nuevo.es; }
      assert.deepEqual(nombres(l), alDia[l].slice(0, 3).concat(FARM[l]), l + " con " + con);
      enIdioma(l, () => { for (const q in CASOS[l]) assert.equal(busca(q)[0], CASOS[l][q], `${l} ${q} con ${con}`); });
    }
  } finally { Object.assign(LANG, nuevo); }
  for (const l of ["es", "en", "ca"]) { assert.deepEqual(nombres(l), alDia[l]); enIdioma(l, () => assert.ok(cli.catSinonimos().gimnasio, l + ": vuelve la lista entera")); }
});
t("un móvil sin las subs nuevas no las borra al tocar otro gasto, y al volver siguen", () => {
  const p = g("1", "Podólogo Ruiz", "salud"), f = g("2", "Farmacia Sol", "salud"), m = cli.subPon({}, p, "podologia");
  const viejo = loadPureLogicFromFile();
  vm.runInNewContext('SUBCATS.salud=["farmacia","dentista","optica","medico","fisio","psicologo","analisis"]', viejo);
  assert.equal(viejo.subOf(p, { subcats: m }), null); assert.equal(viejo.subEtiqueta(p, { subcats: m }), "");
  assert.equal(cli.subOf(p, { subcats: viejo.subPon(m, f, "farmacia") }), "podologia");
});

/* EL MÓVIL SIN ACTUALIZAR (335, 337) no conoce las nuevas ni la marca: al corregir allí la fecha o el importe retira
   la clave vieja y no muda la de dentro. La fila corregida sube antes que su estado: se prueban los dos órdenes. */
const conSub = (e, sub, mas) => ({ ...BASE(), expenses: [e], subcats: { [cli.keyOfExpense(e)]: sub }, ...mas });
const corrige = (s, e, upd, subcats) => ({ ...s, _savedAt: 9, expenses: [upd], subcats, deleted: [e.ent + "|" + cli.keyOfExpense(e)] });
const NUEVAS_335 = [["salud", "podologia", "Clínica Uno"], ["salud", "parafarmacia", "Clínica Uno"], ["bares", "tapas", "Local Uno"], ["salud", "-", "Clínica Uno"]];
t("corregir el gasto en un móvil sin actualizar no pierde la de dentro, llegue antes la fila o el estado", () => {
  for (const [cat, sub, m] of NUEVAS_335) for (const cambio of [{ amount: 11 }, { date: "2026-12-19" }]) {
    const e = g("1", m, cat, { ent: "sabadell" }), upd = { ...e, ...cambio }, k = cli.keyOfExpense(upd), b = conSub(e, sub), viejo = corrige(b, e, upd, {}), que = sub + JSON.stringify(cambio);
    const fila = cli.subsAlBajar({ ...b, expenses: [upd] }, b);
    assert.deepEqual(plano(fila.subcats), plano(b.subcats), que + ": con la fila sola se espera"); assert.deepEqual(plano(fila._subMuda), { [cli.keyOfExpense(e)]: "1" });
    assert.deepEqual(plano(junta(b, fila, viejo)), { [k]: sub }, que + ": fila y luego estado");
    const est = cli.fusionarEstado3(cli.estadoSyncBase(b), b, viejo).estado, tras = cli.subsAlBajar({ ...est, expenses: [upd] }, { ...est, expenses: [e] });
    assert.deepEqual(plano(tras.subcats), { [k]: sub }, que + ": estado y luego fila");
    assert.deepEqual(plano(tras._subMuda || {}), {}, que + ": mudada, no queda nada a la espera");
  }
});
t("si en el móvil sin actualizar además se eligió otra, manda esa; y si cambió la principal, sin concretar", () => {
  const e = g("1", "Clínica Uno", "salud", { ent: "sabadell" }), b = conSub(e, "podologia");
  for (const [upd, suya, queda] of [[{ ...e, amount: 11 }, "optica", "optica"], [{ ...e, amount: 11, category: "super" }, null, "-"]]) {
    const k = cli.keyOfExpense(upd), fila = cli.subsAlBajar({ ...b, expenses: [upd] }, b);
    assert.deepEqual(plano(junta(b, fila, corrige(b, e, upd, suya ? { [k]: suya } : {}))), { [k]: queda });
  }
});
t("quitada en el móvil sin actualizar, sin corregir el gasto: no vuelve", () => {
  const e = g("1", "Clínica Uno", "salud", { ent: "sabadell" }), b = conSub(e, "podologia");
  assert.deepEqual(plano(junta(b, b, { ...b, _savedAt: 9, subcats: {} })), {});
});
t("elegir o quitar en un móvil mientras en el otro se corrige el gasto: manda lo que decidió la persona", () => {
  const e = g("1", "Clínica Uno", "salud", { ent: "sabadell" }), upd = { ...e, amount: 11 }, k = cli.keyOfExpense(upd), b = conSub(e, "optica");
  const mudado = cli.subRekey({ ...b, expenses: [upd] }, e, upd), otro = { ...corrige(b, e, upd, mudado.subcats), subMov: mudado.subMov };
  for (const sub of ["dentista", null]) for (const ta of [8, 10]) {
    const yo = { ...b, _savedAt: ta, subcats: cli.subElige(b.subcats, e, sub) };
    for (const r of [junta(b, yo, otro), junta(b, otro, yo)]) assert.equal(r[k], sub || "-", `${sub} ${ta}`);
  }
  // Otra compra del mismo sitio, con dos datos distintos, no es ese gasto corregido.
  const x = { ...e, id: "2", amount: 30, date: "2026-12-02" }, dos = { ...b, _savedAt: 9, expenses: [x], deleted: otro.deleted, subcats: { [cli.keyOfExpense(x)]: "optica" } };
  assert.equal(junta(b, { ...b, _savedAt: 8, subcats: cli.subElige(b.subcats, e, null) }, dos)[cli.keyOfExpense(x)], "optica");
});
/* DOS COMPRAS IGUALES (23/12/2026): la decisión sobre una acababa en la otra, porque se buscaba por parecido. Va a
   la compra corregida, por la pareja de claves que apunta quien corrige y por id y referencia; si no, a ninguna. */
const compra = (id, date, mas) => g(id, "Farmacia Sol", "salud", { ent: "sabadell", source: "ob", extId: "R" + id, amount: 20, date, ...mas });
const corregido = (s, e, upd, otras = []) => cli.subRekey({ ...s, _savedAt: 9, expenses: [upd, ...otras], deleted: ["sabadell|" + cli.keyOfExpense(e)] }, e, upd);
const alReves = (s) => ({ ...s, subcats: Object.fromEntries(Object.entries(s.subcats).reverse()) });
t("con otra compra igual, la decisión va a la corregida y nunca a la otra, en cualquier orden", () => {
  const a = compra("1", "2026-12-20"), upd = { ...a, date: "2026-12-22" }, kA = cli.keyOfExpense(upd), b = conSub(a, "farmacia");
  for (const dia of ["2026-12-21", "2026-12-02"]) for (const sub of ["dentista", null]) for (const ta of [8, 10]) {
    const o = compra("2", dia), kO = cli.keyOfExpense(o), yo = { ...b, _savedAt: ta, subcats: cli.subElige(b.subcats, a, sub) };
    const otro = corregido({ ...b, subcats: { ...b.subcats, [kO]: "farmacia" } }, a, upd, [o]), filas = { ...yo, expenses: [o, upd] };
    for (const nube of [otro, alReves(otro)]) for (const r of [junta(b, yo, nube), junta(b, filas, nube), junta(b, nube, yo)])
      assert.deepEqual(plano(r), { [kO]: "farmacia", [kA]: sub || "-" }, `${dia} ${sub} ${ta}`);
  }
});
t("si no se sabe de cuál es, no se traslada: sin apunte, otro id, otra referencia, clave compartida o retirada", () => {
  const a = compra("1", "2026-12-20"), upd = { ...a, date: "2026-12-22" }, k = cli.keyOfExpense(upd), b = conSub(a, "farmacia"), otro = corregido(b, a, upd);
  const yo = { ...b, _savedAt: 8, subcats: cli.subElige(b.subcats, a, "dentista") }, sale = (l, n) => junta(b, l, n)[k];
  assert.equal(sale(yo, otro), "dentista");
  assert.equal(sale(yo, { ...otro, subMov: undefined }), "farmacia", "la corrigió una 337");
  assert.equal(sale({ ...yo, expenses: [{ ...a, id: "9" }] }, otro), "farmacia", "otro id");
  assert.equal(sale({ ...yo, expenses: [{ ...a, extId: "R9" }] }, otro), "farmacia", "otra referencia");
  assert.equal(sale({ ...yo, expenses: [a, compra("3", a.date, { ent: "revolut" })] }, otro), "farmacia", "dos con la clave de antes");
  assert.equal(sale({ ...yo, expenses: [a, compra("3", upd.date, { ent: "revolut" })] }, otro), "farmacia", "dos con la nueva");
  assert.equal(sale(yo, { ...otro, deleted: [...otro.deleted, "sabadell|" + k] }), "farmacia", "retirada, y dada de alta otra igual");
  assert.equal(sale(yo, { ...otro, subcats: { [k]: "optica" } }), "optica", "allí se eligió otra");
  const x = cli.keyOfExpense(a), dos = { ...b, subcats: { ...b.subcats, [k]: "farmacia" } }, mio = { ...yo, subcats: { ...yo.subcats, [k]: "farmacia" } };
  assert.equal(junta(dos, mio, otro)[k], "farmacia", "la clave nueva ya tenía la suya");
  assert.deepEqual(plano(junta(b, yo, { ...otro, subcats: { [x]: "farmacia", [k]: "farmacia" } })), { [x]: "dentista", [k]: "farmacia" }, "allí la de antes sigue siendo de otra");
});
t("el apunte de la corrección: encadena, se quita si la clave la estrena otra compra y tiene tope", () => {
  const a = compra("1", "2026-12-20"), b2 = { ...a, date: "2026-12-22" }, c = { ...a, date: "2026-12-23" }, [x, y, z] = [a, b2, c].map((e) => cli.keyOfExpense(e)), b = conSub(a, "farmacia");
  const uno = corregido(b, a, b2), dos = corregido(uno, b2, c), mira = (s) => Object.fromEntries(Object.entries(plano(s.subMov)).map(([k, m]) => [k, m.slice(0, 3)]));
  assert.deepEqual(mira(uno), { [x]: [y, "1", "R1"] }); assert.deepEqual(mira(dos), { [x]: [z, "1", "R1"], [y]: [z, "1", "R1"] });
  assert.deepEqual(mira(corregido(uno, b2, a)), { [y]: [x, "1", "R1"] }, "de vuelta a la de antes");
  const igual = compra("3", b2.date, { ent: "revolut" });
  assert.deepEqual(mira(corregido(b, a, b2, [igual])), {}, "ya la tenía otra");
  assert.deepEqual(mira(corregido(b, { ...a, id: "9" }, b2)), {}, "otro gasto"); assert.deepEqual(mira(corregido(b, { ...a, extId: "R9" }, b2)), {}, "otra referencia");
  assert.deepEqual(plano(cli.subsAltasEstado(uno, [igual]).subMov), {}, "la estrena un alta del banco");
  assert.deepEqual(plano(cli.subsAlBajar({ ...uno, expenses: [b2, igual] }, uno).subMov), {}, "o una que baja");
  assert.equal(cli.subsAlBajar({ ...uno, expenses: [b2] }, uno).subMov, uno.subMov);
  let s = b; for (let i = 0; i < 61; i++) { const e = compra("n" + i, "2026-11-10", { amount: i + 1 }); s = corregido({ ...s, subcats: { [cli.keyOfExpense(e)]: "farmacia" } }, e, { ...e, date: "2026-11-11" }); }
  assert.equal(Object.keys(s.subMov).length, 60); assert.ok(s.subMov[cli.keyOfExpense(compra("n60", "2026-11-10", { amount: 61 }))]);
});
t("la misma clave en dos compras: al corregir una en un móvil sin actualizar, la otra conserva la suya", () => {
  const a = compra("1", "2026-12-20"), o = compra("2", "2026-12-20", { ent: "revolut" }), upd = { ...a, date: "2026-12-22" }, b = conSub(a, "podologia");
  for (const gira of [(x) => x, (x) => x.reverse()]) {
    const antes = { ...b, expenses: gira([a, o]) }, fila = cli.subsAlBajar({ ...b, expenses: gira([upd, o]) }, antes);
    assert.deepEqual(plano(junta(b, fila, corrige(b, a, upd, {}))), { [cli.keyOfExpense(o)]: "podologia" });
  }
});
t("elegida a mano igual que la que sugiere el nombre: no pierde contra otra, porque la automática va apuntada", () => {
  const b = BASE(), tx = bancoTx("t5", "2026-12-22", "Farmacia Sol"), A = importa(b, tx), e = A.add[0], k = cli.keyOfExpense(e);
  assert.deepEqual(plano(A.s.subSola), { [k]: "farmacia" }); assert.equal(cli.subsAltasEstado(A.s, [e]), null);
  const mano = { ...b, _savedAt: 5, subcats: { [k]: "farmacia" } }, antes = { ...b, _savedAt: 4, subcats: { [k]: "optica" } };
  assert.equal(junta(b, mano, antes)[k], "farmacia"); assert.equal(junta(b, antes, mano)[k], "farmacia");
  // La primera lectura de un banco trae muchas de golpe: ninguna de ellas queda sin apuntar. Después, las últimas 500.
  const varias = (n, de) => Array.from({ length: n }, (_, i) => g("n" + i, "Farmacia Sol", "salud", { amount: de + i }));
  const muchas = cli.subsAltasEstado(BASE(), varias(700, 1)); assert.equal(Object.keys(muchas.subSola).length, 700);
  const luego = cli.subsAltasEstado({ ...BASE(), ...muchas }, varias(1, 5000));
  assert.equal(Object.keys(luego.subcats).length, 701); assert.equal(Object.keys(luego.subSola).length, 500); assert.equal(Object.values(plano(luego.subSola)).length, 500);
});
t("quitada en un móvil sin actualizar, que no deja marca: otro que da de alta la misma compra no la repone", () => {
  const b = BASE(), tx = bancoTx("t6", "2026-12-22", "Farmacia Sol"), A = importa(b, tx), B = importa(b, tx), e = A.add[0], k = cli.keyOfExpense(e);
  const viejo = { ...A.s, _savedAt: 9, subcats: {} };
  for (const ta of [8, 10]) assert.deepEqual(plano(junta(b, { ...B.s, _savedAt: ta }, viejo)), { [k]: "-" });
  assert.equal(cli.subsAltasEstado(viejo, [e]), null, "si ya leyó el estado, tampoco al dar el alta");
  // Si no la quitó nadie, o la eligió la persona aquí, se queda.
  assert.deepEqual(plano(junta(b, { ...B.s, _savedAt: 8 }, { ...A.s, _savedAt: 9 })), { [k]: "farmacia" });
  assert.deepEqual(plano(junta(b, { ...B.s, _savedAt: 8, subcats: { [k]: "optica" } }, viejo)), { [k]: "optica" });
  // Corregida allí la fecha, no es una quitada: esa clave está retirada y la de dentro va a la nueva.
  const u = { ...e, amount: 14 }, corr = { ...corrige(A.s, e, u, { [cli.keyOfExpense(u)]: "farmacia" }) };
  assert.equal(junta(b, { ...B.s, _savedAt: 8 }, corr)[k] === "-", false);
});
t("cambiar de principal al corregir deja «Sin concretar», con la misma clave o con otra", () => {
  const e = g("1", "Clínica Uno", "salud"), s = conSub(e, "optica");
  for (const mas of [{}, { amount: 11 }]) { const u = { ...e, ...mas, category: "super" }; assert.deepEqual(plano(cli.subRekey(s, e, u).subcats), { [cli.keyOfExpense(u)]: "-" }); }
  assert.equal(cli.subRekey(s, e, { ...e, note: "x" }), s);
});
t("lo que está a la espera de mudarse es de este móvil: no sube ni cuenta como cambio al juntar", () => {
  const s = { ...BASE(), _subMuda: { x: "1" }, subSola: { x: "farmacia" } }, sube = cli.slimForCloud(s);
  assert.equal(sube._subMuda, undefined); assert.deepEqual(plano(sube.subSola), { x: "farmacia" });
  const f = cli.fusionarEstado3(cli.estadoSyncBase(s), s, { ...BASE(), _savedAt: 9 });
  assert.equal(Array.from(f.claves).includes("_subMuda"), false, "no cuenta como cambio: provocaría otra subida");
});

if (failed) { console.error(`\n${failed} fallo(s)`); process.exit(1); }
