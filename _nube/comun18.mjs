// Dos moviles y una nube sobre los modulos de src (sin tocar public): cada movil con su version. Todo inventado.
import fs from "node:fs"; import vm from "node:vm"; import path from "node:path"; import { pathToFileURL } from "node:url";
export async function version(R, cambia) {
  const L = p => fs.readFileSync(path.join(R, p), "utf8").replaceAll("\r\n", "\n");
  const { loadPureLogic } = await import(pathToFileURL(path.join(R, "scripts/load-pure-logic.mjs")).href);
  const mod = {}; for (const f of JSON.parse(L("src/build-order.json"))) mod[f] = L("src/modules/" + f);
  if (cambia) cambia(mod);
  const html = L("src/shell.html").replace("<!--MC_APP_SCRIPT-->", () => Object.values(mod).join("\n")), c = loadPureLogic(html);
  const trozo = (f, a, b) => { const s = mod[f], i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < i) throw Error(f + ": " + a); return s.slice(i, j); };
  const conSaques = mod["11-app-main.js"].includes("saquesAlDia(baseObj,prev)");
  const monta = vm.runInContext(`(function(caja,nada){
    const cloudMergeKey={current:"_nada"}, setStateRaw=function(f){ caja.s=f(caja.s); }, useCallback=function(f){ return f; };
    ${trozo("11-app-main.js", "const set=useCallback((updater,edited=true)", "  // En el propio commit (layout")}
    const undoTimerRef={current:null}, undoDeleteRef={current:null}, setUndoDelete=nada, setTimeout=nada, clearTimeout=nada, cloud={enabled:function(){ return false; }};
    const setEditExp=nada, showToast=nada, separarGemelo=nada;
    return { set:set, gastos:function(editExp){ const state=caja.s, keyOfE=keyOfExpense;
      ${trozo("04-tab-gastos.js", "  const delExpense=function(e){", "  /* Posible repetido OB")}
      ${trozo("04-tab-gastos.js", "  const saveEdit=function(orig, extra){", "  const todayKey=")}
      return { borra:delExpense, deshace:undoLastDelete, guarda:saveEdit }; } }; })`, c);
  return { c, monta, conSaques };
}
export const limpio = x => JSON.parse(JSON.stringify(x));
export function movil(V, s) {
  const caja = { s }, m = V.monta(caja, () => {}), c = V.c;
  return { V, caja, set: m.set,
    ve: () => { const i = c.insumosSaldoGasto(caja.s); return Object.fromEntries(caja.s.accounts.map(a => [a.id, Math.round(c.saldoCuentaMostrada(a, i) * 100)])); },
    fila: id => caja.s.expenses.find(e => e.id === id),
    saca: (ent, n) => { const ya = new Set(caja.s.expenses.map(e => e.id)); m.set(x => c.applySaqueCajero(x, ent, n)); return caja.s.expenses.find(e => !ya.has(e.id)).id; },
    borra: id => { const g = m.gastos(); g.borra(caja.s.expenses.find(e => e.id === id)); return g; },
    edita: (id, o) => { const e = caja.s.expenses.find(q => q.id === id); m.gastos(Object.assign({ merchant: e.merchant, amount: String(e.amount), date: e.date.slice(0, 10) }, o)).guarda(e); } };
}
export function nubeDe(s0) { return { estado: limpio(s0), filas: new Map(), n: 0 }; }
export function enlaza(V, s0, nube) { const m = movil(V, limpio(s0)); m.caja.s = Object.assign({}, m.caja.s, { _stateSync: V.c.estadoSyncPull(null, limpio(nube.estado), "u", "r0")._stateSync }); return m; }
export function sube(nube, m) { const c = m.V.c; nube.estado = limpio(c.slimForCloud(m.caja.s)); m.caja.s = c.estadoSyncAck(m.caja.s, "u", limpio(m.caja.s), (m.caja.s._stateSync || {}).revision, "r" + ++nube.n); }
export function hace(nube, m, fn) {
  const antes = new Map(m.caja.s.expenses.map(e => [e.id, JSON.stringify(e)])), r = fn(m), ahora = new Map(m.caja.s.expenses.map(e => [e.id, e]));
  antes.forEach((_, id) => { if (!ahora.has(id)) nube.filas.delete(id); });
  ahora.forEach((e, id) => { if (antes.get(id) !== JSON.stringify(e)) nube.filas.set(id, limpio(e)); });
  return r;
}
export function bajaEstado(nube, m) { const c = m.V.c; m.set(prev => {
  const n = limpio(nube.estado), nuevo = (prev._savedAt || 0) > (n._savedAt || 0);
  const lista = c.mergeExpenses(prev.expenses, n.expenses || [], c.expenseDeletedSet({ deleted: (n.deleted || []).concat(prev.deleted || []) })).list;
  const r = c.estadoSyncPull(prev, n, "u", "r" + nube.n, true, nuevo), out = nuevo ? Object.assign({}, prev) : Object.assign({}, prev, n);
  if (r.fusion) r.fusion.claves.forEach(k => { if (k in r.fusion.estado) out[k] = r.fusion.estado[k]; else delete out[k]; });
  const b = Object.assign(out, { expenses: lista, _stateSync: r._stateSync }, c.lapidasUnion(prev, n));
  return c.reconcileTR(m.V.conSaques ? c.saquesAlDia(b, prev) : b); }, false); }
export function bajaFilas(nube, m) { const c = m.V.c; m.set(prev => {
  const del = c.expenseDeletedSet(prev), todas = limpio([...nube.filas.values()]), entra = todas.filter(e => !c.expenseIsTombstoned(e, del));
  const k = c.keepCategoryChoices(prev.expenses, entra, Date.now()), r = c.mergeExpensesFromCloud(k.prev, k.incoming, Date.now(), del, undefined, todas);
  return r.changed ? Object.assign({}, prev, { expenses: r.list }) : prev; }, false); }
export const baja = (nube, m) => { bajaEstado(nube, m); bajaFilas(nube, m); };
// A: solo no bajar el value cuando el apunte ya resta. Sin recordar en la cuenta que saque la movio, y sin nada en la app.
export const soloA = mod => {
  let k = mod["00-core.js"]; const u = (a, b) => { if (k.split(a).length !== 2) throw Error("A: " + a); k = k.replace(a, () => b); };
  u("function saqueApunta(a, e, v){\n", "function saqueApunta(a, e, v){\n  return a;\n"); u("function saquesAlDia(state, prev){\n", "function saquesAlDia(state, prev){\n  return state;\n");
  mod["00-core.js"] = k;
};
