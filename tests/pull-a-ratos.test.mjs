/* LA LECTURA GRANDE DE LA NUBE SE PREPARA A RATOS (23/12/2026).
 *
 * Con años de gastos, convertir las filas y mezclarlas en una sola tarea congelaba la pantalla justo al
 * levantarse la cortina. Se fija aquí, contra el bloque REAL de `syncCloudExpenses`:
 *   · ninguna tarea convierte más de un trozo y la mezcla va en otra;
 *   · el estado, {total, nuevos} y las escrituras a la nube son los del camino de un tirón, byte a byte,
 *     también si en CUALQUIERA de los descansos él corrige, borra o apunta un gasto o aprende una categoría;
 *   · si cambia la sesión, el dueño del histórico o empieza otra lectura, la preparada no se aplica;
 *   · con pocas filas o con la app escondida no se cede el hilo;
 *   · un cobro al que el banco le corrige la cuenta sigue siendo uno, también si queda tapado por el borrado de otro igual.
 * Todo con datos ficticios. */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createLogicSandbox } from "../scripts/load-pure-logic.mjs";

const read = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const cambia = (s, x, y) => { assert.equal(s.split(x).length, 2, "no encontrado: " + x); return s.replace(x, () => y); };
const order = JSON.parse(read("src/build-order.json"));
// Sin tiempo por trozo se cede cada 25 filas: los descansos caen siempre en el mismo sitio.
const nucleo = cambia(order.slice(0, order.indexOf("10-app-components.js")).map((f) => read("src/modules/" + f)).join("\n"), "LECTURA_RATO_MS=8", "LECTURA_RATO_MS=0");
const main = read("src/modules/11-app-main.js");
const a = main.indexOf("  const syncCloudExpenses=function(){"), z = main.indexOf("\n  // Al iniciar sesión:", a);
assert.ok(a >= 0 && z > a, "no se encontró syncCloudExpenses");
const real = main.slice(a, z), deUnTiron = cambia(real, "!lecturaGrande(rows)", "true");

const OWNER = "synthetic-owner", AHORA = Date.parse("2026-10-19T09:00:00.000Z");
class RelojFijo extends Date { constructor(...x) { super(...(x.length ? x : [AHORA])); } static now() { return AHORA; } }
const uuid = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
function memoria() { const d = new Map(); return { getItem: (k) => d.has(k) ? d.get(k) : null, setItem: (k, v) => d.set(k, String(v)), removeItem: (k) => d.delete(k) }; }

