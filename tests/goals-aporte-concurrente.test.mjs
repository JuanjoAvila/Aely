/* QUITAR UNA META MIENTRAS EL OTRO MÓVIL LE APORTA (24/12/2026). El aporte no toca la meta: es una marca en el gasto y viaja
   por su tabla, así que quien la borraba no lo veía y el gasto quedaba ligado a una meta que ya no existía: fuera de
   Gastos y sin sumar en ningún sitio. Con la sincronización REAL en varios móviles y datos ficticios. Con AELY_FUENTES=<carpeta de otra
   versión> se mira esa versión; con AELY_VIEJO=<carpeta>, el móvil sin actualizar de las mezclas es el de esa versión.
   `node tests/goals-aporte-concurrente.test.mjs --mutante=<n>` rompe una regla a propósito: tiene que ponerse rojo. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DUENO, V330, V352, asienta, copia, leeFuentes, movil, nube, uuid } from "./helpers/metas-moviles-fixture.mjs";

// Cada una, con la prueba que la protege.
const MUT = [
  // 0 a 2 · lo apartado de la nube, de lo confirmado y de aquí. «A la quita y sube antes», «quien la borró tenía en ella una reserva…» y «sigue borrada».
  ["r=lado(remote.goals,remote.metasQuitadas,reserves)", "r=lado(remote.goals,[],reserves)"],
  ["const b=lado(kept.base,kept.apartadas,baseReserves)", "const b=lado(kept.base,[],baseReserves)"],
  ["l=lado(prev.goals,prev.metasQuitadas,localReserves)", "l=lado(prev.goals,[],localReserves)"],
  // 3 y 4 · la que falta en un lado vale lo confirmado, apartada. «un móvil en la 330: quita» y «quitada en la 330 sin red» (la borran sin apartarla).
  ["if(old && !right) right={g:old.g,q:true,falta:true};", ""],
  ["if(old && !left) left={g:old.g,q:true,falta:true};", ""],
  // 5 · vuelve por un aporte en la lectura de los gastos. «A la quita y sube antes» y «el aporte de B llega antes». En la del estado, goals-tabla.
  ["vuelven=l.length?l.filter(g=>metaTieneAportes(s,g.id)):l;", "vuelven=[];"],
  // 6 · en la lectura del estado solo cuentan los aportes de aquí sin acuse. «aporte retirado y meta borrada».
  ["(prev.expenses||[]).filter(e=>e.metaPend)", "(prev.expenses||[])"],
  // 7 · lo guardado son los asientos que quedan. «vuelve sin los 50 de la reserva descartada».
  ["goalSyncNum(suyo+af)", "goalSyncNum(suyo+al)"],
  // 8 · cumplida sale de la cifra. «creada aquí y cumplida solo por una reserva que se descarta».
  ["out.done=saved>=g.target&&(g.kind!==\"emergencia\"||g.target>0);", "out.done=!!g.done;"],
  // 9 · una regla nueva es usarla. «regla de reserva nueva en B para la meta que A quita».
  ["const nuevo=(X,Y,id)=>", "const nuevo=(X,Y,id)=>false&&"],
  // 10 · quien la quitó se entera. «quien la quitó se entera una vez».
  ["return m.mias.filter(", "return [].filter("],
];
const nMut = (process.argv.find((a) => a.startsWith("--mutante=")) || "").slice(10);
let mutado = nMut === "";
const NUEVA = leeFuentes(process.env.AELY_FUENTES || undefined, (f, s) => {
  if (nMut === "" || !s.includes(MUT[+nMut][0])) return s;
  mutado = true; return s.replace(MUT[+nMut][0], () => MUT[+nMut][1]);
});
assert.ok(mutado, "el mutante no encuentra su línea");
const VIEJAS = process.env.AELY_VIEJO ? [[process.env.AELY_VIEJO, process.env.AELY_VIEJO]] : [["330", V330], ["352", V352]];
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

const conAporte = (m) => m.c.metaAhorrado(m.estado().goals.find((g) => g.id === META.id), m.estado());
const edita = (m, p) => m.set((s) => Object.assign({}, s, { goals: s.goals.map((g) => g.id === META.id ? Object.assign({}, g, p) : g) }));
const REGLA = { id: "r-viaje", goalId: META.id, kind: "fixed", value: 50, mensual: true };

test("tres móviles: C, que no ha tocado nada, también acaba con la meta y el aporte", async () => {
  const { sv, m: [a, b, c] } = await banco(3);
  b.aporta(uuid(1), META.id); a.borraEnPlan(META.id); await a.sube();
  await c.lee(); await b.subeMarcas(); await c.lee(); await b.lee();
  await asienta(sv, [c, a, b]);
  cuadra(sv, [a, b, c], [META.id, OTRA.id]); assert.equal(conAporte(c), 40);
});
test("el aporte de B espera sin red y A ya ha borrado, reabierto y leído: al volver la red, la meta vuelve", async () => {
  let { sv, m: [a, b] } = await banco();
  b.red.corta = true; b.aporta(uuid(1), META.id); await b.subeMarcas(); await b.sube();
  a.borraEnPlan(META.id); await a.sube(); await asienta(sv, [a]);
  a = await a.reinicia(); await asienta(sv, [a]); assert.deepEqual(ids(a), [OTRA.id]);
  b = await b.reinicia();
  await asienta(sv, [b, a]);
  cuadra(sv, [a, b], [META.id, OTRA.id]); assert.equal(conAporte(a), 40);
});
test("A borra sin red mientras B aporta y sube", async () => {
  const { sv, m: [a, b] } = await banco();
  a.red.corta = true; a.borraEnPlan(META.id); await a.sube();
  b.aporta(uuid(1), META.id); await b.subeMarcas(); await b.sube();
  a.red.corta = false;
  await asienta(sv, [a, b]);
  cuadra(sv, [a, b], [META.id, OTRA.id]);
});
test("aporte retirado y meta borrada: no vuelve, tampoco tras reiniciar", async () => {
  let { sv, m: [a, b, c] } = await banco(3);
  b.aporta(uuid(1), META.id); await b.subeMarcas(); await asienta(sv, [a, b, c]);
  b.aporta(uuid(1), null); await b.subeMarcas(); await asienta(sv, [b, a]);
  assert.equal(a.borraEnPlan(META.id), null); await a.sube(); a = await a.reinicia();
  // C no se ha enterado de que se retiró, y lee antes las metas que los gastos.
  await asienta(sv, [c, b, a]);
  cuadra(sv, [a, b, c], [OTRA.id]); assert.deepEqual([...a.avisos, ...b.avisos, ...c.avisos].filter((x) => /^vuelve/.test(x)), []);
});
test("el gasto aportado se borró: la meta que se quita después no vuelve", async () => {
  const { sv, m: [a, b] } = await banco();
  b.aporta(uuid(1), META.id); await b.subeMarcas(); await asienta(sv, [a, b]);
  b.set((s) => { const e = s.expenses.find((x) => x.id === uuid(1)); return Object.assign({}, s, { expenses: s.expenses.filter((x) => x !== e) }, b.c.lapidaPon(s, b.c.expenseDeletionKey(e))); });
  await b.sube(); await asienta(sv, [a, b]);
  assert.equal(a.borraEnPlan(META.id), null); await a.sube();
  await asienta(sv, [a, b]); assert.deepEqual([ids(a), ids(b)], [[OTRA.id], [OTRA.id]]);
});
test("borrada sin aportes: no vuelve a ninguno, ni reiniciando", async () => {
  let { sv, m: [a, b, c] } = await banco(3);
  a.borraEnPlan(META.id); await a.sube();
  a = await a.reinicia(); b = await b.reinicia();
  await asienta(sv, [c, b, a]);
  cuadra(sv, [a, b, c], [OTRA.id]);
});
for (const [que, p] of [["renombra", { name: "Otro nombre" }], ["cambia lo ahorrado de", { saved: 75 }]]) test("B " + que + " la meta que A quita: se queda con lo de B, como hasta ahora", async () => {
  const { sv, m: [a, b] } = await banco();
  edita(b, p); a.borraEnPlan(META.id); await a.sube(); await b.sube();
  await asienta(sv, [a, b]);
  cuadra(sv, [a, b], [META.id, OTRA.id]);
  for (const [k, v] of Object.entries(p)) assert.equal(a.estado().goals.find((g) => g.id === META.id)[k], v);
});
for (const antes of ["A", "B"]) test("regla de reserva nueva en B para la meta que A quita (sube antes " + antes + "): se quedan las dos", async () => {
  const { sv, m: [a, b] } = await banco();
  b.set((s) => Object.assign({}, s, { settings: Object.assign({}, s.settings, { reservaRules: [copia(REGLA)] }) }));
  a.borraEnPlan(META.id);
  for (const m of antes === "A" ? [a, b] : [b, a]) await m.sube();
  await asienta(sv, [a, b]);
  cuadra(sv, [a, b], [META.id, OTRA.id]);
  for (const m of [a, b]) assert.deepEqual(copia(m.estado().settings.reservaRules).map((r) => [r.id, r.goalId]), [[REGLA.id, META.id]]);
  const libre = copia(a.estado().reservaLog).filter((x) => /^release/.test(x.id)); assert.deepEqual(libre, [], "nadie devuelve lo apartado");
});
for (const reabre of [false, true]) test("creada, subida sin recibir respuesta y borrada" + (reabre ? ", y app reabierta" : "") + ": sigue borrada", async () => {
  let { sv, m: [a, b] } = await banco();
  const G = Object.assign({}, META, { id: "g-nueva", name: "Recién creada" });
  a.set((s) => Object.assign({}, s, { goals: s.goals.concat([copia(G)]) }));
  a.red.pierde = true; await a.sube(); assert.ok(sv.fila.data.goals.some((g) => g.id === G.id), "la nube sí la guardó");
  a.borraEnPlan(G.id); if (reabre) a = await a.reinicia();
  await asienta(sv, [a, b]);
  cuadra(sv, [a, b], [META.id, OTRA.id]);
});
test("respuesta perdida, borrada y entre medias B le aporta o la edita: vuelve", async () => {
  for (const como of ["aporta", "edita"]) {
    const { sv, m: [a, b] } = await banco();
    const G = Object.assign({}, META, { id: "g-nueva", name: "Recién creada" });
    a.set((s) => Object.assign({}, s, { goals: s.goals.concat([copia(G)]) }));
    a.red.pierde = true; await a.sube(); await b.lee();
    if (como === "aporta") { b.aporta(uuid(2), G.id); await b.subeMarcas(); } else b.set((s) => Object.assign({}, s, { goals: s.goals.map((g) => g.id === G.id ? Object.assign({}, g, { target: 900 }) : g) }));
    await b.sube(); a.borraEnPlan(G.id);
    await asienta(sv, [a, b]);
    cuadra(sv, [a, b], [META.id, OTRA.id, G.id]);
  }
});
test("B la devolvió y luego retiró el aporte: A no se la vuelve a borrar por su cuenta", async () => {
  const { sv, m: [a, b] } = await banco();
  b.aporta(uuid(1), META.id); a.borraEnPlan(META.id); await a.sube();
  await b.subeMarcas(); await b.lee(); await b.sube(); assert.ok(sv.fila.data.goals.some((g) => g.id === META.id), "B la ha devuelto");
  b.aporta(uuid(1), null); await b.subeMarcas(); await b.sube();
  await asienta(sv, [a, b]);
  cuadra(sv, [a, b], [META.id, OTRA.id]);
});
test("quien la quitó se entera una vez de que ha vuelto; el otro, nada", async () => {
  let { sv, m: [a, b] } = await banco();
  b.aporta(uuid(1), META.id); a.borraEnPlan(META.id); await a.sube(); await b.subeMarcas(); await b.lee(); await b.sube();
  await asienta(sv, [a, b]);
  const avisos = a.avisos.slice(); a = await a.reinicia(); await asienta(sv, [a, b]);
  assert.deepEqual([avisos, a.avisos, b.avisos].map((l) => l.filter((x) => /^vuelve/.test(x))), [["vuelve:" + META.id], [], []]);
  assert.ok(!("quitadas" in sv.fila.data) && !("_goalSync" in sv.fila.data), "lo apuntado no sube");
});
// La versión vieja la borra de la lista sin apartarla: al actualizarse no puede tomarla por una meta que aún no conocía.
for (const [cual, dir] of VIEJAS) test("quitada en la " + cual + " sin red, y ese móvil se actualiza antes de subirlo: sigue quitada", async () => {
  let { sv, m: [a, b] } = await banco(2, [NUEVA, leeFuentes(dir)]);
  b.red.corta = true; b.borraEnPlan(META.id); await b.sube(); b = await b.reinicia(NUEVA);
  await asienta(sv, [b, a]);
  cuadra(sv, [a, b], [OTRA.id]); assert.deepEqual(sv.fila.data.metasQuitadas.map((g) => g.id), [META.id]);
});
for (const [cual, dir] of VIEJAS) for (const quita of ["el de la " + cual, "el que está al día"]) test("un móvil en la " + cual + ": quita " + quita + " y aporta el otro", async () => {
  const VIEJA = leeFuentes(dir), { sv, m: [a, b] } = await banco(2, quita === "el que está al día" ? [NUEVA, VIEJA] : [VIEJA, NUEVA]), nuevo = quita === "el que está al día" ? a : b, viejo = nuevo === a ? b : a;
  const quitadas = () => copia((sv.fila.data.metasQuitadas || []).map((g) => g.id + ":" + g.saved)).sort();
  b.aporta(uuid(1), META.id); a.borraEnPlan(META.id); await a.sube(); await b.subeMarcas(); await b.lee(); await b.sube();
  await asienta(sv, [a, b]);
  cuadra(sv, [a, b], [META.id, OTRA.id]);
  a.borraEnPlan(OTRA.id); await a.sube(); await asienta(sv, [b, a]);
  cuadra(sv, [a, b], [META.id]);
  // Viejo, nuevo y viejo otra vez, y al revés: la quitada no vuelve sola y la lista, que el viejo no conoce, llega entera a la nube.
  for (const vuelta of [[viejo, nuevo, viejo], [nuevo, viejo, nuevo]]) for (const m of vuelta) {
    edita(m, { name: "Nombre " + sv.ahora }); await m.sube(); await asienta(sv, vuelta.slice(0, 2)); cuadra(sv, [a, b], [META.id]);
    assert.deepEqual(quitadas(), [OTRA.id + ":120"], "la apartada sigue en la nube con su cifra");
  }
});
test("abrir y volver sin novedades: ni otra lista de gastos, ni otro estado, ni nada que subir, aunque haya metas quitadas", async () => {
  const { sv, m: [a, b] } = await banco();
  b.aporta(uuid(1), META.id); await b.subeMarcas(); a.borraEnPlan(OTRA.id); await a.sube(); await asienta(sv, [a, b]);
  for (const m of [a, b]) {
    const s = m.estado(), subidas = sv.subidas, escritas = sv.escrituras; assert.deepEqual(copia(s.metasQuitadas), [copia(OTRA)], "la quitada está apartada, entera");
    await m.gastos(); assert.equal(m.estado(), s, "leer la tabla no da otro estado");
    await m.lee(); await m.sube();
    assert.equal(m.estado().expenses, s.expenses, "la lista de gastos es la misma"); assert.deepEqual([sv.subidas, sv.escrituras], [subidas, escritas]);
  }
});

test("devuelta la única apartada, la lista se queda vacía y no resucita; quien entra con otra cuenta no la hereda", async () => {
  const { sv, m: [a, b] } = await banco();
  a.borraEnPlan(META.id); await a.sube(); await asienta(sv, [b, a]); assert.deepEqual(copia(b.estado().metasQuitadas).map((g) => g.id), [META.id]);
  const e = b.estado(), ajena = Object.assign({}, e, { _historyOwner: "otra-persona", _goalSync: Object.assign({}, e._goalSync, { owner: "otra-persona" }) });
  const suya = b.c.goalSyncPull(ajena, Object.assign(semilla(), { goals: [copia(OTRA)] }), "tercera-persona", "r9", true);
  assert.deepEqual([copia(suya.goals).map((g) => g.id), copia(suya.metasQuitadas || [])], [[OTRA.id], []]);
  b.set((s) => Object.assign({}, s, { expenses: s.expenses.map((x) => x.id === uuid(1) ? Object.assign({}, x, { goalId: META.id, metaPend: true }) : x) }));
  await b.subeMarcas(); await asienta(sv, [b, a]); cuadra(sv, [a, b], [META.id, OTRA.id]); assert.deepEqual(sv.fila.data.metasQuitadas, []);
  a.borraEnPlan(OTRA.id); await a.sube(); await asienta(sv, [b, a]); cuadra(sv, [a, b], [META.id]);
});

// Reserva mensual de 50 como la pone la hoja de la meta: la regla, su asiento y los 50 sumados a lo guardado.
const reserva = (m, meta, regla) => m.set((s) => m.c.applyReservaMensual(m.c.metaReservaSync(s, meta, true, 50, regla), Date.parse("2026-11-02T13:00:00Z"), regla));
const guardado = (m, id) => { const g = m.estado().goals.find((x) => x.id === id); return g && g.saved; };
const vueltas = (...l) => l.flatMap((m) => m.avisos.filter((x) => /^vuelve/.test(x)));
test("un solo móvil: reserva puesta y meta borrada sin red; sigue borrada y nadie dice que se usó en otro", async () => {
  let { sv, m: [a] } = await banco(1);
  a.red.corta = true; reserva(a, META.id, "r-1"); await a.sube(); a.borraEnPlan(META.id); await a.sube();
  a = await a.reinicia(); await asienta(sv, [a]);
  cuadra(sv, [a], [OTRA.id]); assert.deepEqual(vueltas(a), []);
});
test("creada con su reserva, subida sin respuesta y borrada: sigue borrada", async () => {
  const { sv, m: [a, b] } = await banco(), G = Object.assign({}, META, { id: "g-nueva", name: "Recién creada" });
  a.set((s) => a.c.applyReservaMensual(a.c.metaCrear(s, copia(G), "r-2"), Date.parse("2026-11-02T13:00:00Z"), "r-2"));
  assert.equal(guardado(a, G.id), 50); a.red.pierde = true; await a.sube(); a.borraEnPlan(G.id);
  await asienta(sv, [a, b]);
  cuadra(sv, [a, b], [META.id, OTRA.id]); assert.deepEqual(vueltas(a, b), []);
});
test("A le pone una reserva y la borra en la misma subida: B no la devuelve", async () => {
  const { sv, m: [a, b] } = await banco();
  reserva(a, META.id, "r-1"); a.borraEnPlan(META.id); await a.sube();
  await asienta(sv, [b, a]);
  cuadra(sv, [a, b], [OTRA.id]); assert.deepEqual(vueltas(a, b), []);
});
for (const subida of [false, true]) test("reservas en conflicto y aporte " + (subida ? "ya subido" : "por subir") + ": la meta vuelve sin los 50 de la reserva descartada", async () => {
  const { sv, m: [a, b] } = await banco();
  b.aporta(uuid(1), META.id); if (subida) await b.subeMarcas(); reserva(b, META.id, "r-b");
  a.borraEnPlan(META.id); reserva(a, OTRA.id, "r-a"); await a.sube();
  await b.lee(); await b.subeMarcas(); await asienta(sv, [b, a]);
  cuadra(sv, [a, b], [META.id, OTRA.id]);
  for (const m of [a, b]) assert.deepEqual([guardado(m, META.id), conAporte(m), guardado(m, OTRA.id)], [0, 40, 170]);
});
test("quien la borró tenía en ella una reserva que el conflicto descarta: si vuelve por un aporte, vuelve sin ella", async () => {
  const { sv, m: [a, b, c] } = await banco(3);
  a.red.corta = true; reserva(a, META.id, "r-a"); a.borraEnPlan(META.id); await a.sube();
  c.borraEnPlan(META.id); reserva(c, OTRA.id, "r-c"); await c.sube();
  a.red.corta = false; await a.lee(); await a.sube();
  b.aporta(uuid(1), META.id); await b.subeMarcas(); await a.gastos(); await a.sube();
  assert.equal(guardado(a, META.id), 0, "A la devuelve, y sin los 50");
  await asienta(sv, [a, c, b]);
  cuadra(sv, [a, b, c], [META.id, OTRA.id]);
  for (const m of [a, b, c]) assert.deepEqual([guardado(m, META.id), conAporte(m), guardado(m, OTRA.id)], [0, 40, 170]);
});
test("meta creada sin red, con reserva y aporte, y las reservas chocan: se queda con el aporte y sin la reserva descartada", async () => {
  const { sv, m: [a, b] } = await banco(), G = Object.assign({}, META, { id: "g-nueva", name: "Recién creada", saved: 10 });
  b.set((s) => b.c.applyReservaMensual(b.c.metaCrear(s, copia(G), "r-b"), Date.parse("2026-11-02T13:00:00Z"), "r-b")); b.aporta(uuid(1), G.id);
  assert.equal(guardado(b, G.id), 60);
  reserva(a, OTRA.id, "r-a"); await a.sube(); await asienta(sv, [b, a]);
  cuadra(sv, [a, b], [META.id, OTRA.id, G.id]);
  for (const m of [a, b]) assert.deepEqual([guardado(m, G.id), guardado(m, OTRA.id)], [10, 170]);
});

test("creada aquí y cumplida solo por una reserva que se descarta: pierde lo que sumó el asiento y deja de estar cumplida", async () => {
  const { sv, m: [a, b] } = await banco(), G = Object.assign({}, META, { id: "g-nueva", name: "Recién creada", saved: 2, target: 40 });
  b.set((s) => b.c.metaCrear(s, copia(G))); b.aporta(uuid(1), G.id);
  b.set((s) => Object.assign({}, s, { settings: Object.assign({}, s.settings, { reservaRules: [Object.assign(copia(REGLA), { goalId: G.id })] }), reservaLog: [{ id: "mensual|r-viaje|2026-11", ruleId: REGLA.id, goalId: G.id, amount: 50, aportado: 45, mensual: "2026-11", date: "2026-11-02T13:00:00.000Z" }],
    goals: s.goals.map((g) => g.id === G.id ? Object.assign({}, g, { saved: 47, done: true, doneAt: "2026-11-02T13:00:00.000Z" }) : g) }));
  reserva(a, OTRA.id, "r-a"); await a.sube();
  await asienta(sv, [b, a]);
  cuadra(sv, [a, b], [META.id, OTRA.id, G.id]);
  for (const m of [a, b]) { const g = m.estado().goals.find((x) => x.id === G.id); assert.deepEqual([g.saved, g.done, g.doneAt], [2, false, null]); }
});
/* Repaso del 24/12/2026: restar «lo descartado» quitaba asientos que la nube SÍ tenía. Lo guardado de una meta que vuelve son sus
   asientos: ni uno de menos ni uno de más. */
