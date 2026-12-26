/* VARIOS MÓVILES DE UNA MISMA CARTERA, para las metas: `set`, `pushAppState`, `syncFromCloud`, `syncCloudExpenses` y `cloud`
   son los REALES; aquí solo se inventa el servidor (la fila de `app_state` con su CAS y la tabla de gastos) y quién hace cada
   cosa y cuándo. `fuentes` es la carpeta de otra versión: la misma prueba sirve para verla fallar en lo publicado y para
   mezclar un móvil al día con otro sin actualizar. Datos ficticios. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { codeMask } from "../../scripts/beta-source-code.mjs";
import { createLogicSandbox } from "../../scripts/load-pure-logic.mjs";
import { commitCloudFixture } from "./cloud-commit-fixture.mjs";

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const DUENO = "synthetic-owner";
export const copia = (v) => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
export const uuid = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");

/* La 330 y la 352, las que llevan los móviles sin actualizar: son su código de verdad, sacado del historial, porque imitarlas quitándole
   piezas a esta ya dio por bueno lo que no era. */
export const V330 = "commit:ffed721008921b69897b0c7c2fe115302f948a81", V352 = "commit:44f007d1073e6d9fe88bf85076bbe40351c7deb5";
function deCommit(sha, f) {
  // Sin las GIT_* heredadas: con ellas se leería el repositorio de quien lanza la prueba.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")));
  return execFileSync("git", ["show", sha + ":src/" + f], { cwd: RAIZ, env, encoding: "utf8", maxBuffer: 1 << 26, windowsHide: true });
}
export function leeFuentes(dir = RAIZ, cambia = (f, s) => s) {
  const crudo = (f) => dir.startsWith("commit:") ? deCommit(dir.slice(7), f) : fs.readFileSync(path.join(dir, "src", f), "utf8");
  const lee = (f) => cambia(f, crudo(f).replace(/\r\n/g, "\n"));
  const orden = JSON.parse(crudo("build-order.json"));
  // La ardilla puede no existir en la versión que se prueba: se le pone la de esta rama y, si tampoco la tiene, va sin ella.
  const ard = [dir, RAIZ].filter((d) => !d.startsWith("commit:")).map((d) => path.join(d, "src", "lazy", "chat-mover.js")).find((f) => fs.existsSync(f));
  // La unión de las metas con la nube va aparte desde el 26/12/2026; las versiones de antes la llevan dentro.
  const nubeAparte = lee("modules/00-core.js").includes('"metas-nube.js"') ? "\n" + lee("lazy/metas-nube.js") : "";
  return {
    logica: orden.slice(0, orden.indexOf("10-app-components.js")).map((f) => lee("modules/" + f)).join("\n") + nubeAparte,
    app: lee("modules/11-app-main.js"), plan: lee("modules/09-tab-debts-goals.js"),
    ardilla: ard ? cambia("lazy/chat-mover.js", fs.readFileSync(ard, "utf8").replace(/\r\n/g, "\n")) : null,
  };
}
// Son ficheros grandes y cada móvil saca de ellos varios trozos: la máscara se hace una vez.
const mascaras = new Map(), compilada = new WeakMap();
const mascara = (s) => { if (!mascaras.has(s)) mascaras.set(s, codeMask(s)); return mascaras.get(s); };
function bloque(s, desde) {
  const m = mascara(s), a = m.indexOf(desde); assert.ok(a >= 0, "no está: " + desde);
  let b = m.indexOf("{", a) + 1, n = 1;
  for (; n && b < m.length; b++) { if (m[b] === "{") n++; if (m[b] === "}") n--; }
  assert.equal(n, 0); return s.slice(a, b);
}
function trozo(s, desde, hasta) { const a = s.indexOf(desde), z = s.indexOf(hasta, a); assert.ok(a >= 0 && z > a, "no está: " + desde); return s.slice(a, z); }

/* La nube como la lee cada uno. Un móvil al día guarda en `apartado` lo que un móvil viejo habría perdido al verlo moverse (26/12/2026):
   él ve la cifra entera y el viejo, los campos de siempre. Sin `m`, la del último móvil al día que se abrió. */
