/* UN MÓVIL AL DÍA Y OTRO SIN ACTUALIZAR, con el código de verdad de la 330 y la 352 (fila 66 de la tabla de las metas, 24/12/2026).
   El viejo no lleva la marca y une a su manera: no se le puede pedir la cifra buena. Se exige que juntarlo con uno nuevo no la deje más
   lejos que con dos viejos, que el nuevo avise cuando no puede saberla y que guarde los dos valores. Cada fila lleva sus números.
   AELY_TROZO=i/n reparte las pruebas: la suite corre una de cada tres y 0/1, todas. `--mutante=<n>` rompe una regla y tiene que salir rojo. */
import assert from "node:assert/strict";
import { test as prueba } from "node:test";
import { DUENO, V330, V352, asienta, copia, leeFuentes, leida, movil, nube, uuid } from "./helpers/metas-moviles-fixture.mjs";

const MUT = [
  // La copia lleva los dos valores: filas 10 a 12 y 26 a 29.
  ["y===x?goalSyncNum(sr+af):y", "x"],
  // El mismo total con asientos distintos no se vuelve a sumar: filas 26 a 29.
  ["sl!==sr && goalSyncNum(left.g.saved)===goalSyncNum(right.g.saved) && !goalSyncVale(w,rw?ar:al)", "false"],
  // Que vuelva de apartada con la cifra del viejo lo cubren dos reglas a la vez: sus mutantes, en goals-tabla (fila 65).
  // Una pérdida, una copia: la respuesta perdida.
  ["&&!conflicts.some(k=>k.goalId===id&&k.copia&&k.copia.total===goalSyncNum(doble.saved))", ""],
];
const nMut = (process.argv.find((a) => a.startsWith("--mutante=")) || "").slice(10);
let mutado = nMut === "";
const NUEVO = leeFuentes(process.env.AELY_FUENTES || undefined, (f, s) => {
  if (nMut === "" || !s.includes(MUT[+nMut][0])) return s;
  mutado = true; return s.replace(MUT[+nMut][0], () => MUT[+nMut][1]);
});
assert.ok(mutado, "el mutante no encuentra su línea");
const VIEJOS = { 330: leeFuentes(V330), 352: leeFuentes(V352) };
const [trozo, trozos] = (process.env.AELY_TROZO || "0/3").split("/").map(Number);
let turno = 0;
const test = (que, haz) => { if (turno++ % trozos === trozo) prueba(que, haz); };

const meta = (id, saved) => ({ id, name: "Meta " + id, emoji: "🎯", target: 600, saved, deadline: null, monthly: null, color: "#5FD08A", createdAt: "2026-10-01T10:00:00.000Z", done: false, doneAt: null });
const GASTOS = [{ id: uuid(1), user_id: DUENO, fecha: "2026-10-20T10:00:00.000Z", importe: 40, comercio: "Comercio inventado", cat: "otros", source: "ob:sabadell#refref-1", no_card: false, nota: null, nota_edit: false }];
// De los 150 de «v», 100 son suyos y 50 del asiento e0.
const semilla = () => ({ _historyOwner: DUENO, _savedAt: 1000, accounts: [], debts: [], investments: [], fixed: [], assets: [], oneoffs: [], flows: [], budget: 1000, goals: [meta("v", 150), meta("o", 120)],
  settings: { reservaRules: [{ id: "r-x", goalId: "v", kind: "fixed", value: 50, name: "Reserva" }] }, deleted: [], deletedAt: {},
  reservaLog: [{ id: "e0", ruleId: "r-x", goalId: "v", name: "Reserva", amount: 50, aportado: 50, date: "2026-11-01T10:00:00.000Z", incomeKey: "e0" }] });