function entorno(src, visible = "visible", logic = nucleo) {
  const storage = memoria(), sandbox = createLogicSandbox({ localStorage: storage, Date: RelojFijo });
  sandbox.window.localStorage = storage;
  const c = vm.createContext(sandbox);
  vm.runInContext(logic, c);
  // Quien espera a que la app se esconda o vuelva; `seEsconde` avisa como el navegador.
  const oyen = new Set();
  Object.assign(c.document, { addEventListener: (t, f) => { if (t === "visibilitychange") oyen.add(f); }, removeEventListener: (t, f) => { oyen.delete(f); } });
  vm.runInContext("USER_OVERRIDES={};USER_CAT_RULES={};document.visibilityState='" + visible + "';", c);
  // `tareas`: qué se hizo entre descanso y descanso. `alCeder(n)` toca algo durante el descanso n.
  const env = { c, rows: [], nube: [], tareas: [{ filas: 0, mezclas: 0 }], alCeder: null, alBajar: null, sesion: { current: { user: { id: OWNER } } }, stateRef: { current: null } };
  env.oyen = oyen; env.seEsconde = () => { c.document.visibilityState = "hidden"; [...oyen].forEach((f) => f()); };
  const tarea = () => env.tareas[env.tareas.length - 1];
  const fila = c.expenseFromRow, mezcla = c.mergeExpensesFromCloud;
  c.expenseFromRow = function () { tarea().filas++; return fila.apply(this, arguments); };
  c.mergeExpensesFromCloud = function () { tarea().mezclas++; return mezcla.apply(this, arguments); };
  env.cedeReal = c.mcCedeHilo;
  // `setImmediate`: el temporizador de Windows tarda 15 ms y aquí hay cientos de descansos.
  c.mcCedeHilo = () => new Promise((ok) => setImmediate(() => {
    const n = env.tareas.push({ filas: 0, mezclas: 0 }) - 1;
    if (env.alCeder) env.alCeder(n);
    ok();
  }));
  const cloud = vm.runInContext("cloud", c);
  cloud.pullExpenses = async (proof) => {
    if (proof) { proof.valid = true; proof.userId = OWNER; }
    const rows = env.rows.map((r) => ({ ...r }));
    if (env.alBajar) env.alBajar();
    return rows;
  };
  cloud.pullState = () => Promise.resolve(null);
  for (const m of ["setExpenseCat", "setExpenseRecibo", "setExpenseDup"]) cloud[m] = (e, x) => { env.nube.push([m, e && e.id, x]); return Promise.resolve(1); };
  c.subirGasto = (e, donde) => { env.nube.push(["subir", e.id, donde]); };
  c.subirGastosEnLotes = (l, donde) => { l.forEach((e) => env.nube.push(["lote", e.id, donde])); };
  const factory = vm.runInContext("(function(env){const stateRef=env.stateRef,sessionRef=env.sesion;" +
    "const wR={current:false},wS={current:0},wP={current:null},wC={current:[]},wRead={current:null},wOwner={current:null};const retryObAbsorbedCloud=function(){return Promise.resolve();};" +
    "const set=function(u){const prev=stateRef.current;let next=typeof u==='function'?u(prev):u;if(next===prev)return;" +
    "if(next.expenses!==prev.expenses||next.gemelos!==prev.gemelos||next.deleted!==prev.deleted)next=reconcileGemelosAutomaticos(next,prev);" +
    "stateRef.current=Object.assign({},next,{_savedAt:Date.now()});};" + src + "env.otraLectura=function(){wS.current++;};return syncCloudExpenses;})", c);
  const run = factory(env);
  env.pull = async () => { const r = await run(); await new Promise((ok) => setTimeout(ok, 5)); return r; };
  return env;
}

const sinReloj = (s) => JSON.stringify(s, (k, v) => (k === "lastSync" || k === "_savedAt" ? undefined : v));
const N = 620, TIENDAS = ["Mercadona", "Bar Pepe", "Netflix", "Gasolinera Repsol", "Café Sintético", "Tienda Rara"];
const FUENTES = ["manual", "ob:caixabank#reftx-", "macrodroid", "ob:sabadell#accacc-1#reftx-", "ob-hist:sabadell#reftx-"];
function filas() {
  return Array.from({ length: N }, (_, i) => {
    const f = FUENTES[i % FUENTES.length];
    return { id: uuid(i + 1), user_id: OWNER, fecha: new Date(AHORA - (i % 300) * 864e5 - i * 1000).toISOString(), importe: i % 97 === 0 ? -(i + 1) : ((i * 37) % 9000) / 100 + 0.5,
      comercio: TIENDAS[i % TIENDAS.length], cat: i % 3 ? "otros" : "", source: f.endsWith("-") ? f + i : f };
  });
}
// Local: la nube de antes sin lo último, un gasto que aún no subió y una categoría elegida a mano.
function estado(c) {
  const exps = vm.runInContext("expensesFromRows", c)(filas().slice(9), OWNER).map((e) => ({ ...e }));
  vm.runInContext("expenseRowMemoReset()", c);
  exps[3].category = "ocio"; exps[3].catStale = ["otros"];
  exps.unshift({ id: uuid(9001), date: "2026-10-18T10:00:00.000Z", amount: 21, merchant: "Sin Subir", category: "otros", source: "manual" });
  return { _historyOwner: OWNER, expenses: exps, gemelos: [], deleted: [], deletedAt: {}, fixed: [], debts: [], goals: [], accounts: [], settings: {}, catOverrides: {}, obAbsorbedPending: [], obAbsorbedConfirmed: [], lastSync: 1 };
}
function prepara(src, visible, logic) {
  const e = entorno(src, visible, logic);
  e.stateRef.current = estado(e.c); e.rows = filas(); e.tareas = [{ filas: 0, mezclas: 0 }];
  return e;
}
const foto = (e, r) => ({ r: JSON.stringify(r), estado: sinReloj(e.stateRef.current), nube: JSON.stringify(e.nube) });