export function leida(sv, m) {
  const c = m ? m.c : sv.lector;
  return c && typeof c.goalNubeLee === "function" ? copia(c.goalNubeLee(copia(sv.fila.data)).data) : sv.fila.data;
}
export function nube(estado, filas) {
  const sv = { ahora: Date.parse("2026-11-02T12:00:00Z"), fila: { user_id: DUENO, data: copia(estado), updated_at: "2026-11-02T11:00:00.000Z" }, gastos: copia(filas), subidas: 0, escrituras: 0 };
  sv.pasa = (ms = 1000) => { sv.ahora += ms; };
  // Un móvil habla con el servidor por su propia red: `red.corta` la tumba y `red.pierde` guarda lo enviado y pierde la respuesta.
  sv.sdk = (red) => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: DUENO }, expires_at: (sv.ahora + red.desfase) / 1000 + 3600 } }, error: null }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
    rpc: async () => ({ data: null, error: null }),
    from(tabla) {
      if (tabla === "app_events") return { insert: async () => ({ error: null }) };
      assert.ok(tabla === "app_state" || tabla === "expenses", "tabla " + tabla);
      let op = "select", valor = null, lim = Infinity, orden = null; const donde = [];
      const casa = (r) => donde.every(([o, k, v]) => o === "eq" ? r[k] === v : o === "in" ? v.includes(r[k]) : o === "lt" ? r[k] < v : r[k] >= v);
      const hace = () => {
        if (red.corta) throw new Error("sin red");
        if (tabla === "app_state") {
          if (op === "select") return sv.fila && casa(sv.fila) ? [copia(sv.fila)] : [];
          if (op === "insert" ? sv.fila : !(sv.fila && casa(sv.fila))) { if (op === "insert") throw Object.assign(new Error("repetida"), { code: "23505" }); return []; }
          sv.fila = copia(valor); sv.subidas++;
          if (red.pierde) { red.pierde = false; throw new Error("respuesta perdida"); }
          return [copia(sv.fila)];
        }
        if (op === "select") { let r = sv.gastos.filter(casa); if (orden) r = r.slice().sort((a, b) => (a[orden[0]] < b[orden[0]] ? -1 : 1) * (orden[1] ? 1 : -1)); return copia(r.slice(0, lim)); }
        sv.escrituras++;
        if (op === "update") { const r = sv.gastos.filter(casa); r.forEach((x) => Object.assign(x, copia(valor))); return copia(r); }
        if (op === "delete") { const r = sv.gastos.filter(casa); sv.gastos = sv.gastos.filter((x) => !r.includes(x)); return copia(r); }
        const altas = (Array.isArray(valor) ? valor : [valor]).filter((v) => !sv.gastos.some((x) => ["fecha", "importe", "comercio"].every((k) => x[k] === v[k])));
        altas.forEach((v) => sv.gastos.push(Object.assign({ user_id: DUENO }, copia(v)))); return copia(altas);
      };
      const corre = async () => { try { return { data: hace(), error: null }; } catch (error) { return { data: null, error }; } };
      const q = {
        select: () => q, abortSignal: () => q, order: (k, o) => { orden = [k, !!(o && o.ascending)]; return q; }, limit: (n) => { lim = n; return q; },
        maybeSingle: async () => { const r = await corre(); return { data: r.data && r.data[0] || null, error: r.error }; }, then: (a, b) => corre().then(a, b),
      };
      for (const o of ["update", "insert", "upsert", "delete"]) q[o] = (v) => { op = o; valor = copia(v); return q; };
      for (const o of ["eq", "lt", "gte", "in"]) q[o] = (k, v) => { donde.push([o, k, v]); return q; };
      return q;
    },
  });
  return sv;
}

