/* QUITAR UNA META MIENTRAS EL OTRO MÓVIL LE APORTA (24/12/2026). El aporte no toca la meta: es una marca en el gasto y viaja
   por su tabla, así que quien la borraba no lo veía y el gasto quedaba ligado a una meta que ya no existía: fuera de
   Gastos y sin sumar en ningún sitio. Con la sincronización REAL en varios móviles y datos ficticios. Con AELY_FUENTES=<carpeta de otra
   versión> se mira esa versión. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DUENO, asienta, copia, leeFuentes, movil, nube, uuid } from "./helpers/metas-moviles-fixture.mjs";

const NUEVA = leeFuentes(process.env.AELY_FUENTES || undefined);
const META = { id: "g-viaje", name: "Viaje inventado", emoji: "🎯", target: 600, saved: 0, deadline: null, monthly: 50, color: "#5FD08A", createdAt: "2026-11-01T10:00:00.000Z", done: false, doneAt: null };
const OTRA = Object.assign({}, META, { id: "g-otra", name: "Otra inventada", saved: 120 });
const cargo = (n, importe, extra) => Object.assign({ id: uuid(n), user_id: DUENO, fecha: "2026-10-2" + n + "T10:00:00.000Z", importe, comercio: "Comercio inventado " + n, cat: "otros", source: "ob:sabadell#refref-" + n, no_card: false, nota: null, nota_edit: false }, extra);
const semilla = () => ({ _historyOwner: DUENO, _savedAt: 1000, accounts: [], debts: [], investments: [], fixed: [], assets: [], oneoffs: [], flows: [], budget: 1000, goals: [copia(META), copia(OTRA)], settings: { reservaRules: [] }, reservaLog: [], deleted: [], deletedAt: {} });
const filas = () => [cargo(1, 40), cargo(2, 25.5), cargo(3, 12.3)];

async function banco(n = 2, fuentes = [], estado = semilla(), gastos = filas()) {
  const sv = nube(estado, gastos), m = [];
  for (let i = 0; i < n; i++) m.push(await movil(sv, fuentes[i] || NUEVA));
  await asienta(sv, m);
  return { sv, m };
}
// Lo que sale del móvil nace en su propio `vm`: sin `copia`, ni dos listas vacías son iguales.
const ids = (m) => copia(m.estado().goals.map((g) => g.id)).sort();
const dinero = (m) => copia(m.estado().expenses).map((e) => [e.id, e.date, e.amount, e.merchant, e.category]).sort();
// Nadie queda aportando a una meta que no está, los móviles y la nube dicen lo mismo y ningún gasto ha cambiado de importe.
function cuadra(sv, moviles, metas) {
  const nube = sv.fila.data.goals.map((g) => g.id).sort();
  for (const m of moviles) {
    const suyas = new Set(ids(m)), sueltos = copia(m.estado().expenses).filter((e) => e.goalId && !suyas.has(e.goalId));
    assert.deepEqual(sueltos.map((e) => e.amount), [], "un gasto sigue ligado a una meta que ya no existe");
    if (metas) assert.deepEqual(ids(m), metas.slice().sort());
    assert.deepEqual(ids(m), nube, "el móvil y la nube tienen las mismas metas");
    assert.deepEqual(copia(m.estado().goals).sort((a, b) => a.id < b.id ? -1 : 1), copia(moviles[0].estado().goals).sort((a, b) => a.id < b.id ? -1 : 1));
    assert.deepEqual(dinero(m), dinero(moviles[0]), "los mismos gastos con los mismos importes");
  }
  assert.deepEqual(sv.gastos.map((g) => [g.id, g.importe]), filas().map((g) => [g.id, g.importe]), "ningún importe de la nube cambia");
}
const quitaEn = {
  Plan: (m) => m.borraEnPlan(META.id),
  ardilla: (m) => assert.equal(m.deshaceArdilla(copia(META)), true),
};

for (const donde of NUEVA.ardilla ? ["Plan", "ardilla"] : ["Plan"]) {
  test(donde + ": A la quita y sube antes; B le había aportado sin que A lo viera", async () => {
    const { sv, m: [a, b] } = await banco();
    b.aporta(uuid(1), META.id);
    quitaEn[donde](a); await a.sube();
    await b.subeMarcas(); await b.lee(); await b.sube();
    await asienta(sv, [a, b]);
    cuadra(sv, [a, b], [META.id, OTRA.id]);
    assert.equal(a.c.metaAhorrado(a.estado().goals.find((g) => g.id === META.id), a.estado()), 40);
  });
  test(donde + ": el aporte de B llega antes a la tabla y A la quita sin haberlo leído", async () => {
    const { sv, m: [a, b] } = await banco();
    b.aporta(uuid(1), META.id); await b.subeMarcas(); await b.sube();
    quitaEn[donde](a); await a.sube();
    await asienta(sv, [a, b]);
    cuadra(sv, [a, b], [META.id, OTRA.id]);
  });
}

test("control: aportar sin que nadie quite la meta llega a los dos móviles, y quitarla sin aportes la quita en los dos", async () => {
  const { sv, m: [a, b] } = await banco();
  b.aporta(uuid(1), META.id); await b.subeMarcas(); await b.sube();
  await asienta(sv, [a, b]);
  cuadra(sv, [a, b], [META.id, OTRA.id]);
  assert.equal(a.estado().expenses.find((e) => e.id === uuid(1)).goalId, META.id);
  assert.equal(a.borraEnPlan(META.id), a.texto("gl_delete_linked"), "con el aporte a la vista, Plan no la borra");
  assert.equal(a.borraEnPlan(OTRA.id), null); await a.sube();
  await asienta(sv, [a, b]);
  cuadra(sv, [a, b], [META.id]);
});