test("ninguna tarea convierte más de un trozo y la mezcla va aparte", async () => {
  const e = prepara(real), v = prepara(deUnTiron);
  const re = await e.pull(), rv = await v.pull();
  assert.equal(v.tareas.length, 1, "premisa: el otro camino va de un tirón");
  assert.ok(Math.max(...e.tareas.map((t) => t.filas)) <= 25 + 1, "un trozo por tarea: " + e.tareas.map((t) => t.filas));
  assert.equal(e.tareas.reduce((s, t) => s + t.filas, 0), v.tareas[0].filas, "y nada se convierte dos veces");
  assert.equal(e.tareas.reduce((s, t) => s + t.mezclas, 0), 1, "se mezcla una vez");
  assert.equal(e.tareas.at(-1).mezclas, 0, "y no en la tarea que aplica el resultado");
  assert.deepEqual(foto(e, re), foto(v, rv));
  assert.ok(re.nuevos > 0 && e.nube.length > 0, "premisa: había algo que traer y algo que subir");
  // Con lo mismo en la nube, todo sigue siendo el mismo objeto.
  const s = e.stateRef.current; await e.pull();
  assert.equal(e.stateRef.current, s);
});

// Calcularlas dentro de la mezcla era la mitad de su tarea: el tirón al volver a la app con años de gastos (24/12/2026).
test("las claves con las que se casa cada gasto llegan hechas a la mezcla, por trozos", async () => {
  const e = prepara(real), nuevas = (k, f) => { const o = e.c[f]; e.c[f] = function (x, s) { const t = e.tareas.at(-1); if (s && s[k] && !s[k].has(x)) t.claves = (t.claves || 0) + 1; return o.apply(this, arguments); }; };
  nuevas("referenceKeys", "expenseReferenceScope"); nuevas("mergeKeys", "expenseMergeKey");
  await e.pull();
  const i = e.tareas.findIndex((t) => t.mezclas), antes = e.tareas.slice(i - 10, i).map((t) => t.claves || 0);
  assert.ok(antes.every((n) => n > 0 && n <= 50), "un trozo por tarea: " + antes);
  assert.ok((e.tareas[i].claves || 0) <= 50, "la mezcla solo calcula las de su último trozo: " + e.tareas[i].claves);
});

// Con las claves hechas, casar 6.000 gastos seguía siendo una sola tarea de 190 ms con el procesador a un cuarto (24/12/2026).
test("casar los gastos también va por trozos", async () => {
  const e = prepara(real), casa = e.c.expenseUuidIdentity, ordinal = e.c.obOrdinalOf;
  e.c.expenseUuidIdentity = function () { const t = e.tareas.at(-1); t.casadas = (t.casadas || 0) + 1; return casa.apply(this, arguments); };
  e.c.obOrdinalOf = function () { const t = e.tareas.at(-1); t.ordinales = (t.ordinales || 0) + 1; return ordinal.apply(this, arguments); };
  await e.pull();
  const i = e.tareas.findIndex((t) => t.mezclas), suyas = e.tareas.slice(i + 1, -1), suma = (k) => suyas.reduce((s, t) => s + (t[k] || 0), 0);
  assert.ok(suma("casadas") > N && suma("ordinales") > N, "premisa: aquí se casan todas");
  // La búsqueda de repetidos es la única vuelta entera que queda: por fila solo mira un índice.
  const enteras = suyas.filter((t) => t.casadas > 60);
  assert.ok(enteras.length <= 1 && enteras.every((t) => t.casadas <= N), "un trozo por tarea: " + suyas.map((t) => t.casadas || 0));
  assert.ok(Math.max(...suyas.map((t) => t.ordinales || 0)) <= 110, "y los ordinales: " + suyas.map((t) => t.ordinales || 0));
});

