/* LA TABLA DE LAS METAS EN VARIOS MÓVILES (24/12/2026), una prueba por fila y con sus números. Lo guardado en una meta es lo suyo más
   sus asientos; quitarla la aparta y se sigue uniendo por campos. Aquí corre la app real: varios móviles contra una nube inventada.
   Salvo que la fila diga otra cosa, el resultado es el mismo suba quien suba primero y haya leído antes o choque al subir.
   AELY_TROZO=i/n reparte las pruebas; AELY_MEZCLAS=<semilla>/<cuántas> son las mezclas al azar y AELY_VIEJOS=<carpeta>,<carpeta>, de qué
   versiones son los otros dos móviles en ellas. `node tests/goals-tabla.test.mjs --mutante=<n>` rompe una regla a propósito: tiene que
   ponerse rojo en las pruebas que dice cada línea. */
import assert from "node:assert/strict";
import { test as prueba } from "node:test";
import { DUENO, asienta, copia, leeFuentes, leida, movil, nube, uuid } from "./helpers/metas-moviles-fixture.mjs";

const MUT = [
  // R1, la cuenta: filas 7, 10 y 23; cumplida.
  ["goalSyncNum(suyo+af)", "goalSyncNum(suyo+ar)"],
  ["out.done=saved>=g.target&&(g.kind!==\"emergencia\"||g.target>0);", "out.done=saved>=g.target;"],
  // R2, los campos: filas 23, 26 y 24.
  ["sl=goalSyncSuyo(left.g,al), sr=goalSyncSuyo(right.g,ar);", "sl=(left.g.saved||0), sr=(right.g.saved||0);"],
  ["suyo=rw?sr:sl;", "suyo=lw?sl:sr;"],
  ["if(goalSyncMismo(right.g,old.g,k)) source=left.g;", "if(false) source=left.g;"],
  // R3, apartada: filas 5 y 6, 27, y 60 (la que ya había vuelto).
  ["left.q?!(ru||(sube||c.tira)&&!c.otroNuevo&&!c.alDia):right.q?!(lu||viejo):false", "left.q||right.q"],
  ["const nuevo=(X,Y,id)=>", "const nuevo=(X,Y,id)=>false&&"],
  ["q=old.q?!!(left.q&&right.q)", "q=old.q?!!(left.q||right.q)"],
  // R4, el choque: filas 31 y 33, y la 34 en la misma lectura.
  ["else if(!left || c.choque) enUno(right,ar);", "else if(!left) enUno(right,ar);"],
  ["if(q && aporte(id)) q=false;", ""],
  // R5, da igual el orden: filas 13 y 14, el mismo asiento con otra hora.
  ["delete y.date;", ""],
  // R6, sin confirmada: filas 45 y 50.
  ["if(!goalSyncEscrita(left.g,right.g,al,ar)){ enUno(right,ar); q=!!(left.q&&!(!c.alDia&&(c.devueltas||[]).includes(id))||right.q); }", "if(false){}"],
  ["else if(right.q && !left.q) enUno(left,al);", ""],
  // R7, sin nada confirmado: fila 61.
  ["apartadas:goalSyncCopy(de.metasQuitadas||[])", "apartadas:goalSyncCopy(prev.metasQuitadas||[])"],
  // Los avisos: 72 y 71.
  ["&&String(x.id).indexOf(\"mensual|\")!==0", ""],
  ["return m.mias.filter(", "return [].filter("],
  // La copia de la que devuelve un móvil sin actualizar: fila 65, quien la tenía apartada y quien ve las dos listas.
  ["if(old.q && !right.q && rw && !goalSyncVale(right.g,ar)) choca=", "if(false) choca="],
  ["if(right&&!right.q&&doble&&", "if(false&&"],
];
const nMut = (process.argv.find((a) => a.startsWith("--mutante=")) || "").slice(10);
let mutado = nMut === "";
const F = leeFuentes(process.env.AELY_FUENTES || undefined, (f, s) => {
  if (nMut === "" || !s.includes(MUT[+nMut][0])) return s;
  mutado = true; return s.replace(MUT[+nMut][0], () => MUT[+nMut][1]);
});
assert.ok(mutado, "el mutante no encuentra su línea");
const [trozo, trozos] = (process.env.AELY_TROZO || "0/1").split("/").map(Number);
let turno = 0;
const test = (que, haz) => { if (turno++ % trozos === trozo) prueba(que, haz); };
const DIA = 864e5, meta = (id, saved, mas) => Object.assign({ id, name: "Meta " + id, emoji: "🎯", target: 600, saved, deadline: null, monthly: null, color: "#5FD08A", createdAt: "2026-10-01T10:00:00.000Z", done: false, doneAt: null }, mas);
const GASTOS = [40, 25.5].map((importe, i) => ({ id: uuid(i + 1), user_id: DUENO, fecha: "2026-10-2" + i + "T10:00:00.000Z", importe, comercio: "Comercio inventado " + i, cat: "otros", source: "ob:sabadell#refref-" + i, no_card: false, nota: null, nota_edit: false }));
const asiento = (id, goalId, mas) => Object.assign({ id, ruleId: "r-x", goalId, name: "Reserva", amount: 50, aportado: 50, date: "2026-11-01T10:00:00.000Z", incomeKey: id }, mas);
// De los 150 de «v», 100 son suyos y 50 del asiento e0.
const semilla = (goals = [meta("v", 150), meta("o", 120)], log = [asiento("e0", "v")]) => ({ _historyOwner: DUENO, _savedAt: 1000, accounts: [], debts: [], investments: [], fixed: [], assets: [], oneoffs: [], flows: [], budget: 1000, goals, settings: { reservaRules: [] }, reservaLog: log, deleted: [], deletedAt: {} });