let serie = 0;
const fija = (n) => (m) => m.edita("v", { saved: String(n) });
const OPS = {
  nada() {}, quita: (m) => m.borraEnPlan("v"), aporta: (m) => m.aporta(uuid(1), "v"), p10: fija(10), p80: fija(80), p200: fija(200), mas50: (m) => m.suma("v", 50), asi: (m) => m.reparte("v", 50, ++serie),
  obj: (m) => m.set((s) => Object.assign({}, s, { goals: s.goals.map((g) => g.id === "v" ? Object.assign({}, g, { target: 900 }) : g) })),
};
const haz = (m, que) => que.split(" ").forEach((op) => OPS[op](m));
const saldo = (data) => { const g = data.goals.find((x) => x.id === "v"); return g ? g.saved : null; };
// Dos cifras: la que enseña un móvil al día y la que enseña uno sin actualizar, que no entiende lo que va aparte (`goalNubeEscribe`).
const cifra = (sv) => saldo(leida(sv)), cifraVieja = (sv) => saldo(sv.fila.data);
const avisos = (m) => m.avisos.filter((x) => x === m.texto("gl_choque")).length;
// Lo que dice el nuevo: cuántas veces el aviso y cada copia, «lo otro>lo que se queda».
const dice = (m) => { const k = m.copias("v").map((c) => c.total + ">" + c.queda).join(); return avisos(m) || k ? avisos(m) + " " + k : ""; };
function todosIgual(sv, ms) {
  const ids = (l) => copia(l).sort((a, b) => a.id < b.id ? -1 : 1);
  for (const m of ms) {
    assert.deepEqual(ids(m.estado().goals), ids((m.c.goalNubeLee ? leida(sv, m) : sv.fila.data).goals), "todos enseñan lo que la nube");
    for (const e of m.estado().expenses) if (e.goalId) assert.ok(cifra(sv) !== null && cifraVieja(sv) !== null, "ningún aporte se queda sin su meta");
  }
}
async function corre(fuentes, hace, orden, reinicia) {
  const sv = nube(semilla(), GASTOS), ms = []; for (const f of fuentes) ms.push(await movil(sv, f));
  hace.forEach((que, i) => haz(ms[i], que));
  if (reinicia) for (let i = 0; i < ms.length; i++) ms[i] = await ms[i].reinicia();
  await asienta(sv, orden.map((i) => ms[i]), 8);
  return { sv, ms, c: cifra(sv), vieja: cifraVieja(sv) };
}
// Una meta que ha desaparecido con un aporte puesto es lo más lejos que se puede quedar.
const lejos = (c, ideal) => c === null ? Infinity : Math.abs(c - ideal);

/* fila: [lo que hace A, lo que hace B, la cifra buena, {quién sube primero: [con dos viejos, [A nuevo: cifra, lo que dice], [B nuevo: cifra, lo que dice]]}]
   La cifra es la del móvil al día; si el que no lo está enseña otra, va detrás: nunca más lejos que la que enseña hoy. */