// La tarea que aplica rehacía la búsqueda de lápidas, la tabla de claves y los nombres viejos: 70 ms con el procesador a un cuarto (24/12/2026).
test("la tarea que aplica la lectura no repite por fila lo que ya venía hecho", async () => {
  const mira = async (src) => {
    const e = prepara(src);
    for (const f of ["expenseIsTombstoned", "expenseRenameKey"]) { const o = e.c[f]; e.c[f] = function () { const t = e.tareas.at(-1); t[f] = (t[f] || 0) + 1; return o.apply(this, arguments); }; }
    await e.pull(); return e.tareas.at(-1);
  };
  const t = await mira(real), v = await mira(deUnTiron);
  // Queda una vuelta, la de los gemelos, que es del estado y no de la lectura.
  assert.ok(v.expenseIsTombstoned >= 2 * N, "premisa: de un tirón se miran otra vez: " + v.expenseIsTombstoned);
  assert.ok(t.expenseIsTombstoned <= N * 1.2, "lápidas: " + t.expenseIsTombstoned);
  assert.ok((t.expenseRenameKey || 0) <= 60, "nombres viejos: " + t.expenseRenameKey);
});

const cambiosSuyos = {
  "corrige un gasto": (e) => { const s = e.stateRef.current; e.stateRef.current = { ...s, expenses: s.expenses.map((x) => x.id === uuid(40) ? { ...x, category: "ocio", catStale: [x.category], expenseEditAt: AHORA } : x) }; },
  "borra un gasto": (e) => { e.stateRef.current = vm.runInContext("(function(s,id){const e=s.expenses.find(function(x){return x.id===id;});return Object.assign({},s,lapidaPon(s,keyOfExpense(e),Date.now()),{expenses:s.expenses.filter(function(x){return x!==e;})});})", e.c)(e.stateRef.current, uuid(41)); },
  "apunta un gasto": (e) => { const s = e.stateRef.current; e.stateRef.current = { ...s, expenses: [{ id: uuid(9002), date: "2026-10-19T08:00:00.000Z", amount: 5, merchant: "Recién Apuntado", category: "otros", source: "manual" }, ...s.expenses] }; },
  "enseña una categoría": (e) => { vm.runInContext("USER_OVERRIDES=Object.assign({},USER_OVERRIDES,{'tienda rara':'ocio'});", e.c); },
  "enseña una regla": (e) => { vm.runInContext("USER_CAT_RULES=Object.assign({},USER_CAT_RULES,{'bar pepe|caixabank|1':{cat:'ocio',at:1}});", e.c); },
  "cambia de dueño el histórico": (e) => { e.stateRef.current = { ...e.stateRef.current, _historyOwner: "otra-cuenta" }; },
};
for (const [nombre, toca] of Object.entries(cambiosSuyos)) {
  test("en cualquier descanso: " + nombre, async () => {
    const v = prepara(deUnTiron); v.alBajar = () => toca(v);
    const debe = foto(v, await v.pull());
    const ref = prepara(real), sinTocar = foto(ref, await ref.pull()), descansos = ref.tareas.length - 1;
    assert.ok(descansos >= N / 25, "premisa: hay descansos de sobra: " + descansos);
    assert.notDeepEqual(debe, sinTocar, "premisa: tocar eso cambia el resultado");
    // Los de convertir son todos iguales: basta con el primero, uno de en medio y todos los del final.
    for (const n of [1, 12, ...Array.from({ length: 5 }, (_, i) => descansos - i)]) {
      const e = prepara(real); let hecho = 0;
      e.alCeder = (k) => { if (k === n) { hecho++; toca(e); } };
      assert.deepEqual(foto(e, await e.pull()), debe, "descanso " + n + " de " + descansos);
      assert.equal(hecho, 1);
      // Y lo que se repite, a ratos también: la tarea que aplica no convierte ni mezcla.
      if (nombre !== "cambia de dueño el histórico") assert.equal(e.tareas.at(-1).mezclas, 0, "de un tirón tras el descanso " + n);
    }
  });
}

test("si cambia la sesión en un descanso, la lectura no se aplica ni sube nada", async () => {
  for (const n of [1, 12, 27]) {
    const e = prepara(real), s = e.stateRef.current;
    e.alCeder = (k) => { if (k === n) e.sesion.current = { user: { id: "otra-persona" } }; };
    const r = await e.pull();
    assert.equal(r.total, 0); assert.equal(e.stateRef.current, s); assert.deepEqual(e.nube, []);
  }
});