const DICIEMBRE = Date.parse("2026-12-03T12:00:00Z"), REGLA = { id: "r-0", goalId: "v", kind: "fixed", value: 50, mensual: true, name: "Mensual" };
const semillaMes = () => Object.assign(semilla(undefined, [asiento("mensual|r-0|2026-11", "v", { ruleId: "r-0", mensual: "2026-11" })]), { settings: { reservaRules: [copia(REGLA)] } });
let serie = 0;
// Lo guardado se escribe siempre con las funciones de la app, que son las que dejan la marca.
const cambia = (m, id, p) => { const { saved, ...q } = p; if (saved !== undefined) m.edita(id, { saved: String(saved) }); if (Object.keys(q).length) m.set((s) => Object.assign({}, s, { goals: s.goals.map((g) => g.id === id ? Object.assign({}, g, q) : g) })); };
const reserva = (m, id, importe = 50) => m.reparte(id, importe, ++serie);
const OPS = {
  nada: () => {}, quita: (m, sv, id) => { m.borraEnPlan(id); assert.ok(!m.estado().goals.some((g) => g.id === id), "se puede quitar"); },
  aporta: (m, sv, id) => m.aporta(uuid(1), id), p10: (m, sv, id) => cambia(m, id, { saved: 10 }), p80: (m, sv, id) => cambia(m, id, { saved: 80 }), p200: (m, sv, id) => cambia(m, id, { saved: 200 }), mas50: (m, sv, id) => m.suma(id, 50),
  obj: (m, sv, id) => cambia(m, id, { target: 900 }), nombre: (m, sv, id) => cambia(m, id, { name: "Otro nombre" }), asi: (m, sv, id) => reserva(m, id), otra: (m) => reserva(m, "o"),
  // El asiento del mes lleva el mismo id en todos los móviles, pero cada uno lo pone a su hora: con la regla de `semillaMes`, el de diciembre.
  mes: (m, sv) => { if (sv.ahora < DICIEMBRE) sv.ahora = DICIEMBRE; m.set((s) => m.c.applyReservaMensual(s, sv.ahora)); },
};
const nubeDe = (sv, id = "v") => {
  const g = leida(sv).goals.find((x) => x.id === id); if (!g) return "no";
  return g.saved + "/" + leida(sv).reservaLog.filter((x) => x.goalId === id && x.amount > 0 && !x.releaseOf).reduce((n, x) => n + (x.aportado ?? x.amount), 0);
};
const ordena = (l) => copia(l || []).sort((a, b) => a.id < b.id ? -1 : 1);
function iguales(sv, ms) {
  const d = leida(sv);
  for (const m of ms) {
    const s = m.estado();
    assert.deepEqual(ordena(s.goals), ordena(d.goals), "cada móvil dice lo que la nube");
    assert.deepEqual(ordena(s.metasQuitadas), ordena(d.metasQuitadas)); assert.deepEqual(ordena(s.reservaLog), ordena(d.reservaLog));
    assert.deepEqual(copia(s.expenses).map((e) => e.amount).sort(), sv.gastos.map((g) => g.importe).sort(), "ningún gasto cambia");
    for (const e of s.expenses) if (e.goalId) assert.ok(s.goals.some((g) => g.id === e.goalId), "ningún aporte se queda sin su meta");
  }
  assert.equal(new Set(d.reservaLog.map((x) => x.id)).size, d.reservaLog.length, "ningún asiento repetido");
  const todas = d.goals.concat(d.metasQuitadas || []); assert.equal(new Set(todas.map((g) => g.id)).size, todas.length, "ninguna en las dos listas");
}
async function quieto(sv, ms) {
  iguales(sv, ms);
  const foto = JSON.stringify([sv.fila, sv.gastos]), subidas = sv.subidas, dichos = ms.map((m) => m.avisos.length);
  for (const m of ms) { await m.lee(); const antes = m.estado(); await m.gastos(); assert.equal(m.estado(), antes, "sin novedades, el mismo estado"); await m.sube(); }
  assert.equal(JSON.stringify([sv.fila, sv.gastos]), foto, "repetir no mueve nada"); assert.equal(sv.subidas, subidas);
  ms.forEach((m, i) => { assert.equal(m.avisos.length, dichos[i], "ningún aviso se repite"); });
}
const dice = (m) => [...new Set(m.avisos.map((x) => x === m.texto("gl_choque") ? "70" : x.startsWith("vuelve:") ? "71" : null).filter(Boolean))].join("+");
const veces = (m) => m.avisos.filter((x) => x === m.texto("gl_choque") || x.startsWith("vuelve:")).length;

