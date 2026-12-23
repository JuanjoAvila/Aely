/* LA LECTURA GRANDE DE LA NUBE SE PREPARA A RATOS (23/12/2026).
 *
 * Con años de gastos, convertir las filas y mezclarlas en una sola tarea congelaba la pantalla justo al
 * levantarse la cortina. Se fija aquí, contra el bloque REAL de `syncCloudExpenses`:
 *   · ninguna tarea convierte más de un trozo y la mezcla va en otra;
 *   · el estado, {total, nuevos} y las escrituras a la nube son los del camino de un tirón, byte a byte,
 *     también si en CUALQUIERA de los descansos él corrige, borra o apunta un gasto o aprende una categoría;
 *   · si cambia la sesión, el dueño del histórico o empieza otra lectura, la preparada no se aplica;
 *   · con pocas filas o con la app escondida no se cede el hilo.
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
const logic = cambia(order.slice(0, order.indexOf("10-app-components.js")).map((f) => read("src/modules/" + f)).join("\n"), "LECTURA_RATO_MS=8", "LECTURA_RATO_MS=0");
const main = read("src/modules/11-app-main.js");
const a = main.indexOf("  const syncCloudExpenses=function(){"), z = main.indexOf("\n  // Al iniciar sesión:", a);
assert.ok(a >= 0 && z > a, "no se encontró syncCloudExpenses");
const real = main.slice(a, z), deUnTiron = cambia(real, "!lecturaGrande(rows)", "true");

const OWNER = "synthetic-owner", AHORA = Date.parse("2026-10-19T09:00:00.000Z");
class RelojFijo extends Date { constructor(...x) { super(...(x.length ? x : [AHORA])); } static now() { return AHORA; } }
const uuid = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
function memoria() { const d = new Map(); return { getItem: (k) => d.has(k) ? d.get(k) : null, setItem: (k, v) => d.set(k, String(v)), removeItem: (k) => d.delete(k) }; }

function entorno(src, visible = "visible") {
  const storage = memoria(), sandbox = createLogicSandbox({ localStorage: storage, Date: RelojFijo });
  sandbox.window.localStorage = storage;
  const c = vm.createContext(sandbox);
  vm.runInContext(logic, c);
  vm.runInContext("USER_OVERRIDES={};USER_CAT_RULES={};document.visibilityState='" + visible + "';", c);
  // `tareas`: qué se hizo entre descanso y descanso. `alCeder(n)` toca algo durante el descanso n.
  const env = { c, rows: [], nube: [], tareas: [{ filas: 0, mezclas: 0 }], alCeder: null, alBajar: null, sesion: { current: { user: { id: OWNER } } }, stateRef: { current: null } };
  const tarea = () => env.tareas[env.tareas.length - 1];
  const fila = c.expenseFromRow, mezcla = c.mergeExpensesFromCloud;
  c.expenseFromRow = function () { tarea().filas++; return fila.apply(this, arguments); };
  c.mergeExpensesFromCloud = function () { tarea().mezclas++; return mezcla.apply(this, arguments); };
  env.cedeReal = c.mcCedeHilo;
  c.mcCedeHilo = () => new Promise((ok) => setTimeout(() => {
    const n = env.tareas.push({ filas: 0, mezclas: 0 }) - 1;
    if (env.alCeder) env.alCeder(n);
    ok();
  }, 0));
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
function prepara(src, visible) {
  const e = entorno(src, visible);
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