test("si empieza otra lectura en un descanso, la vieja se deja", async () => {
  const e = prepara(real), s = e.stateRef.current;
  e.alCeder = (k) => { if (k === 3) e.otraLectura(); };
  await Promise.race([e.pull(), new Promise((ok) => setTimeout(ok, 300))]);
  assert.equal(e.stateRef.current, s); assert.deepEqual(e.nube, []); assert.equal(e.tareas.length, 4, "y no sigue convirtiendo");
});

test("con pocas filas o con la app escondida no se cede el hilo", async () => {
  const pocas = prepara(real); pocas.rows = pocas.rows.slice(0, 400);
  await pocas.pull(); assert.equal(pocas.tareas.length, 1);
  const oculta = prepara(real, "hidden");
  await oculta.pull(); assert.equal(oculta.tareas.length, 1);
});

test("si se esconde a media lectura, acaba sin esperar al temporizador y ni pierde ni dobla nada", async () => {
  const v = prepara(deUnTiron), debe = foto(v, await v.pull());
  for (const n of [1, 12, 25]) {
    // Con la app escondida, Android puede tener el temporizador parado hasta que se vuelve: aquí no salta nunca.
    const e = prepara(real); let descansos = 0, cede = false;
    e.c.mcCedeHilo = () => { cede = true; const p = e.cedeReal(); cede = false; return p; };
    e.c.setTimeout = (f, ms) => { if (cede && ++descansos >= n) { e.c.document.visibilityState = "hidden"; if (descansos > n) return 0; } return setTimeout(f, ms); };
    const r = await Promise.race([e.pull(), new Promise((ok) => setTimeout(ok, 1500, "parada"))]);
    assert.notEqual(r, "parada", "se quedó esperando, escondida en el descanso " + n);
    assert.equal(descansos, n, "ni un descanso más");
    assert.deepEqual(foto(e, r), debe);
    // Al volver se lee otra vez, y lo mismo no cambia nada.
    e.c.document.visibilityState = "visible"; e.c.setTimeout = setTimeout;
    const s = e.stateRef.current; await e.pull();
    assert.equal(e.stateRef.current, s);
  }
});

test("escondida justo al empezar un descanso, con el temporizador ya congelado, también acaba", async () => {
  const v = prepara(deUnTiron), debe = foto(v, await v.pull());
  for (const n of [1, 12, 25]) {
    const e = prepara(real); let descansos = 0, cede = false;
    e.c.mcCedeHilo = () => { cede = true; const p = e.cedeReal(); cede = false; return p; };
    // El descanso `n` se programa con la app a la vista y se esconde después: ese temporizador no salta nunca.
    e.c.setTimeout = (f, ms) => { if (cede && ++descansos === n) { setTimeout(e.seEsconde, 5); return 0; } return setTimeout(f, ms); };
    const r = await Promise.race([e.pull(), new Promise((ok) => setTimeout(ok, 1500, "parada"))]);
    assert.notEqual(r, "parada", "se quedó esperando en el descanso " + n);
    assert.equal(descansos, n, "ni un descanso más"); assert.equal(e.oyen.size, 0, "no deja a nadie escuchando");
    assert.deepEqual(foto(e, r), debe);
  }
});

/* UN COBRO QUE CAMBIA DE CUENTA. El banco corrige la cuenta de la fila (mismo id): sigue siendo una. Y si él había
   borrado otra igual en la cuenta nueva, esa lápida la tapa: la compra vuelve a la cuenta de antes en vez de
   desaparecer, y para eso la mezcla necesita la lectura ENTERA, también lo tapado (`leidas`). */
const cobro = (n, acc) => ({ id: uuid(n), user_id: OWNER, fecha: "2026-10-17T12:00:00.000Z", importe: 25, comercio: "Tienda Ejemplo", cat: "otros", source: "ob:trade_republic#acc" + acc + "#refmovida-" + n });
const iguales = (e) => { const s = e.stateRef.current, del = e.c.expenseDeletedSet(s);
  return Array.from(s.expenses.filter((x) => x.merchant === "Tienda Ejemplo" && !e.c.expenseIsTombstoned(x, del)), (x) => +x.id.slice(-4) + "@" + x.obAcc); };