// fila · A · B · C · quién sube primero · guardado/asientos (o «no» queda) · otros campos
const FILAS = [
  [1, "quita", "", "", "AB", "no"], [2, "quita", "aporta", "", "AB", "150/50"], [4, "quita", "p80", "", "AB", "80/50"], [5, "quita", "p10", "", "AB", "10/50"],
  [6, "quita", "obj", "", "AB", "150/50", { target: 900 }], [6, "quita", "nombre", "", "AB", "150/50", { name: "Otro nombre" }],
  [7, "quita", "asi", "", "AB", "200/100"], [8, "asi quita", "", "", "AB", "no"], [9, "asi quita", "aporta", "", "AB", "200/100"], [10, "asi quita", "obj", "", "AB", "200/100", { target: 900 }],
  [11, "asi quita", "p80", "", "AB", "130/100"], [12, "asi quita", "p10", "", "AB", "60/100"], [13, "mes quita", "mes", "", "AB", "no"], [14, "mes quita", "mes aporta", "", "AB", "200/100"],
  [15, "p10 quita", "", "", "AB", "no"], [16, "p10 quita", "aporta", "", "AB", "10/50"], [16, "p10 quita", "", "aporta", "AB", "10/50"], [17, "p10 quita", "obj", "", "AB", "10/50", { target: 900 }],
  [18, "p10 asi quita", "aporta", "", "AB", "60/100"], [19, "asi p10 quita", "aporta", "", "AB", "10/100"], [20, "p10 quita", "asi", "", "AB", "60/100"],
  [21, "p10 quita", "p80", "", "A", "10/50"], [21, "p10 quita", "p80", "", "B", "80/50"], [22, "quita", "p10 quita", "aporta", "AB", "10/50"],
  [23, "asi", "p10", "", "AB", "60/100"], [24, "obj", "p80", "", "AB", "80/50", { target: 900 }], [25, "quita", "asi", "p10", "ABC", "60/100"], [26, "asi", "p200", "", "AB", "250/100"], [27, "quita", "mes", "", "AB", "200/100"],
  [28, "asi", "mas50", "", "AB", "250/100"], [29.2, "asi quita", "p200", "", "AB", "250/100"], [29.3, "mas50", "mas50", "", "AB", "200/50"],
  [30, "otra", "asi quita", "", "A", "150/50"], [31, "p80 otra", "asi quita", "", "A", "80/50"], [31, "p80 otra", "asi p10", "", "A", "80/50"], [32, "quita otra", "asi", "", "A", "no"],
  [33, "quita otra", "asi p10", "", "A", "no"], [33, "quita otra", "asi p80", "", "A", "no"], [34, "quita otra", "asi p80 aporta", "", "A", "150/50"], [35, "p10 quita otra", "asi aporta", "", "A", "10/50"],
  [36, "asi quita", "otra aporta", "", "A", "200/100"], [37, "quita otra", "asi p10 quita", "aporta", "A", "150/50"],
];
const ORDENES = { A: ["ABC"], B: ["BAC"], AB: ["ABC", "BAC"], ABC: ["ABC", "ACB", "BAC", "BCA", "CAB", "CBA"] };
const tres = async (sv) => ({ A: await movil(sv, F), B: await movil(sv, F), C: await movil(sv, F) });
const sincroniza = async (sv, T, o, sinLeer) => { const ms = [...o].map((k) => T[k]); if (sinLeer) for (const m of ms) { await m.subeMarcas(); await m.sube(); } await asienta(sv, ms); return ms; };

for (const [n, a, b, c, primero, sale, campos] of FILAS) test("fila " + n + ": A " + (a || "nada") + " · B " + (b || "nada") + (c ? " · C " + c : ""), async () => {
  for (const o of ORDENES[primero]) for (const sinLeer of [true, false]) {
    const sv = nube((a + b).includes("mes") ? semillaMes() : semilla(), GASTOS), T = await tres(sv), tag = o + (sinLeer ? " sube sin leer" : " lee antes");
    for (const [k, l] of [["A", a], ["B", b], ["C", c]]) for (const op of l.split(" ").filter(Boolean)) OPS[op](T[k], sv, "v");
    const ms = await sincroniza(sv, T, o, sinLeer);
    assert.equal(nubeDe(sv), sale, "fila " + n + " " + tag);
    if (campos) for (const k of Object.keys(campos)) assert.equal(leida(sv).goals.find((g) => g.id === "v")[k], campos[k]);
    // La meta de al lado no se entera, salvo de su propia reserva.
    assert.equal(nubeDe(sv, "o"), a.includes("otra") ? "170/50" : "120/0");
    await quieto(sv, ms);
  }
});