const FILAS = {
  "2": ["quita", "aporta", 150, { A: [null, [150, ""], [150, ""]], B: [null, [150, ""], [150, ""]] }],
  "5": ["quita", "p10", 10, { A: [10, [10, "1 150>10"], [10, ""]], B: [10, [10, ""], [10, ""]] }],
  "7": ["quita", "asi", 200, { A: [200, [200, "1 150>200"], [200, ""]], B: [200, [200, ""], [200, ""]] }],
  "10": ["asi quita", "obj", 200, { A: [150, [150, "1 200>150"], [200, ""]], B: [150, [200, "", 150], [150, "1 200>150"]] }],
  "11": ["asi quita", "p80", 130, { A: [80, [80, "1 200>80"], [130, ""]], B: [80, [130, "", 80], [80, "1 130>80"]] }],
  "12": ["asi quita", "p10", 60, { A: [10, [10, "1 200>10"], [60, ""]], B: [10, [60, "", 10], [10, "1 60>10"]] }],
  "16": ["p10 quita", "aporta", 10, { A: [null, [10, ""], [150, ""]], B: [null, [10, ""], [150, ""]] }],
  "20": ["p10 quita", "asi", 60, { A: [200, [200, "1 10>200"], [200, ""]], B: [200, [60, "", 200], [200, ""]] }],
  "23": ["asi", "p10", 60, { A: [200, [200, ""], [60, "", 200]], B: [10, [60, "", 10], [10, ""]] }],
  "24": ["obj", "p80", 80, { A: [150, [150, ""], [80, "", 150]], B: [80, [80, ""], [80, ""]] }],
  "26": ["asi", "p200", 250, { A: [200, [200, ""], [250, "", 200]], B: [200, [200, "1 250>200"], [200, "1 250>200"]] }],
  "28": ["asi", "mas50", 250, { A: [200, [200, ""], [250, "", 200]], B: [200, [200, "1 250>200"], [200, "1 250>200"]] }],
  "29b": ["asi quita", "p200", 250, { A: [200, [200, ""], [250, ""]], B: [200, [200, "1 250>200"], [200, "1 250>200"]] }],
  "29c": ["mas50", "mas50", 250, { A: [200, [200, ""], [200, "1 200>200"]], B: [200, [200, "1 200>200"], [200, ""]] }],
};
for (const [fila, [a, b, ideal, sale]] of Object.entries(FILAS)) for (const v of [330, 352]) test("fila " + fila + ", " + a + " / " + b + ", con la " + v + ": no peor que hoy, y lo que no se sabe se dice", async () => {
  const V = VIEJOS[v];
  for (const [primero, [hoy, conA, conB]] of Object.entries(sale)) for (const reinicia of [false, true]) {
    const orden = primero === "A" ? [0, 1] : [1, 0], que = "sube antes " + primero + (reinicia ? ", reiniciados" : "");
    const h = await corre([V, V], [a, b], orden, reinicia); assert.equal(h.c, hoy, "con dos viejos, " + que);
    for (const [i, [saldo, dicho, enViejo = saldo]] of [conA, conB].entries()) {
      const r = await corre(i ? [V, NUEVO] : [NUEVO, V], [a, b], orden, reinicia), quien = "el nuevo es " + "AB"[i] + ", " + que;
      assert.equal(r.c, saldo, quien); assert.equal(r.vieja, enViejo, "en el viejo, " + quien);
      for (const c of [r.c, r.vieja]) assert.ok(lejos(c, ideal) <= lejos(h.c, ideal), "más lejos de " + ideal + " que hoy, " + quien);
      assert.equal(dice(r.ms[i]), dicho, quien); todosIgual(r.sv, r.ms);
      // El viejo se actualiza: ya son dos nuevos. Nadie había escrito nada más, así que ni la cifra se mueve ni se vuelve a avisar.
      r.ms[1 - i] = await r.ms[1 - i].reinicia(NUEVO); r.ms[i] = await r.ms[i].reinicia(); const antes = r.sv.subidas;
      await asienta(r.sv, r.ms, 8); assert.equal(cifra(r.sv), saldo, "actualizado el viejo, " + quien); todosIgual(r.sv, r.ms);
      assert.equal(avisos(r.ms[0]) + avisos(r.ms[1]), 0, "no se repite, " + quien); assert.ok(r.sv.subidas - antes <= 4, "ni se quedan subiendo");
    }
  }
});
// El nuevo puso 10 y la quitó, llegó y se perdió la respuesta; el viejo la devuelve con 80. La cifra perdida está en su marca y en la lista
// de apartadas de la nube: se avisa y se guarda una vez.
for (const v of [330, 352]) test("quitada con otra cifra y la respuesta perdida, y la " + v + " la devuelve: un aviso y una copia", async () => {
  const sv = nube(semilla(), GASTOS), A = await movil(sv, NUEVO), B = await movil(sv, VIEJOS[v]);
  haz(A, "p10 quita"); haz(B, "p80"); A.red.pierde = true; await A.sube(); A.red.pierde = false;
  await asienta(sv, [B], 8); await asienta(sv, [A, B], 8);
  assert.equal(cifra(sv), 80); assert.equal(dice(A), "1 10>80"); todosIgual(sv, [A, B]);
});
// Con un segundo móvil viejo, de la otra versión, que solo abre: en todos los órdenes y actualizándose luego los dos, de uno en uno.
for (const fila of ["2", "5", "12", "16", "20", "26", "29b"]) test("fila " + fila + " con dos móviles viejos y uno nuevo: no peor que con tres viejos", async () => {
  const [a, b, ideal] = FILAS[fila], V = VIEJOS[330], W = VIEJOS[352];
  for (const orden of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    const h = await corre([V, V, W], [a, b, "nada"], orden);
    for (const i of [0, 1]) {
      const r = await corre(i ? [V, NUEVO, W] : [NUEVO, V, W], [a, b, "nada"], orden), que = "el nuevo es " + "AB"[i] + ", " + orden;
      for (const c of [r.c, r.vieja]) assert.ok(lejos(c, ideal) <= lejos(h.c, ideal), c + " está más lejos de " + ideal + " que hoy, " + h.c + ", " + que); assert.ok(avisos(r.ms[i]) <= 1, "un aviso como mucho, " + que); todosIgual(r.sv, r.ms);
      for (const k of [2, 1 - i]) { r.ms[k] = await r.ms[k].reinicia(NUEVO); await asienta(r.sv, r.ms, 8); assert.equal(cifra(r.sv), r.c, "actualizado uno más, " + que); todosIgual(r.sv, r.ms); }
      assert.ok(avisos(r.ms[i]) <= 1, "no se repite, " + que);
    }
  }
});