async function cambiaDeCuenta(src, visible, logic, corta) {
  const e = prepara(src, visible, logic), base = e.rows, pasos = [];
  const lee = async (...suyas) => { e.rows = base.concat(suyas); e.tareas = [{ filas: 0, mezclas: 0 }]; const r = await e.pull(); pasos.push(iguales(e)); return foto(e, r); };
  await lee(cobro(9101, "T1"));
  const movida = await lee(cobro(9101, "T2"));
  const s = e.stateRef.current, otra = e.c.expenseFromRow(cobro(9102, "T2"));
  e.stateRef.current = { ...s, deleted: s.deleted.concat(e.c.expenseDeletionKey(otra)) };
  if (corta) await corta(e, () => lee(cobro(9101, "T2")));
  const tapada = await lee(cobro(9101, "T2")), otraVez = await lee(cobro(9101, "T2"));
  return { pasos, fotos: [movida, tapada, otraVez], tareas: e.tareas.length };
}
const BIEN = [["9101@T1"], ["9101@T2"], ["9101@T1"], ["9101@T1"]];
test("★ un cobro que cambia de cuenta se queda en uno, a ratos igual que de un tirón", async () => {
  const v = await cambiaDeCuenta(deUnTiron), e = await cambiaDeCuenta(real), oculta = await cambiaDeCuenta(real, "hidden");
  assert.deepEqual(v.pasos, BIEN); assert.equal(v.tareas, 1);
  assert.ok(e.tareas > N / 25, "premisa: esta sí va a ratos");
  assert.deepEqual(e, { ...v, tareas: e.tareas }); assert.deepEqual(oculta, v);
});
test("★ sin la lectura entera, ese cobro tapado desaparecería al leer a ratos", async () => {
  const sin = cambia(nucleo, "readStartedAt, del, suyo, out, true);", "readStartedAt, del, suyo, undefined, true);");
  assert.deepEqual((await cambiaDeCuenta(real, "visible", sin)).pasos, [["9101@T1"], ["9101@T2"], [], []]);
});
test("ese cobro, con la lectura cortada a medias, sin red o escondiendo la app, acaba igual", async () => {
  const debe = (await cambiaDeCuenta(deUnTiron)).fotos;
  const cortes = {
    "se pide otra lectura": async (e, lee) => { let otra = null; e.alCeder = (k) => { if (k === 14 && !otra) otra = e.pull(); }; await lee(); assert.ok(otra); await otra; e.alCeder = null; },
    "se cae la red al bajar": async (e, lee) => { const s = e.stateRef.current; e.alBajar = () => { throw new Error("sin red"); }; await lee().catch(() => {}); e.alBajar = null; assert.equal(e.stateRef.current, s, "sin red no se toca nada"); },
    "se esconde la app": async (e, lee) => { const cede = e.c.mcCedeHilo; let n = 0; e.c.mcCedeHilo = () => { if (++n === 14) e.seEsconde(); return n < 14 ? cede() : e.cedeReal(); }; await lee(); assert.ok(n >= 14); e.c.mcCedeHilo = cede; e.c.document.visibilityState = "visible"; },
  };
  for (const [caso, corta] of Object.entries(cortes)) {
    const r = await cambiaDeCuenta(real, "visible", nucleo, corta);
    assert.deepEqual(r.pasos.slice(-1), BIEN.slice(-1), caso); assert.equal(JSON.parse(r.fotos.at(-1).estado).expenses.length, JSON.parse(debe.at(-1).estado).expenses.length, caso);
    assert.equal(r.fotos.at(-1).estado, debe.at(-1).estado, caso);
  }
});
test("si a media lectura cambia la cartera, ese cobro no entra en la de otra persona", async () => {
  for (const n of [1, 14, 27]) {
    const e = prepara(real); e.rows = e.rows.concat(cobro(9101, "T1"));
    const suya = { ...e.stateRef.current, _historyOwner: "otra-cuenta", expenses: [] };
    e.alCeder = (k) => { if (k === n) { e.sesion.current = { user: { id: "otra-cuenta" } }; e.stateRef.current = suya; } };
    const r = await e.pull();
    assert.equal(r.total, 0); assert.equal(e.stateRef.current, suya); assert.deepEqual(e.nube, []);
  }
});