// Una meta «n» de 30 que crea A. `pierde`: la nube la guarda, pero a A no le llega la respuesta.
const crea = (m, saved = 30) => m.crea("n", { saved });
const pierde = async (T) => { crea(T.A); T.A.red.pierde = true; await T.A.sube(); };
const NUEVAS = [
  [40, "creada sin red", async (T) => { crea(T.A); T.A.red.corta = true; await T.A.sube(); T.A.red.corta = false; }, "30/0", ["ABC", "BAC"]],
  [41, "creada con una reserva de 50", async (T) => { crea(T.A); reserva(T.A, "n"); }, "80/50", ["ABC", "BAC"]],
  [42, "choque por otra meta", async (T) => { crea(T.A); reserva(T.A, "o"); reserva(T.B, "o"); }, "30/0", ["ABC", "BAC"]],
  [43, "con reserva y choque, sube después", async (T) => { crea(T.A); reserva(T.A, "n"); reserva(T.B, "o"); }, "30/0", ["BAC"], "70"],
  [44, "con reserva y choque, sube primero", async (T) => { crea(T.A); reserva(T.A, "n"); reserva(T.B, "o"); }, "80/50", ["ABC"], ""],
  [45, "respuesta perdida, y la quita", async (T, sv) => { await pierde(T); OPS.quita(T.A, sv, "n"); }, "no", ["ABC", "BAC"], ""],
  [46, "respuesta perdida, la cambia y la quita", async (T, sv) => { await pierde(T); cambia(T.A, "n", { saved: 40 }); OPS.quita(T.A, sv, "n"); }, "30/0", ["ABC", "BAC"], "70"],
  [47, "como la 45, y otro le aporta", async (T, sv) => { await pierde(T); OPS.quita(T.A, sv, "n"); await T.B.lee(); OPS.aporta(T.B, sv, "n"); }, "30/0", ["ABC", "BAC"], "71"],
  [48, "como la 45, y otro le pone 45", async (T, sv) => { await pierde(T); OPS.quita(T.A, sv, "n"); await T.B.lee(); cambia(T.B, "n", { saved: 45 }); await T.B.sube(); }, "45/0", ["ABC", "BAC"]],
  [49, "respuesta perdida; otro la ve y la quita", async (T, sv) => { await pierde(T); await T.B.lee(); OPS.quita(T.B, sv, "n"); await T.B.sube(); }, "no", ["ABC", "BAC"], ""],
  [50, "igual, y luego su creador la cambia; el otro ya había subido", async (T, sv) => { await pierde(T); await T.B.lee(); OPS.quita(T.B, sv, "n"); await T.B.sube(); cambia(T.A, "n", { saved: 40 }); }, "40/0", ["ABC", "BAC"], ""],
  [51, "igual, pero su creador sube antes que el otro", async (T, sv) => { await pierde(T); await T.B.lee(); OPS.quita(T.B, sv, "n"); cambia(T.A, "n", { saved: 40 }); }, "no", ["ABC"], "70"],
];
for (const [n, que, haz, sale, ordenes, aviso] of NUEVAS) test("fila " + n + ": meta nueva, " + que, async () => {
  for (const o of ordenes) for (const sinLeer of [true, false]) {
    const sv = nube(semilla(), GASTOS), T = await tres(sv); await haz(T, sv);
    const ms = await sincroniza(sv, T, o, sinLeer), tag = "fila " + n + " " + o + sinLeer;
    assert.equal(nubeDe(sv, "n"), sale, tag); assert.equal(nubeDe(sv), "150/50");
    if (aviso !== undefined) assert.equal(dice(T.A), aviso, tag + ": lo que se le dice a quien la creó");
    await quieto(sv, ms);
  }
});

// Lo que hace un móvil sin actualizar cuando escribe él la nube: toca la lista de siempre y conserva la otra tal cual.
const viejo = (sv, f) => { sv.pasa(); const d = copia(sv.fila.data); f(d); d._savedAt = sv.ahora; sv.fila = Object.assign({}, sv.fila, { data: d, updated_at: new Date(sv.ahora).toISOString() }); };
const retira = (m) => m.set((s) => m.c.marcarAportacionMeta(s, uuid(1), null).state);