// `desfase`: milisegundos que el reloj de ese móvil va adelantado (o, en negativo, atrasado).
export async function movil(sv, fuentes, disco = new Map(), desfase = 0) {
  const red = { corta: false, pierde: false, desfase }, avisos = [];
  const guarda = { getItem: (k) => disco.has(k) ? disco.get(k) : null, setItem: (k, v) => { disco.set(k, String(v)); }, removeItem: (k) => { disco.delete(k); } };
  class Reloj extends Date { constructor(...a) { super(...(a.length ? a : [sv.ahora + red.desfase])); } static now() { return sv.ahora + red.desfase; } }
  const caja = createLogicSandbox({ localStorage: guarda, Date: Reloj, AbortController });
  caja.window.localStorage = guarda; caja.window.supabase = { createClient: () => sv.sdk(red) };
  const c = vm.createContext(caja);
  if (!compilada.has(fuentes)) compilada.set(fuentes, new vm.Script(fuentes.logica));
  compilada.get(fuentes).runInContext(c);
  if (fuentes.ardilla) vm.runInContext(bloque(fuentes.ardilla, "function cmQuitaMeta("), c);
  if (typeof c.goalNubeLee === "function") sv.lector = c;
  c.mcDatosRecordar(DUENO, DUENO);
  const clave = "prueba_moviles", dep = {
    cloudMergeKey: { current: Symbol("mezcla") }, cloudPullRef: { current: null }, cloudReadRef: { current: null }, obAbsorbedWriteBlocked: { current: false },
    stateRef: { current: null }, sessionRef: { current: { user: { id: DUENO } } }, cloudUpdatedAtRef: { current: null }, pullOkRef: { current: null }, uid: DUENO,
    bankJustConnected: { current: false }, useCallback: (f) => f, useRef: (v) => ({ current: v }), showToast: (x) => { avisos.push(x); }, mcBootReady() {}, retryObAbsorbedCloud: async () => {},
  };
  // `oculta`: la app en segundo plano o con otro aviso encima, sin nadie que lea lo que salga.
  const m = { c, red, avisos, disco, subir: false, sets: 0, oculta: false };
  const dice = (x) => { if (!m.oculta) avisos.push(x); };
  // Desde el 24/12/2026 el 70 y el 71 salen de la cola guardada; antes eran un toast suelto, y así van en las versiones de atrás.
  const enCola = !fuentes.app.includes("goalSyncVueltas(");
  const avisa = vm.runInContext("(function(state,uid,session,showToast){" + bloque(fuentes.app, "const notifyGoalConflicts=function(") + ";notifyGoalConflicts();})", c);
  // El efecto de los avisos de metas: solo si cambia algo de lo que mira, con el estado de la última vez.
  let vistoPorAvisos = null;
  // Los de choque y vuelta salen solos en cuanto alguien mira; los demás los pide cada prueba con `mira`.
  m.ensena = () => {
    for (let a; enCola && !m.oculta && (a = c.goalAvisosLee(DUENO).cola.length && c.goalAvisosSiguiente(m.estado())) && (a.tipo === "70" || a.tipo === "71");) {
      dice(a.tipo === "71" ? "vuelve:" + a.goalId : c.goalAvisoTexto(a, m.estado())); c.goalAvisosVisto(DUENO, a);
    }
  };
  const apunta = (ya) => {
    const a = vistoPorAvisos; if (typeof c.goalAvisosTras !== "function" || a && ["goals", "metasQuitadas", "reservaLog", "_goalSync"].every((k) => a[k] === ya[k])) return;
    vistoPorAvisos = ya; if (ya._goalSync && ya._goalSync.owner === DUENO) { c.goalAvisosTras(a, ya, () => c.mcSaveRaw(clave, ya)); m.ensena(); }
  };
  // Lo que hace React entre dos estados: el commit de la lectura y apuntar si ese cambio hay que subirlo (efecto de subida de App).
  dep.setStateRaw = (f) => {
    const antes = dep.stateRef.current, ya = f(antes); if (ya === antes) return;
    m.sets++; dep.stateRef.current = ya;
    const k = dep.cloudMergeKey.current, marca = ya[k];
    if (!c.goalSyncMetadataOnly(antes, ya, k) || marca && marca.mezcla && antes[k] !== marca) m.subir = true;
    if (!enCola && typeof c.goalSyncVueltas === "function") for (const g of c.goalSyncVueltas(antes, ya)) dice("vuelve:" + g.id);
    apunta(ya);
    avisa(ya, DUENO, dep.sessionRef.current, dice);
    commitCloudFixture(fuentes.app, c, dep, ya);
  };
  const app = fuentes.app, a = app.indexOf("const set=useCallback((updater,edited=true)=>"), fin = app.indexOf("},[]);", a) + 6;
  assert.ok(a >= 0 && fin > a);
  const nombres = Object.keys(dep), api = vm.runInContext("(function(" + nombres.join(",") + "){" + app.slice(a, fin) + trozo(app, "  const wR=useRef(false)", "\n") + "\n" +
    bloque(app, "const reservaMensualAlDia=function(") + ";" + bloque(app, "const pushAppState=function(") + ";" + trozo(app, "  const syncCloudExpenses=function(){", "\n  /* ¿De quién son los datos?") + "\n" +
    bloque(app, "const datosRef=useRef(") + ");" + bloque(app, "const datosPregunta=function(") + ";" + bloque(app, "const syncFromCloud=function(") +
    ";return {set,push:pushAppState,lee:syncFromCloud,gastos:syncCloudExpenses};})", c)(...nombres.map((k) => dep[k]));
  const espera = async () => { for (let i = 0; i < 3; i++) await new Promise((r) => setTimeout(r, 0)); };
  m.estado = () => dep.stateRef.current;
  m.texto = (k) => vm.runInContext("t", c)(k);
  m.set = (f) => { sv.pasa(); api.set(f); };
  m.gastos = async () => { sv.pasa(); await api.gastos().catch(() => {}); await espera(); };
  m.lee = async (o) => { sv.pasa(); await Promise.resolve(api.lee(dep.sessionRef.current, Object.assign({ datosVisto: true }, o))).catch(() => {}); await espera(); };
  m.sube = async () => {
    for (let i = 0; m.subir && i < 6; i++) {
      m.subir = false; sv.pasa();
      const r = await api.push(DUENO, dep.stateRef.current).catch(() => ({ fallo: true })); await espera();
      if (r && r.fallo) { m.subir = true; return false; }
      if (r && r.conflict) await m.lee();
    }
    assert.ok(!m.subir, "no se queda subiendo sin parar"); return true;
  };
  // Subir la marca de un gasto, como `subeMeta` en Gastos: solo el acuse deja de protegerla.
  m.subeMarcas = async () => {
    sv.pasa(); const cloud = vm.runInContext("cloud", c);
    for (const e of (m.estado().expenses || []).filter((x) => x.metaPend)) {
      const n = await cloud.setExpenseMeta(e).catch(() => 0);
      if (n > 0) api.set((s) => { const l = c.ackMetaWrite(s.expenses, e, e.goalId || null); return l === s.expenses ? s : Object.assign({}, s, { expenses: l }); }, false);
    }
    await espera();
  };
  m.aporta = (id, meta) => m.set((s) => { const r = c.marcarAportacionMeta(s, id, meta); assert.ok(r, "se puede marcar"); return r.state; });
  // Las cuatro escrituras de dinero de la app, tal cual: editar (fija), Aportar en Plan (suma), el reparto de un ingreso y crear.
  m.edita = (id, campos) => m.set((s) => Object.assign({}, s, { goals: s.goals.map((g) => {
    if (g.id !== id) return g;
    const r = c.goalEditResult(g, Object.assign(c.goalEditDraft(g), campos), s); assert.ok(r.item, "se puede editar: " + r.error); return r.item;
  }) }));
  m.suma = (id, importe) => {
    const g = m.estado().goals.find((x) => x.id === id); assert.ok(g, "la meta está en la lista"); sv.pasa();
    vm.runInContext("(function(set,celebrate,showToast){" + bloque(fuentes.plan, "const addToGoal=function(") + ";return addToGoal;})", c)(api.set, () => {}, () => {})(g, importe, null);
  };
  m.reparte = (id, importe, clave) => { const date = new Date(sv.ahora).toISOString(); m.set((s) => c.applyReserva(s, { date, amount: 1000, merchant: "Ingreso inventado " + clave }, [{ ruleId: "r-x", goalId: id, name: "Reserva", amount: importe }], null)); };
  m.crea = (id, campos) => m.set((s) => c.metaCrear(s, Object.assign(c.metaNueva(Object.assign({ name: "Meta " + id, target: 600 }, campos)), { id }), "r-" + id));
  m.borraEnPlan = (id) => {
    const g = m.estado().goals.find((x) => x.id === id); let dicho = null; sv.pasa();
    vm.runInContext("(function(state,set,showToast,setEditingGoal,askConfirm){" + bloque(fuentes.plan, "const delGoal=function(") + ";return delGoal;})", c)(
      m.estado(), api.set, (x) => { dicho = x; }, () => {}, () => ({ then: (f) => f(true) }))(g);
    return dicho;
  };
  m.deshaceArdilla = (g) => { if (!c.cmQuitaMeta(m.estado(), g)) return false; m.set((s) => c.cmQuitaMeta(s, g) || s); return true; };
  // Los avisos que saldrían ahora, de uno en uno. `cae`: la app muere mientras se enseña el primero, sin darlo por visto.
  m.mira = (cae) => {
    const dichos = [];
    for (let a; (a = c.goalAvisosSiguiente(m.estado()));) { dichos.push(c.goalAvisoTexto(a, m.estado())); if (cae) break; c.goalAvisosVisto(DUENO, a); }
    return dichos.map((x) => x.replace(/\u00a0/g, " "));
  };
  m.copias = (id) => copia(c.goalAvisosLee(DUENO).copias.filter((x) => x.goalId === id));
  m.recupera = (id, k) => m.set((s) => c.goalCopiaSuma(s, id, k.n));
  // Cerrar y volver a abrir: se guarda como la app y arranca otro proceso con ese disco.
  m.reinicia = async (otras = fuentes) => {
    c.mcSaveRaw(clave, m.estado()); const n = await movil(sv, otras, disco, red.desfase);
    n.subir = true; return n;
  };
  const guardado = c.mcLoadRaw(clave);
  dep.stateRef.current = guardado || { _historyOwner: DUENO, accounts: [], debts: [], investments: [], fixed: [], assets: [], oneoffs: [], flows: [], expenses: [], goals: [], bankTx: [], budget: 1000, settings: {}, _savedAt: 1 };
  if (guardado) apunta(guardado);
  if (!guardado) { await m.lee({ freshLogin: true }); await m.sube(); }
  return m;
}
// Todos abren la app por turnos hasta que nadie tiene nada que subir. Devuelve cuántas vueltas han hecho falta.
export async function asienta(sv, moviles, max = 5) {
  for (let v = 1; v <= max; v++) {
    const antes = sv.subidas + sv.escrituras;
    for (const m of moviles) { await m.lee(); await m.subeMarcas(); await m.sube(); }
    if (sv.subidas + sv.escrituras === antes) return v;
  }
  assert.fail("los móviles no se quedan quietos en " + max + " vueltas");
}