// El estado de la nube baja sin gastos, y repasar el histórico entero para eso eran 160-180 ms de un tirón (24/12/2026).
test("mezclar el estado de la nube encuentra el histórico ya repasado, y da lo mismo que repasarlo entonces", async () => {
  const e = prepara(real), c = e.c, lista = e.stateRef.current.expenses, ordinal = c.obOrdinalOf, copia = () => lista.map((x) => ({ ...x }));
  // Un cargo pendiente, dos iguales del mismo día y uno a cero: lo que esa cuenta sí cambia.
  const banco = lista.find((x) => x.source === "ob" && x.extId);
  lista.push({ ...banco, id: uuid(9100), extId: "pendiente", obPending: true }, { ...banco, id: uuid(9101), extId: "otra", obPending: undefined }, { ...banco, id: uuid(9102), amount: 0 });
  let n = 0; c.obOrdinalOf = function () { n++; const t = e.tareas.at(-1); t.ordinales = (t.ordinales || 0) + 1; return ordinal.apply(this, arguments); };
  const esperado = c.mergeExpenses(copia(), [], {}); assert.ok(n > N, "premisa: repasarlo mira todas las filas"); assert.notEqual(esperado.list.length, lista.length, "premisa: y cambia algo");
  const bajada = main.slice(main.indexOf("cloud.pullState().then(", main.indexOf("const transport=")) + 23, main.indexOf(").then(function(cloudPack){\n      if(cloudPullRef.current!==read||sessionRef"));
  const llega = vm.runInContext("(function(stateRef,cloudPullRef,read){return " + bajada + ";})", c), read = {}, vuelo = { current: read }, pack = { data: {} };
  e.tareas = [{}]; n = 0; assert.equal(await llega(e.stateRef, vuelo, read)(pack), pack, "la respuesta sigue su camino");
  assert.ok(e.tareas.length > 20 && Math.max(...e.tareas.map((t) => t.ordinales || 0)) <= 110, "por trozos: " + e.tareas.map((t) => t.ordinales || 0));
  n = 0; const r = c.mergeExpenses(lista, [], {}); assert.ok(n < 25, "ya estaba hecho: " + n);
  assert.equal(JSON.stringify(r), JSON.stringify(esperado)); assert.notEqual(c.mergeExpenses(lista, [], {}).list, r.list, "cada vez, una copia");
  // Un pendiente que ya tiene su asiento depende de los borrados de ese momento: esa lista se repasa entonces.
  const conAsiento = [...lista, { ...banco, id: uuid(9300), obPending: true }]; await c.mezclaSolasARatos(conAsiento, () => true);
  n = 0; assert.equal(JSON.stringify(c.mergeExpenses(conAsiento, [], {})), JSON.stringify(c.mergeExpenses(conAsiento.map((x) => ({ ...x })), [], {}))); assert.ok(n > 2 * N);
  // Con gastos que llegan, con otra lista o si cambia algo a media espera, la cuenta de siempre.
  n = 0; assert.equal(JSON.stringify(c.mergeExpenses(lista, [{ ...banco, id: uuid(9200), extId: "nueva" }], {})), JSON.stringify(c.mergeExpenses(copia(), [{ ...banco, id: uuid(9200), extId: "nueva" }], {}))); assert.ok(n > N);
  const otra = e.stateRef.current.expenses = copia(); e.tareas = [{}]; e.alCeder = (k) => { if (k === 5) e.stateRef.current = { ...e.stateRef.current, expenses: copia() }; };
  assert.equal(await llega(e.stateRef, vuelo, read)(pack), pack); assert.equal(e.tareas.length, 6, "se deja en cuanto cambia"); n = 0; c.mergeExpenses(otra, [], {}); assert.ok(n > N, "a medias no vale");
  e.alCeder = null; e.tareas = [{}]; e.stateRef.current.expenses = copia().slice(0, 300); assert.equal(llega(e.stateRef, vuelo, read)(pack), pack, "con pocas, ni se espera"); assert.equal(e.tareas.length, 1);
});