test("fila 3: aporta y lo retira antes de que haya vuelto: sigue quitada", async () => {
  for (const o of ["ABC", "BAC"]) {
    const sv = nube(semilla(), GASTOS), T = await tres(sv);
    OPS.quita(T.A, sv, "v"); await T.A.sube(); OPS.aporta(T.B, sv, "v"); await T.B.subeMarcas(); retira(T.B); await T.B.subeMarcas();
    const ms = await sincroniza(sv, T, o); assert.equal(nubeDe(sv), "no"); await quieto(sv, ms); assert.equal(dice(T.A), "");
  }
  // El aporte ya tenía acuse y otro móvil lo ha retirado: la lectura del estado no puede devolver la meta por un gasto que ya no es suyo.
  const sv = nube(semilla(), GASTOS), T = await tres(sv);
  // Los tres se conocen ya. Recién abiertos, la subida de A choca con la de presentarse los otros, relee y ve el aporte: vuelve, y en la 377 igual si otro ha subido algo.
  for (const m of [T.A, T.B, T.C]) await m.lee();
  OPS.aporta(T.B, sv, "v"); await T.B.subeMarcas(); OPS.quita(T.A, sv, "v"); await T.A.sube(); sv.gastos = copia(GASTOS);
  const ms = await sincroniza(sv, T, "BAC"); assert.equal(nubeDe(sv), "no"); await quieto(sv, ms);
});
test("fila 34: con un aporte sin subir vuelve en la misma lectura, sin esperar a la de los gastos", async () => {
  for (const choque of [false, true]) {
    const sv = nube(semilla(), GASTOS), T = await tres(sv); OPS.quita(T.A, sv, "v"); if (choque) { OPS.otra(T.A); OPS.asi(T.B, sv, "v"); } await T.A.sube();
    OPS.aporta(T.B, sv, "v"); const r = T.B.c.goalSyncPull(T.B.estado(), sv.fila.data, DUENO, sv.fila.updated_at, false);
    assert.deepEqual(copia(r.goals).map((g) => g.id + ":" + g.saved).sort(), ["o:" + (choque ? 170 : 120), "v:150"]); assert.deepEqual(copia(r.metasQuitadas), []);
  }
});
test("fila 38 y 64: la quita un móvil sin actualizar", async () => {
  for (const o of ["ABC", "BAC"]) for (const aporta of [true, false]) for (const choque of [false, true]) {
    const sv = nube(semilla(), GASTOS), T = await tres(sv);
    if (aporta) OPS.aporta(T.B, sv, "v"); if (choque) OPS.otra(T.B);
    viejo(sv, (d) => { d.goals = d.goals.filter((g) => g.id !== "v"); if (choque) { d.reservaLog.push(asiento("viejo", "o")); d.goals.find((g) => g.id === "o").saved += 50; } });
    const ms = await sincroniza(sv, T, o); assert.equal(nubeDe(sv), aporta ? "150/50" : "no", o + aporta + choque); assert.equal(nubeDe(sv, "o"), choque ? "170/50" : "120/0"); await quieto(sv, ms);
  }
});
test("fila 60: volvió por un aporte y luego se retira: se queda, y se puede volver a quitar", async () => {
  const sv = nube(semilla(), GASTOS), T = await tres(sv); OPS.quita(T.A, sv, "v"); OPS.aporta(T.B, sv, "v");
  const ms = await sincroniza(sv, T, "ABC"); assert.equal(nubeDe(sv), "150/50");
  retira(T.B); await asienta(sv, ms); assert.equal(nubeDe(sv), "150/50"); await quieto(sv, ms);
  OPS.quita(T.C, sv, "v"); await asienta(sv, ms); assert.equal(nubeDe(sv), "no"); await quieto(sv, ms);
});
test("fila 61: otro titular no hereda ni metas ni apartadas, y sin nada confirmado va un estado entero", async () => {
  const sv = nube(semilla(), GASTOS), m = await movil(sv, F); OPS.quita(m, sv, "v");
  const otra = { goals: [meta("x", 5)], settings: {}, _savedAt: 1 };
  const r = m.c.goalSyncPull(m.estado(), otra, "otra-persona", "r9", true);
  assert.deepEqual(copia(r.goals), otra.goals); assert.equal(r.metasQuitadas, undefined); assert.equal(r._goalSync.apartadas, undefined); assert.equal(r._goalSync.mias, undefined);
  const suya = m.c.goalSyncPull(m.estado(), otra, "otra-persona", "r9", false, false); assert.deepEqual(copia(suya.goals), otra.goals); assert.equal(suya.metasQuitadas, undefined);
  const sin = Object.assign({}, m.estado(), { _goalSync: undefined }), nubeSuya = { goals: [meta("x", 5)], metasQuitadas: [meta("y", 7)], settings: {} };
  assert.deepEqual(copia(m.c.goalSyncPull(sin, nubeSuya, DUENO, "r9", false, true).metasQuitadas).map((g) => g.id), ["v"]);
  assert.deepEqual(copia(m.c.goalSyncPull(sin, nubeSuya, DUENO, "r9", false, false).metasQuitadas).map((g) => g.id), ["y"]);
});
test("fila 61: al bajar la cartera de otro titular, la app no deja aquí las apartadas del anterior", async () => {
  const sv = nube(semilla(), GASTOS), m = await movil(sv, F); OPS.quita(m, sv, "v");
  m.set((s) => Object.assign({}, s, { _historyOwner: "otra-persona", _goalSync: Object.assign({}, s._goalSync, { owner: "otra-persona" }) }));
  await m.lee({ freshLogin: true }); assert.equal("metasQuitadas" in m.estado(), false); assert.deepEqual(m.estado().goals.map((g) => g.id).join(), "v,o");
});
test("fila 62: una copia con apartadas es válida; con la lista rota, no", async () => {
  const sv = nube(semilla(), GASTOS), m = await movil(sv, F); OPS.quita(m, sv, "v");
  const sana = copia(m.estado()), rota = Object.assign({}, sana, { metasQuitadas: ["v"] });
  assert.equal(JSON.stringify(m.c.validateBackupSnapshot(rota)) === JSON.stringify(m.c.validateBackupSnapshot(sana)), false);
});
for (const cuantas of [21, 50]) test("fila 63: con " + cuantas + " apartadas no sale ninguna, y la más antigua vuelve entera con su aporte", async () => {
  const sv = nube(semilla([meta("v", 150), meta("o", 120)].concat(Array.from({ length: cuantas }, (_, i) => meta("x" + i, i + 1)))), GASTOS), T = await tres(sv);
  // C la usa sin red antes de saber que se quitó: es la primera que salía con el tope de 20.
  T.C.red.corta = true; OPS.aporta(T.C, sv, "x0");
  for (let i = 0; i < cuantas; i++) OPS.quita(i % 2 ? T.A : T.B, sv, "x" + i);
  const ms = await sincroniza(sv, { A: T.A, B: T.B }, "AB"); await asienta(sv, ms);
  assert.deepEqual(leida(sv).metasQuitadas.map((g) => g.id + ":" + g.saved).sort(), Array.from({ length: cuantas }, (_, i) => "x" + i + ":" + (i + 1)).sort());
  assert.deepEqual(leida(sv).goals.map((g) => g.id + ":" + g.saved).sort(), ["o:120", "v:150"]);
  T.C.red.corta = false; const todos = [T.C, T.A, T.B]; await asienta(sv, todos);
  assert.deepEqual(leida(sv).goals.map((g) => g.id + ":" + g.saved).sort(), ["o:120", "v:150", "x0:1"]); assert.equal(leida(sv).metasQuitadas.length, cuantas - 1);
  // Abrir sin novedades no estrena la lista de apartadas y no cambia las metas; que su lista se conserve lo decide la hora (`nube-igual-conserva`).
  const antes = todos.map((m) => m.estado()); await quieto(sv, todos);
  todos.forEach((m, i) => { assert.equal(m.estado().metasQuitadas, antes[i].metasQuitadas); assert.deepEqual(m.estado().goals, antes[i].goals); });
});
test("fila 65: en las dos listas manda la normal, y se borra de la otra", async () => {
  for (const o of ["ABC", "BAC"]) {
    const sv = nube(semilla(), GASTOS), T = await tres(sv); OPS.quita(T.B, sv, "v"); await T.B.sube();
    viejo(sv, (d) => { d.goals.push(meta("v", 80)); }); assert.equal(leida(sv).metasQuitadas.length, 1);
    const ms = await sincroniza(sv, T, o); assert.equal(nubeDe(sv), "80/50");
    // De la apartada queda copia, una sola, en quien la quitó y en quien ha visto las dos.
    for (const k of ["B", o[0]]) assert.deepEqual(T[k].copias("v").map((x) => [x.total, x.queda]), [[150, 80]], k + " " + o);
    assert.deepEqual(leida(sv).metasQuitadas, [], "una vez usada, la lista se escribe aunque quede vacía"); await quieto(sv, ms);
  }
});
test("fila 67: vuelve un colchón y ya se había creado otro: se quedan los dos", async () => {
  const sv = nube(semilla([meta("v", 150, { kind: "emergencia", target: null }), meta("o", 120)]), GASTOS), T = await tres(sv);
  OPS.quita(T.A, sv, "v"); T.A.set((s) => Object.assign({}, s, { goals: s.goals.concat(meta("n", 0, { kind: "emergencia" })) })); OPS.aporta(T.B, sv, "v");
  const ms = await sincroniza(sv, T, "ABC"); assert.deepEqual(leida(sv).goals.map((g) => g.id).sort(), ["n", "o", "v"]); assert.equal(nubeDe(sv), "150/50");
  assert.equal(leida(sv).goals.find((g) => g.id === "v").done, false, "sin objetivo no se cumple"); await quieto(sv, ms);
});
test("filas 68 y 69: apartada, su regla no asienta; al volver, solo el mes en curso y una vez", async () => {
  const sv = nube(semillaMes(), GASTOS), T = await tres(sv); OPS.quita(T.A, sv, "v"); await asienta(sv, [T.A, T.B, T.C]);
  for (let i = 0; i < 3; i++) { sv.pasa(31 * DIA); await asienta(sv, [T.A, T.B, T.C]); assert.equal(leida(sv).reservaLog.length, 1, "ningún asiento mientras está apartada"); }
  // Un gasto que el servidor ya da por aportado: la devuelve quien lo lea.
  const ms = [T.B, T.A, T.C]; const antes = T.B.estado(); T.B.set((s) => Object.assign({}, s, { expenses: s.expenses.map((e) => e.id === uuid(1) ? Object.assign({}, e, { goalId: "v", metaPend: true }) : e) })); assert.notEqual(T.B.estado(), antes);
  await asienta(sv, ms); assert.equal(nubeDe(sv), "200/100"); assert.deepEqual(leida(sv).reservaLog.map((x) => x.mensual), ["2026-11", "2027-02"]); await quieto(sv, ms);
});
test("cumplida: la dice cada tipo de meta", async () => {
  const sv = nube(semilla([meta("v", 150, { target: 200 }), meta("o", 120, { kind: "libertad", target: 100 })]), GASTOS), T = await tres(sv);
  OPS.asi(T.A, sv, "v"); cambia(T.B, "v", { name: "Otro nombre" }); cambia(T.A, "o", { saved: 130 }); cambia(T.B, "o", { target: 90 });
  // Este arnés no recalcula `done` al escribir, igual que un asiento hecho por otra versión: lo pone la fusión si la cifra no la enseñaba nadie.
  await sincroniza(sv, T, "BAC"); const [v, o] = ["v", "o"].map((id) => leida(sv).goals.find((g) => g.id === id));
  assert.equal(v.saved, 200); assert.equal(o.saved, 130); assert.equal(o.done, false, "Libertad nunca se cumple por lo apartado");
  const c = T.A.c, m = (x) => c.goalSyncConGuardado(x, 300, []);
  assert.equal(m(meta("a", 0, { target: 300 })).done, true); assert.equal(m(meta("a", 0, { target: 301 })).done, false); assert.equal(m(meta("a", 0, { kind: "emergencia", target: null })).done, false); assert.equal(m(meta("a", 0, { kind: "libertad", target: 1 })).done, false);
  const cuando = "2026-10-05T10:00:00.000Z"; assert.equal(c.goalSyncConGuardado(meta("a", 0, { target: 300 }), 300, [meta("a", 400, { done: true, doneAt: cuando })]).doneAt, cuando, "la fecha de cumplida se conserva");
});