const mes = (m, sv) => m.set((s) => m.c.applyReservaMensual(s, sv.ahora));
const asentado = (m, id) => m.estado().reservaLog.filter((l) => l.goalId === id && l.amount > 0 && !l.releaseOf).reduce((n, l) => n + (l.aportado ?? l.amount), 0);
for (const tercero of [false, true]) test("los dos asientan el mismo mes, uno quita la meta y " + (tercero ? "un tercero" : "el otro") + " le aporta: vuelve con los dos meses", async () => {
  const { sv, m } = await banco(tercero ? 3 : 2), [a, b] = m, quien = tercero ? m[2] : a;
  const inicial = guardado(a, META.id);
  a.set((s) => a.c.applyReservaMensual(a.c.metaReservaSync(s, META.id, true, 50, "r-1"), sv.ahora, "r-1")); await a.sube(); await asienta(sv, m);
  sv.pasa(35 * 864e5); if (tercero) quien.aporta(uuid(1), META.id);
  mes(a, sv); mes(b, sv); await b.sube(); b.borraEnPlan(META.id); await b.sube();
  if (!tercero) quien.aporta(uuid(1), META.id);
  await a.lee(); await a.sube(); await quien.subeMarcas(); await asienta(sv, m);
  cuadra(sv, m, [META.id, OTRA.id]);
  for (const x of m) assert.deepEqual([asentado(x, META.id), guardado(x, META.id)], [100, inicial + 100]);
});
test("reserva subida con la respuesta perdida, y el otro quita la meta: vuelve con los 50 que la nube tiene asentados", async () => {
  const { sv, m: [a, b] } = await banco(), inicial = guardado(a, META.id);
  reserva(a, META.id, "r-1"); a.red.pierde = true; await a.sube();
  await b.lee(); b.borraEnPlan(META.id); reserva(b, OTRA.id, "r-b"); await b.sube();
  a.aporta(uuid(1), META.id); await a.lee(); await a.subeMarcas(); await asienta(sv, [a, b]);
  cuadra(sv, [a, b], [META.id, OTRA.id]);
  for (const x of [a, b]) assert.deepEqual([asentado(x, META.id), guardado(x, META.id)], [50, inicial + 50]);
});
test("quien la devuelve tiene la copia de antes de una reserva que sí quedó: vuelve con ella", async () => {
  const { sv, m: [a, b] } = await banco(), inicial = guardado(b, META.id);
  reserva(a, META.id, "r-1"); a.borraEnPlan(META.id); await a.sube();
  b.aporta(uuid(1), META.id); await b.lee(); await b.subeMarcas(); await b.sube(); await asienta(sv, [b, a]);
  cuadra(sv, [a, b], [META.id, OTRA.id]);
  for (const x of [a, b]) assert.deepEqual([asentado(x, META.id), guardado(x, META.id)], [50, inicial + 50]);
});
for (const [puesto, tercero] of [[0, false], [10, false], [60, false], [0, true]]) test("lo guardado bajado a mano a " + puesto + " en el móvil cuyo choque se descarta" + (tercero ? ", y le aporta un tercero" : "") + ": vuelve lo confirmado con sus asientos", async () => {
  const { sv, m } = await banco(tercero ? 3 : 2), [a, b] = m, quien = tercero ? m[2] : a;
  a.set((s) => a.c.applyReservaMensual(a.c.metaReservaSync(s, META.id, true, 50, "r-1"), sv.ahora, "r-1")); await a.sube(); await asienta(sv, m);
  sv.pasa(35 * 864e5); mes(a, sv); edita(a, { saved: puesto });
  if (tercero) { quien.aporta(uuid(1), META.id); a.borraEnPlan(META.id); }
  b.borraEnPlan(META.id); b.set((s) => b.c.applyReservaMensual(b.c.metaReservaSync(s, OTRA.id, true, 50, "r-b"), sv.ahora, "r-b")); await b.sube();
  if (!tercero) quien.aporta(uuid(1), META.id);
  await a.lee(); await a.sube(); await quien.subeMarcas(); await a.gastos(); await a.sube(); await asienta(sv, m);
  if (m.some((x) => mes(x, sv))) await asienta(sv, m); await a.sube(); await asienta(sv, m);
  cuadra(sv, m, [META.id, OTRA.id]);
  for (const x of m) assert.equal(guardado(x, META.id), asentado(x, META.id), "ni lo tecleado ni un recorte: lo que hay asentado");
});
test("la meta vuelve solo porque chocan las reservas: no se dice que se ha usado", async () => {
  const { sv, m: [a, b] } = await banco();
  a.red.corta = true; reserva(a, META.id, "r-a"); a.borraEnPlan(META.id); await a.sube();
  reserva(b, OTRA.id, "r-b"); await b.sube(); a.red.corta = false;
  await asienta(sv, [a, b]);
  cuadra(sv, [a, b], [META.id, OTRA.id]); assert.deepEqual([guardado(a, META.id), vueltas(a, b)], [0, []]);
});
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