// A sube después de B salvo que se diga otra cosa; cada fila, lo que se le dice a A.
const AVISOS = [
  ["70: pierde una regla", (T) => { T.A.set((s) => Object.assign({}, s, { settings: Object.assign({}, s.settings, { reservaRules: [Object.assign({}, REGLA, { goalId: "o", mensual: false })] }) })); OPS.otra(T.B); }, "70"],
  ["70: pierde un asiento a mano", (T) => { OPS.otra(T.A); OPS.otra(T.B); }, "70"],
  ["70: pierde un campo escrito", (T) => { cambia(T.A, "v", { name: "Uno" }); cambia(T.B, "v", { name: "Dos" }); }, "70"],
  ["70: pierde la cifra escrita", (T) => { cambia(T.A, "v", { saved: 10 }); cambia(T.B, "v", { saved: 80 }); }, "70"],
  ["70: pierde en un choque la cifra escrita", (T, sv) => { OPS.mes(T.A, sv); cambia(T.A, "o", { saved: 10 }); OPS.asi(T.B, sv, "v"); }, "70", true],
  ["70: la había quitado y un choque la devuelve; no se dice también lo de que ha vuelto", (T, sv) => { OPS.otra(T.A); OPS.quita(T.A, sv, "v"); OPS.otra(T.B); }, "70"],
  ["71: la quitó y vuelve por un aporte", (T, sv) => { OPS.quita(T.A, sv, "v"); OPS.aporta(T.B, sv, "v"); }, "71"],
  ["71: la quitó y vuelve porque el otro la escribió", (T, sv) => { OPS.quita(T.A, sv, "v"); OPS.p80(T.B, sv, "v"); }, "71"],
  ["71: fila 27, vuelve por el asiento automático", (T, sv) => { OPS.quita(T.A, sv, "v"); OPS.mes(T.B, sv); }, "71", true],
  ["72: solo pierde el asiento automático", async (T, sv) => { OPS.otra(T.B); await T.B.sube(); OPS.mes(T.A, sv); await T.A.lee(); }, "", true],
  ["72: los dos escriben lo mismo", (T) => { cambia(T.A, "v", { name: "Igual", saved: 80 }); cambia(T.B, "v", { name: "Igual", saved: 80 }); }, ""],
  ["72: el resultado es el que ya tenía", (T, sv) => { OPS.p10(T.A, sv, "v"); OPS.quita(T.A, sv, "v"); OPS.p80(T.B, sv, "v"); OPS.quita(T.B, sv, "v"); }, ""],
];
for (const [que, haz, dicho, delMes] of AVISOS) test("aviso " + que, async () => {
  const sv = nube(delMes ? semillaMes() : semilla(), GASTOS), T = await tres(sv); await haz(T, sv);
  const ms = await sincroniza(sv, T, "BAC"); assert.equal(dice(T.A), dicho); assert.equal(veces(T.A), dicho ? 1 : 0, "una vez"); assert.equal(dice(T.B), ""); assert.equal(dice(T.C), "", "a quien no perdió nada no se le dice nada");
  await quieto(sv, ms);
  const A = await T.A.reinicia(); await A.lee(); await A.sube(); assert.equal(dice(A), "", "al volver a abrir no se repite");
});

test("aviso 70: los dos cambian el nombre y A ponía además una regla: se dice una vez y la regla sigue", async () => {
  for (const o of ["ABC", "BAC"]) {
    const sv = nube(semilla(), GASTOS), T = await tres(sv), regla = Object.assign({}, REGLA, { mensual: false });
    cambia(T.A, "v", { name: "Uno" }); T.A.set((s) => Object.assign({}, s, { settings: Object.assign({}, s.settings, { reservaRules: [regla] }) })); cambia(T.B, "v", { name: "Dos" });
    const ms = await sincroniza(sv, T, o), pierde = o[1];
    assert.equal(leida(sv).goals.find((g) => g.id === "v").name, o[0] === "A" ? "Uno" : "Dos"); assert.deepEqual(leida(sv).settings.reservaRules, [regla]);
    for (const k of "ABC") assert.equal(veces(T[k]), k === pierde ? 1 : 0, k + " " + o); assert.equal(dice(T[pierde]), "70"); await quieto(sv, ms);
  }
});

// MEZCLAS AL AZAR de tres móviles, con la red cortada, respuestas perdidas y reinicios. No hay un número esperado: se exige quedarse quietos,
// que todos digan lo mismo, que un aporte no pierda su meta y que lo suyo sea una cifra que alguien puso.
const [semillaAzar, cuantas] = (process.env.AELY_MEZCLAS || "1/20").split("/").map(Number);
const VIEJOS = (process.env.AELY_VIEJOS || "").split(",").filter(Boolean).map((d) => leeFuentes(d));
const suyoDe = (s) => { const g = s.goals.find((x) => x.id === "v"); return g && +(g.saved - s.reservaLog.filter((x) => x.goalId === "v" && x.amount > 0 && !x.releaseOf).reduce((n, x) => n + (x.aportado ?? x.amount), 0)).toFixed(2); };
for (let i = 0; i < cuantas; i++) test("mezcla " + (semillaAzar + i), async () => {
  let s = (semillaAzar + i) * 7919; const rnd = (n) => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor(s / 65536) % n; };
  const sv = nube(semillaMes(), GASTOS), T = { A: await movil(sv, F), B: await movil(sv, VIEJOS[0] || F), C: await movil(sv, VIEJOS[1] || VIEJOS[0] || F) }, pasos = [], puestas = new Set([100]);
  try {
    for (let p = 0; p < 14; p++) {
      const k = "ABC"[rnd(3)], op = ["p10", "p80", "obj", "asi", "mes", "quita", "aporta", "otra", "reinicia", "S", "S", "S", "S"][rnd(13)], m = T[k], hay = m.estado().goals.some((g) => g.id === "v");
      if (op === "S") {
        const red = ["", "", "pierde", "corta"][rnd(4)]; if (red) m.red[red] = true;
        await m.lee(); await m.subeMarcas(); await m.sube(); m.red.pierde = m.red.corta = false; pasos.push(k + ":sube " + red); continue;
      }
      if (op !== "otra" && op !== "mes" && op !== "reinicia" && !hay) continue;
      if (op === "reinicia") T[k] = await m.reinicia();
      else if (op === "quita") m.borraEnPlan("v");
      else if (op === "aporta") { const e = m.estado().expenses.find((x) => !x.goalId); if (!e) continue; m.aporta(e.id, "v"); }
      else OPS[op](m, sv, "v");
      pasos.push(k + ":" + op); const x = suyoDe(T[k].estado()); if (x !== undefined) puestas.add(x);
    }
    const ms = [T.A, T.B, T.C]; await asienta(sv, ms, 8); await quieto(sv, ms);
    const x = suyoDe(leida(sv));
    if (!VIEJOS.length && x !== undefined) assert.ok(puestas.has(x) || x === 0 && [...puestas].some((y) => y < 0), "lo suyo, " + x + ", no lo puso nadie: " + [...puestas]);
  } catch (e) { e.message = pasos.join(" · ") + "\n" + e.message; throw e; }
});
