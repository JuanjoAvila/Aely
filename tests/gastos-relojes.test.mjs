/* DOS MÓVILES CORRIGEN EL MISMO GASTO CON EL RELOJ MAL O SIN RED (25/12/2026). La nube es una tabla en
 * memoria con reloj propio; cada móvil es un contexto aparte con el suyo desfasado y pasa por el código de
 * la app: `subeEdicionesDeGasto`, `versionesDeGasto`, `lapidasUnion` y la fusión de la lectura.
 * Sin arreglo, con el reloj de un móvil mal ganaba la corrección que no era la última. */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createLogicSandbox, extractPureLogicSource } from "../scripts/load-pure-logic.mjs";

const root = new URL("../", import.meta.url), read = (p) => fs.readFileSync(new URL(p, root), "utf8");
const js = JSON.parse(read("src/build-order.json")).map((f) => read("src/modules/" + f)).join("\n");
const guion = new vm.Script(extractPureLogicSource(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->", () => js)));
const ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", URL_NUBE = "https://nube.supabase.co", MIN = 60000, T0 = Date.parse("2026-12-20T09:00:00.000Z");
const copy = (x) => JSON.parse(JSON.stringify(x));
let total = 0, fallos = 0;
async function test(name, fn) { try { await fn(); total++; console.log("✓ " + name); } catch (e) { fallos++; console.log("✗ " + name + "\n  " + String(e && e.message || e).split("\n").slice(0, 4).join(" ")); } }

const base = { id: ID, date: "2026-12-20T09:00:00.000Z", amount: 10, merchant: "Panaderia", category: "super", source: "manual" };
const enTabla = (e, mas) => Object.assign({ id: e.id, user_id: "owner", fecha: e.date, importe: e.amount, comercio: e.merchant, cat: e.category, source: "manual", no_card: false,
  nota: null, nota_edit: false, importe_orig: null, divisa: null, ob_name: null, ingest_event_id: null, created_at: new Date(T0).toISOString() }, mas);

/* Las horas, como en Postgres: guarda y compara hasta el microsegundo, y al leerlas les quita los ceros del final. */
const micros = (x) => Date.parse(x) * 1000 + Number(((/\.(\d+)/.exec(String(x)) || [])[1] || "").padEnd(6, "0").slice(3, 6));
const enPg = (r) => { for (const k of ["fecha", "created_at"]) if (r[k]) r[k] = new Date(r[k]).toISOString().slice(0, 19) + ("." + String(micros(r[k]) % 1e6).padStart(6, "0")).replace(/\.?0+$/, "") + "+00:00"; return r; };

// `sufijo`: los microsegundos con los que nace una fila cuando la hora la pone la nube, que pueden ser cualesquiera.
function mundo(filaMas, sufijo) {
  const nube = { t: T0 + 60 * MIN, rows: [enPg(enTabla(base, filaMas))], estado: { deleted: [], deletedAt: {}, _savedAt: T0 } };
  const iso = () => new Date(nube.t).toISOString(), nace = () => iso().replace("Z", (sufijo || "") + "Z");
  // `anterior`: un móvil con la versión que borra y da de alta. La corrección no lleva su hora y la fila nace a la de subirla.
  function movil(desfase, gastoMas, anterior) {
    // `dormido`: lo que el teléfono pasó en reposo. Ahí `performance.now()` se para, y la hora no.
    const m = { desfase, red: true, dormido: 0, abre: nube.t, ctx: null, cola: { pend: [], fin: Promise.resolve() } };
    const caido = { data: null, error: { message: "TypeError: Failed to fetch" } };
    const sb = { auth: { getSession: async () => ({ data: { session: m.fuera ? null : { user: { id: "owner" }, expires_at: 9e12 } }, error: null }), onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; } },
      from(tabla) {
        const f = []; let op = "select", body = null;
        const casa = (r) => f.every(([k, v]) => v === null ? r[k] == null : k === "fecha" ? micros(r[k]) === micros(v) : k === "importe" ? Number(r[k]) === Number(v) : String(r[k]) === String(v));
        const ocupa = (x, yo) => nube.rows.some((r) => r !== yo && micros(r.fecha) === micros(x.fecha) && Number(r.importe) === Number(x.importe) && r.comercio === x.comercio);
        const q = { select: () => q, in: () => q, maybeSingle: () => q, update(b) { op = "update"; body = b; return q; }, delete() { op = "delete"; return q; }, upsert(b) { op = "upsert"; body = b; return q; }, insert(b) { op = "upsert"; body = b; return q; },
          eq(k, v) { f.push([k, v]); return q; }, is(k, v) { f.push([k, v]); return q; },
          then(ok, no) { return m.pide().then(() => {
            if (!m.red) return copy(caido);
            if (tabla === "app_state") return { data: { data: copy(nube.estado), updated_at: iso() }, error: null };
            if (tabla !== "expenses") return { data: [], error: null };
            const hit = nube.rows.filter(casa);
            if (op === "delete") nube.rows = nube.rows.filter((r) => !hit.includes(r));
            if (op === "update") { if (hit.some((r) => ocupa(Object.assign({}, r, body), r))) return { data: null, error: { code: "23505", message: "duplicate key" } }; hit.forEach((r) => enPg(Object.assign(r, copy(body), body.created_at === "now" ? { created_at: nace() } : {}))); }
            if (op === "upsert") { const out = []; for (const n of [].concat(body)) { if (ocupa(n)) continue; if (nube.rows.some((r) => r.id === n.id)) return { data: null, error: { code: "23505", message: "duplicate key" } }; const r = enPg(Object.assign({ created_at: nace() }, copy(n))); nube.rows.push(r); out.push(r); } return { data: copy(out), error: null }; }
            return { data: copy(hit), error: null };
          }).then(ok, no); } };
        return q;
      } };
    const ctx = createLogicSandbox(); ctx.window.supabase = { createClient: () => sb };
    ctx.hora = () => nube.t + m.desfase;
    ctx.performance = { get timeOrigin() { return m.abre; }, now: () => nube.t - m.abre - m.dormido };
    // Como en la app: a la nube se va siempre por `mcDatosFetch`, y su respuesta trae la hora.
    // La anterior no mide el reloj: decide con el de su móvil a secas.
    m.pide = async () => { if (m.g && !anterior) { await m.g.mcDatosFetch(URL_NUBE + "/rest/v1/expenses?select=*", {}).catch(() => {}); await new Promise((r) => setImmediate(r)); } };
    m.duerme = (min) => { nube.t += min * MIN; m.dormido += min * MIN; };
    ctx.fetch = async () => { if (!m.red) throw new TypeError("Failed to fetch"); const ida = m.ida || 200; nube.t += ida; return m.respuesta = { ok: !m.falla, headers: { get: (k) => String(k).toLowerCase() === "date" && !m.sinHora ? new Date(nube.t - ida / 2).toUTCString() : null } }; };
    ctx.window.fetch = ctx.fetch;
    delete ctx.Date; const c = vm.createContext(ctx);
    vm.runInContext("{const D=Date;globalThis.Date=class extends D{constructor(...a){if(a.length)super(...a);else super(hora());}static now(){return hora();}};}", c);
    guion.runInContext(c); m.ctx = c;
    const g = m.g = vm.runInContext("cloud.enabled=()=>true;CONFIG.SUPABASE_URL='" + URL_NUBE + "';({cloud,mcDatosFetch,store,mcSaveRaw,mcStateKey,lapidasAlEditar,lapidaPon,expenseDeletionKey,expenseDeletedSet,expenseIsTombstoned,subeEdicionesDeGasto,versionesDeGasto,aplicaVersiones,subeVersion,subirGasto,lapidasUnion,expensesFromRows,expenseIdentityScopes,keepCategoryChoices,mergeExpensesFromCloud,expenseRenameDraft,expenseRenameAck,gastoCorregido:typeof gastoCorregido==='function'?gastoCorregido:null,relojDesvio:typeof relojDesvio==='function'?relojDesvio:null,horaNube:typeof horaNube==='function'?horaNube:null,firmaCorreccion:typeof firmaCorreccion==='function'?firmaCorreccion:null,horaDeFila:typeof horaDeFila==='function'?horaDeFila:null,correccionFirmada:typeof correccionFirmada==='function'?correccionFirmada:null,reabre:()=>{if(typeof _relojDesvio!=='undefined')_relojDesvio=null;if(typeof _relojSellos!=='undefined')_relojSellos=null;if(typeof _marcaNube!=='undefined')_marcaNube=new Map();if(typeof _expRowMemo!=='undefined')_expRowMemo=new Map();},notaConfirmada:typeof notaConfirmada==='function'?notaConfirmada:null})", c);
    if (anterior) { g.gastoCorregido = null; g.cloud.updateExpense = null; }
    m.cierra = () => { m.cola.pend = []; m.abre = nube.t; m.dormido = 0; g.reabre(); };
    m.s = { expenses: [Object.assign({}, base, gastoMas)], deleted: [], deletedAt: {}, _historyOwner: "owner", _savedAt: T0 };
    const set = (x) => { m.s = Object.assign({}, m.s, x, { _savedAt: ctx.hora() }); g.mcSaveRaw(g.mcStateKey(), m.s); };
    m.gasto = (id) => m.s.expenses.find((e) => e.id === (id || ID));
    m.pon = (campos) => set({ expenses: m.s.expenses.map((e) => e.id === ID ? Object.assign({}, e, campos) : e) });
    const subida = (e) => { const v = g.notaConfirmada ? g.notaConfirmada(m.s, e) : m.s; if (v !== m.s) set(v); };
    // Lo que hace `saveEdit` en Gastos: la clave vieja se retira y la corrección entra en la cola.
    m.corrige = (campos, id) => {
      const orig = m.gasto(id); let upd = Object.assign({}, orig, typeof campos === "number" ? { amount: campos } : campos);
      if (g.gastoCorregido) upd = g.gastoCorregido(m.s, orig, upd);
      set(Object.assign({ expenses: m.s.expenses.map((e) => e.id === orig.id ? upd : e) }, g.lapidasAlEditar(m.s, g.expenseDeletionKey(orig), g.expenseDeletionKey(upd), upd.corregidoAt)));
      m.cola.pend.push({ orig, upd, owner: "owner", vivo: () => m.gasto(id), subida });
      return m.sube();
    };
    // Como en la ficha: el nombre va aparte (`renameExpense`) y no toca `created_at`.
    m.renombra = async (merchant) => {
      const e = m.gasto(), at = ctx.hora(), ack = await g.cloud.renameExpense(e, merchant, false);
      set(g.expenseRenameAck(g.expenseRenameDraft(m.s, e, merchant, at), e, { merchant, at }, ack));
    };
    m.nota = (texto) => m.pon({ note: texto, noteEdited: true, noteEditAt: ctx.hora(), notePending: true });
    m.sube = () => g.subeEdicionesDeGasto(m.cola);
    m.borra = () => { const e = m.vistos()[0]; set(Object.assign({ expenses: m.s.expenses.filter((x) => x.id !== e.id) }, g.lapidaPon(m.s, g.expenseDeletionKey(e), ctx.hora()))); nube.rows = nube.rows.filter((x) => x.id !== e.id); };
    // El estado (con las lápidas) y la tabla se leen por separado, y pueden llegar en los dos órdenes.
    m.estado = async () => { if (!m.red) return; await m.pide(); set(g.lapidasUnion(m.s, nube.estado)); nube.estado = copy({ deleted: m.s.deleted, deletedAt: m.s.deletedAt || {}, _savedAt: m.s._savedAt }); };
    m.lee = async () => {
      if (!m.red) return;
      await m.pide();
      const rows = copy(nube.rows), desde = ctx.hora(), del = g.expenseDeletedSet(m.s), leidas = g.expensesFromRows(rows, "owner");
      let incoming = leidas.filter((e) => !g.expenseIsTombstoned(e, del));
      const clave = new Map(incoming.map((e) => [g.expenseDeletionKey(e), e.id]));
      const faltan = m.s.expenses.filter((e) => clave.get(g.expenseDeletionKey(e)) !== e.id && !g.expenseIsTombstoned(e, del));
      const ver = g.versionesDeGasto(m.s, faltan, rows), van = ver.cambia.concat(ver.gana);
      set(g.aplicaVersiones(m.s, ver));
      const vencidas = new Set(ver.gana.map((p) => p.fila.id)); incoming = incoming.filter((e) => !vencidas.has(e.id));
      const sc = g.expenseIdentityScopes(m.s.expenses, incoming), kept = g.keepCategoryChoices(m.s.expenses, incoming, desde, sc);
      set({ expenses: g.mergeExpensesFromCloud(kept.prev, kept.incoming, desde, g.expenseDeletedSet(m.s), sc, leidas).list });
      for (const p of van) await g.subeVersion(p, "owner", subida);
      const aparte = new Set(ver.pierde.concat(van.map((p) => p.buena))), enNube = new Set(clave.keys());
      for (const e of faltan) if (!aparte.has(e) && !enNube.has(g.expenseDeletionKey(e))) await g.subirGasto(e, "backfill");
      for (const r of kept.recat) await g.cloud.setExpenseCat(r.expense, r.cat);
    };
    m.vuelve = async (orden) => { m.red = true; for (const x of (orden || "estado,sube,lee").split(",")) await m[x](); };
    m.vistos = () => m.s.expenses.filter((e) => !g.expenseIsTombstoned(e, g.expenseDeletedSet(m.s)));
    m.importe = () => m.vistos().map((e) => e.amount).join("+");
    return m;
  }
  return { nube, movil };
}
// Se leen hasta que nadie cambia nada: lo que se comprueba es donde ACABAN la nube y los dos móviles.
async function asienta(w, ...moviles) { for (let i = 0; i < 4; i++) for (const m of moviles) { w.nube.t += MIN; await m.estado(); await m.lee(); await m.estado(); } }
const acaba = (w, A, B) => [w.nube.rows.map((r) => Number(r.importe)).join("+"), A.importe(), B.importe()];
const ORDENES = ["estado,sube,lee", "sube,estado,lee", "lee,estado,sube", "sube,lee,estado"];

for (const min of [-60, -5, -1, 1, 5, 60]) for (const ultimo of ["B", "A"])
  await test(`reloj de B ${min > 0 ? "+" : ""}${min} min, B sin red y corrige ${ultimo === "B" ? "la última" : "la primera"}: manda la última`, async () => {
    for (const orden of ORDENES) {
      const w = mundo(), A = w.movil(0), B = w.movil(min * MIN);
      await asienta(w, A, B); B.red = false;
      if (ultimo === "B") { await A.corrige(12); await A.estado(); w.nube.t += MIN / 2; await B.corrige(15); }
      else { await B.corrige(15); w.nube.t += MIN / 2; await A.corrige(12); await A.estado(); }
      w.nube.t += 90 * MIN; await B.vuelve(orden); await asienta(w, A, B);
      const n = ultimo === "B" ? "15" : "12"; assert.deepEqual(acaba(w, A, B), [n, n, n], orden);
    }
  });

for (const vuelve of ["A", "B"]) for (const cierra of [false, true])
  await test(`los dos sin red, B corrige el último y vuelve antes ${vuelve}${cierra ? " (con la app cerrada entre medias)" : ""}: manda B`, async () => {
    for (const orden of ORDENES) {
      const w = mundo(), A = w.movil(0), B = w.movil(0); await asienta(w, A, B); A.red = B.red = false;
      await A.corrige(12); w.nube.t += 10 * MIN; await B.corrige(15); w.nube.t += 30 * MIN;
      if (cierra) A.cola.pend = [], B.cola.pend = [];
      const [x, y] = vuelve === "A" ? [A, B] : [B, A];
      await x.vuelve(orden); w.nube.t += 30 * MIN; await y.vuelve(orden); await asienta(w, A, B);
      assert.deepEqual(acaba(w, A, B), ["15", "15", "15"], orden);
    }
  });

await test("los dos sin red y corrigen con 3 segundos de diferencia: manda el último, vuelva antes quien vuelva", async () => {
  for (const orden of ORDENES) for (const vuelve of ["A", "B"]) for (const cierra of [false, true]) {
    const w = mundo(), A = w.movil(0), B = w.movil(0); await asienta(w, A, B); A.red = B.red = false;
    await A.corrige(12); w.nube.t += 3000; await B.corrige(15); if (cierra) { A.cierra(); B.cierra(); }
    for (const m of vuelve === "A" ? [A, B] : [B, A]) { w.nube.t += 5 * MIN; await m.vuelve(orden); }
    await asienta(w, A, B); assert.deepEqual(acaba(w, A, B), ["15", "15", "15"], [orden, vuelve, cierra].join(" "));
  }
});

await test("los dos sin red y solo llega el estado del último: el primero no sube la suya con la hora del otro", async () => {
  const w = mundo(), A = w.movil(0), B = w.movil(0); await asienta(w, A, B); A.red = B.red = false;
  await A.corrige(12); w.nube.t += 10 * MIN; await B.corrige(15); B.red = true; await B.estado(); B.red = false;
  A.cola.pend = []; w.nube.t += MIN; await A.vuelve("estado,lee,estado"); w.nube.t += MIN; await B.vuelve(); await asienta(w, A, B);
  assert.deepEqual(acaba(w, A, B), ["15", "15", "15"]);
});

for (const [nombre, ultimo] of [["antes que la vuelta a 10", "10"], ["después de la vuelta a 10", "15"]])
  await test(`A corrige 10 a 12 y vuelve a 10; B, sin red, pone 15 ${nombre}: manda la última`, async () => {
    for (const orden of ORDENES) for (const sinRedA of [false, true]) {
      const w = mundo(), A = w.movil(0), B = w.movil(0); await asienta(w, A, B); B.red = false; A.red = !sinRedA;
      await A.corrige(12); await A.estado(); w.nube.t += 5 * MIN;
      if (ultimo === "10") { await B.corrige(15); w.nube.t += 5 * MIN; await A.corrige(10); } else { await A.corrige(10); w.nube.t += 5 * MIN; await B.corrige(15); }
      await A.estado(); w.nube.t += 30 * MIN; await A.vuelve(orden); w.nube.t += MIN; await B.vuelve(orden); await asienta(w, A, B);
      assert.deepEqual(acaba(w, A, B), [ultimo, ultimo, ultimo], orden + " A sin red: " + sinRedA);
    }
  });

/* Lo que se le pone a un gasto sin red ANTES de corregirlo. El alta entera de antes lo llevaba de paso; el
 * UPDATE lleva solo lo que consta sin subir, y lo que cambió otro móvil se queda como está. */
const T19 = { date: "2026-12-19T00:00:00.000Z" }, DE_BANCO = { source: "ob", ent: "caixa", extId: "ref1", obAcc: "cta" }, FUENTE = (marca, dup) => `ob:caixa${marca || ""}${dup || ""}#refref1#acccta`;
async function sinRed(filaMas, gastoMas, pone, correccion, cierra) {
  const w = mundo(filaMas), A = w.movil(0, gastoMas), B = w.movil(0, gastoMas); await asienta(w, A, B); A.red = false;
  await pone(A, w.nube.rows[0]); w.nube.t += MIN; await A.corrige(correccion); if (cierra) A.cola.pend = [];
  w.nube.t += MIN; await A.vuelve(); await asienta(w, A, B); return { fila: w.nube.rows[0], filas: w.nube.rows.length, a: A.vistos()[0], b: B.vistos()[0], A };
}
for (const cierra of [false, true]) {
  const como = cierra ? " (cerrando la app)" : "";
  for (const [que, texto, antes] of [["puesta", "mia", null], ["cambiada", "mia", "vieja"], ["borrada", undefined, "vieja"]])
    await test(`nota ${que} sin red y luego otro importe: llegan las dos cosas y deja de constar pendiente${como}`, async () => {
      const r = await sinRed({ nota: antes, nota_edit: !!antes }, antes ? { note: antes, noteEdited: true } : {}, (A) => A.nota(texto), 12, cierra);
      assert.deepEqual([Number(r.fila.importe), r.fila.nota, r.fila.nota_edit, r.filas], [12, texto || null, true, 1]);
      assert.deepEqual([r.a.note || null, !!r.a.notePending, r.b.note || null], [texto || null, false, texto || null]);
    });
  await test("la nota que otro móvil cambió, sin ninguna pendiente aquí, no se pisa" + como, async () => {
    const r = await sinRed({ nota: "vieja", nota_edit: true }, { note: "vieja", noteEdited: true }, (A, fila) => { fila.nota = "la suya"; }, 12, cierra);
    assert.deepEqual([Number(r.fila.importe), r.fila.nota, r.a.amount], [12, "la suya", 12]);
  });
  for (const [que, marca, pone, espera] of [
    ["la marca de recibo", ["", ""], (A) => { A.pon({ reciboId: "r1" }); return A.g.cloud.setExpenseRecibo(A.gasto()); }, FUENTE("~recibo.r1")],
    ["quitar la marca de recibo", ["~recibo.r1", ""], (A) => { A.pon({ reciboId: undefined }); return A.g.cloud.setExpenseRecibo(A.gasto()); }, FUENTE()],
    ["«son distintos»", ["", "#dup"], (A) => { A.pon({ possibleDup: undefined }); return A.g.cloud.setExpenseDup(A.gasto(), false); }, FUENTE()]])
    await test(`${que} sin red y luego otro día: llega con la corrección${como}`, async () => {
      const mas = Object.assign({}, DE_BANCO, marca[0] ? { reciboId: "r1" } : {}, marca[1] ? { possibleDup: true } : {});
      const r = await sinRed({ source: FUENTE(...marca) }, mas, async (A) => { await assert.rejects(pone(A)); }, T19, cierra);
      assert.deepEqual([String(r.fila.fecha).slice(0, 10), r.fila.source, copy(r.A.g.store.get("mc_marcas"))], ["2026-12-19", espera, {}]);
    });
  for (const [que, suya] of [["la marca de recibo", FUENTE("~recibo.r2")], ["la de repetido", FUENTE("", "#dup")]])
    await test(`${que} que puso otro móvil no se pisa al corregir el día${como}`, async () => {
      const r = await sinRed({ source: FUENTE() }, DE_BANCO, (A, fila) => { fila.source = suya; }, T19, cierra);
      assert.deepEqual([String(r.fila.fecha).slice(0, 10), r.fila.source], ["2026-12-19", suya]);
    });
}
await test("una marca que quedó sin subir y ya no es la de aquí no se lleva a la nube", async () => {
  const r = await sinRed({ source: FUENTE("~recibo.r2") }, Object.assign({ reciboId: "r2" }, DE_BANCO), async (A) => {
    await assert.rejects(A.g.cloud.setExpenseRecibo(Object.assign({}, A.gasto(), { reciboId: "r1" }))); }, T19, false);
  assert.equal(r.fila.source, FUENTE("~recibo.r2"));
});

await test("borrar la cuenta se lleva sus marcas sin subir, y las de otra cuenta de este móvil se quedan", async () => {
  const A = mundo().movil(0, DE_BANCO), quien = (u) => vm.runInContext("mcMiUid=" + JSON.stringify(u), A.ctx);
  A.red = false; quien("uno"); await assert.rejects(A.g.cloud.setExpenseRecibo(Object.assign(A.gasto(), { reciboId: "r1" })));
  quien("dos"); await assert.rejects(A.g.cloud.setExpenseRecibo(Object.assign({}, A.gasto(), { id: "otro", reciboId: "r2" })));
  assert.deepEqual(Object.keys(A.g.store.get("mc_marcas")), [ID, "otro"]);
  vm.runInContext("mcOlvidaCuenta('uno')", A.ctx);
  assert.deepEqual(Object.keys(A.g.store.get("mc_marcas")), ["otro"]);
});

/* EL RELOJ DEL MÓVIL SE CAMBIA A MANO ESTANDO SIN RED. Con el desvío guardado, quien lo llevaba mal y lo ponía en
 * hora perdía su corrección. `iba` y `queda` son lo que se separa antes y después del cambio, en minutos. */
async function cambiaReloj(iba, queda, ultimo, cuando, cierra, mas) {
  const { reposo, fin, sinHora } = mas || {};
  for (const orden of [ORDENES[0], ORDENES[2]]) {
    const w = mundo(), A = w.movil(0), B = w.movil(iba * MIN); B.sinHora = sinHora; await asienta(w, A, B); B.red = false; if (reposo) B.duerme(180);
    const cambia = () => { w.nube.t += MIN; B.desfase = queda * MIN; if (cierra) B.cierra(); };
    if (cuando === "antes") cambia();
    if (ultimo === "A") await B.corrige(15); else { await A.corrige(12); await A.estado(); }
    w.nube.t += MIN / 2;
    if (ultimo === "A") { await A.corrige(12); await A.estado(); } else await B.corrige(15);
    if (cuando === "después") cambia();
    if (reposo) B.duerme(60); if (fin) B.cierra();
    w.nube.t += 20 * MIN; await B.vuelve(orden); await asienta(w, A, B);
    const n = ultimo === "A" ? "12" : "15"; assert.deepEqual(acaba(w, A, B), [n, n, n], `${orden}, gana ${ultimo}`);
  }
}
for (const min of [-60, 60]) {
  const m = (min > 0 ? "+" : "") + min;
  for (const cierra of [false, true]) await test(`iba ${m} min, sin red se pone en hora${cierra ? " con la app cerrada" : ""} y corrige: manda la última`, async () => {
    for (const u of ["A", "B"]) await cambiaReloj(min, 0, u, "antes", cierra); });
  for (const cierra of [false, true]) await test(`en hora, corrige sin red y después el reloj se va a ${m} min${cierra ? " con la app cerrada" : ""}: manda la última`, async () => {
    for (const u of ["A", "B"]) await cambiaReloj(0, min, u, "después", cierra); });
  await test(`con la app abierta y sin red el reloj se va a ${m} min y corrige, o corrige y se pone en hora: manda la última`, async () => {
    for (const u of ["A", "B"]) { await cambiaReloj(0, min, u, "antes"); await cambiaReloj(min, 0, u, "después"); } });
}

/* Sin saber cuándo se movió el reloj se decide como antes de medirlo: la corrección que sigue en la cola gana por
 * subir la última; con la app cerrada, la hora del móvil a secas. Aquí, lo que así ya salía bien. */
await test("el teléfono en reposo y el reloj cambiado sin red: la última corrección no se pierde", async () => {
  for (const [iba, queda] of [[0, -60], [0, 60], [-60, 0], [60, 0]]) await cambiaReloj(iba, queda, "B", "antes", false, { reposo: true }); });
await test("puesto en hora con la app cerrada, y cerrada otra vez antes de volver la red: manda la última", async () => {
  for (const min of [-60, 60]) for (const u of ["A", "B"]) await cambiaReloj(min, 0, u, "antes", true, { fin: true }); });
await test("si la nube no dice su hora, la última corrección no se pierde con el reloj 5 min mal", async () => {
  for (const min of [-5, 5]) await cambiaReloj(min, min, "B", "", false, { sinHora: true }); });
await test("lo que se da por bueno en la duda nunca queda en el futuro", async () => {
  const w = mundo(), A = w.movil(0), B = w.movil(0); await asienta(w, A, B); B.red = false; B.duerme(180); B.desfase = 60 * MIN;
  await B.corrige(15); B.duerme(10); await B.vuelve(); assert.ok(Date.parse(w.nube.rows[0].created_at) <= w.nube.t + 1000);
  w.nube.t += MIN; await A.estado(); await A.lee(); await A.corrige(12); await asienta(w, A, B); assert.deepEqual(acaba(w, A, B), ["12", "12", "12"]);
});

/* LA MARCA DE RECIBO SIN SUBIR Y LA QUE PUSO DESPUÉS OTRO MÓVIL: corregir el importe no se la cambia. */
const ponRecibo = (m, r) => { m.pon({ reciboId: r || undefined }); return m.g.cloud.setExpenseRecibo(m.gasto()); };
for (const cambio of [12, T19]) for (const cierra of [false, true]) {
  const como = (cambio === 12 ? "el importe" : "el día") + (cierra ? " (cerrando la app)" : "");
  const recibos = async (antes, mia, suya, espera, previa) => {
    const g = Object.assign({}, DE_BANCO, antes ? { reciboId: antes } : {}), w = mundo({ source: FUENTE(antes && "~recibo." + antes) }), A = w.movil(0, g), B = w.movil(0, g); await asienta(w, A, B);
    if (previa) await ponRecibo(A, previa);
    A.red = false; await assert.rejects(ponRecibo(A, mia)); w.nube.t += MIN; if (suya !== undefined) await ponRecibo(B, suya);
    if (cierra) A.cierra(); A.red = true; w.nube.t += MIN; await A.corrige(cambio); await A.vuelve(); await asienta(w, A, B);
    assert.equal(w.nube.rows[0].source, FUENTE(espera && "~recibo." + espera));
    // Un móvil que ya la enseñaba la sigue enseñando aunque la nube no la traiga (así era antes): sin marca solo se mira la nube.
    if (espera) assert.deepEqual([A.vistos()[0].reciboId, B.vistos()[0].reciboId], [espera, espera]);
  };
  await test("A enlaza un recibo sin red, B pone otro y A corrige " + como + ": queda el de B", () => recibos(null, "r1", "r2", "r2"));
  await test("A desenlaza sin red, B pone otro y A corrige " + como + ": queda el de B", () => recibos("r0", null, "r2", "r2"));
  await test("A cambia el recibo sin red, B lo desenlaza y A corrige " + como + ": queda sin él", () => recibos("r0", "r1", null, null));
  await test("sin nadie más, lo de A llega al corregir " + como, async () => { await recibos("r2", "r1", undefined, "r1"); await recibos("r2", null, undefined, null); await recibos(null, "r1", undefined, "r1", "r2"); });
}

/* OTRO MÓVIL LE CAMBIÓ EL NOMBRE Y ESTE, SIN HABERLO LEÍDO, LE CORRIGE EL DÍA O EL IMPORTE. La corrección se
 * descartaba porque la fila ya no se llamaba igual: con cuenta, el gasto desaparecía de los demás móviles. */
const CARGOS = { "del banco con cuenta": [{ source: FUENTE(), ob_name: "Panaderia" }, Object.assign({ obName: "Panaderia" }, DE_BANCO)],
  "del banco sin cuenta": [{ source: "ob:caixa", ob_name: "Panaderia" }, { source: "ob", ent: "caixa", obName: "Panaderia" }],
  "de una notificación": [{ source: "macrodroid" }, { source: "macrodroid", ent: "trade_republic" }], "de Revolut": [{ source: "revolut" }, { source: "revolut" }], "a mano": [{}, {}] };
const D18 = { date: "2026-12-18T00:00:00.000Z" }, corto = (imp, dia, nombre) => `${Number(imp)}@${String(dia).slice(8, 10)} ${nombre}`;
const quedan = (w, ...moviles) => [w.nube.rows.map((r) => corto(r.importe, r.fecha, r.comercio)).join("+"), ...moviles.map((m) => m.vistos().map((e) => corto(e.amount, e.date, e.merchant)).join("+"))];
const todos = (x, n) => Array(n).fill(x);
for (const [que, [fila, gasto]] of Object.entries(CARGOS)) for (const [cambio, espera] of [[T19, "10@19 Lola"], [12, "12@20 Lola"]])
  await test(`B renombra un gasto ${que} y A, sin haberlo leído, le corrige ${cambio === 12 ? "el importe" : "el día"}: quedan las dos cosas en todos`, async () => {
    for (const orden of ORDENES) for (const conRed of [true, false]) {
      const w = mundo(fila), A = w.movil(0, gasto), B = w.movil(0, gasto); await asienta(w, A, B);
      w.nube.t += 5 * MIN; await B.renombra("Lola"); await B.estado(); A.red = conRed; w.nube.t += 5 * MIN;
      await A.corrige(cambio); w.nube.t += 30 * MIN; await A.vuelve(orden); await asienta(w, A, B);
      const C = w.movil(0, gasto); await C.estado(); await C.lee();
      // Límite, igual que en la versión anterior: a mano, quien lee la tabla antes de subir sube su gasto entero, con su nombre.
      const nombre = que === "a mano" && !conRed && orden.startsWith("lee") ? espera.replace("Lola", "Panaderia") : espera;
      assert.equal(quedan(w, A, B, C).join(" | "), todos(nombre, 4).join(" | "), orden + " A con red: " + conRed + " → " + quedan(w, A, B, C).join(" | "));
    }
  });

/* UNO DE LOS DOS SIGUE EN LA VERSIÓN ANTERIOR, que pone en la fila la hora de SUBIRLA. Los dos corrigen sin red: esa hora
 * parece posterior a una corrección hecha después, y la última se perdía. Si vuelve el último
 * el primero en corregir y uno de los dos es el anterior, su subida tapa la de B: pasa también entre dos anteriores. Del banco, el anterior se queda en pantalla con las dos: se mira la nube y B. */
for (const que of ["a mano", "del banco sin cuenta", "del banco con cuenta"]) for (const [vieja, primero] of que === "a mano" ? [["A", "A"], ["B", "A"]] : [["A", "A"]])
  await test(`gasto ${que}: sin red corrige A y después B, ${vieja} con la versión anterior, y vuelve antes ${primero}: manda B${que === "del banco con cuenta" ? ", o queda como entre dos anteriores" : ""}`, async () => {
    for (const orden of ORDENES) for (const [antes, despues, espera] of [[12, 15, "15@20"], [12, T19, "10@19"], [T19, 15, "15@20"], [T19, D18, "10@18"]]) {
      const queda = async (...viejas) => {
        const [fila, gasto] = CARGOS[que], w = mundo(fila), A = w.movil(0, gasto, viejas.includes("A")), B = w.movil(0, gasto, viejas.includes("B")); await asienta(w, A, B); A.red = B.red = false;
        await A.corrige(antes); w.nube.t += 10 * MIN; await B.corrige(despues); w.nube.t += 30 * MIN;
        for (const m of primero === "A" ? [A, B] : [B, A]) { await m.vuelve(orden); w.nube.t += 30 * MIN; }
        await asienta(w, A, B); return quedan(w, ...que === "a mano" ? [A, B] : [B]).join(" | ");
      };
      const hay = await queda(vieja), bien = todos(espera + " Panaderia", que === "a mano" ? 3 : 2).join(" | ");
      // Un cargo del banco no lleva firma (`firmaCorreccion`): si no queda bien, que quede igual que entre dos anteriores, nunca peor.
      if (hay !== bien && que === "del banco con cuenta") assert.equal(hay, await queda("A", "B"), `${orden}, ${JSON.stringify([antes, despues])}: peor que entre dos anteriores`);
      else assert.equal(hay, bien, `${orden}, ${JSON.stringify([antes, despues])} → ${hay}`);
    }
  });
/* EL ANTERIOR, CON EL RELOJ ADELANTADO, CORRIGE ANTES QUE EL NUEVO (25/12/2026). Su retirada lleva una hora de más, y la fila, la
 * de subirla. Fiarse de esa retirada, o escribir en la fila la hora de corregir, que él compara con las suyas, dejaba en
 * los dos la primera corrección; entre dos anteriores quedaba la última. */
async function conAnterior(min, orden, { conRed = true, visto, abierta, ultimo = "B", g = [30, 30] } = {}) {
  const w = mundo(), A = w.movil(min * MIN, null, true), B = w.movil(0); await asienta(w, A, B); B.red = false;
  const deA = async () => { A.red = conRed; await A.corrige(12); if (conRed) await A.estado(); else { w.nube.t += MIN; await A.vuelve(orden); await A.estado(); } };
  if (ultimo === "B") { await deA(); w.nube.t += g[0] * MIN; if (visto) { await Object.assign(B, { red: true }).vuelve("estado,lee,estado"); B.red = false; } }
  await B.corrige(15); if (!abierta) B.cierra();
  w.nube.t += g[1] * MIN; if (ultimo === "A") { await deA(); w.nube.t += g[0] * MIN; }
  await B.vuelve(orden); await asienta(w, A, B); return { w, A, B };
}
for (const min of [60, -60, 5]) for (const visto of [false, true])
  await test(`A, con la versión anterior y el reloj ${min > 0 ? "+" : ""}${min} min, corrige; B, ${visto ? "que ya lo vio" : "sin haberlo visto"}, corrige después sin red: manda B`, async () => {
    for (const orden of ORDENES) for (const conRed of [true, false]) for (const abierta of [false, true]) for (const g of [[30, 30], [10, 60]]) {
      const { w, A, B } = await conAnterior(min, orden, { conRed, visto, abierta, g });
      assert.deepEqual(acaba(w, A, B), ["15", "15", "15"], [orden, "con red", conRed, "abierta", abierta, g].join(" "));
    }
  });
await test("con el reloj de la versión anterior solo 30 s o 2 min adelantado, también queda la última corrección", async () => {
  // Los dos casos de Chatin: B corrige a los 12 s o al minuto y vuelve un minuto después. Entre dos de la anterior queda 15.
  for (const [min, entre] of [[0.5, 0.2], [2, 1]]) for (const orden of ORDENES) {
    const { w, A, B } = await conAnterior(min, orden, { g: [entre, 1] });
    assert.deepEqual(acaba(w, A, B), ["15", "15", "15"], min + " " + orden);
  }
});
await test("la versión anterior corrige la última, con el reloj bien, y B vuelve con la app cerrada entre medias: manda la suya", async () => {
  for (const orden of ORDENES) for (const conRed of [true, false]) { const { w, A, B } = await conAnterior(0, orden, { conRed, ultimo: "A" }); assert.deepEqual(acaba(w, A, B), ["12", "12", "12"], orden + " " + conRed); }
});
/* Límite: con la corrección de B aún en la cola gana el último que sube, como entre dos anteriores. La fila de la anterior
 * no dice si corrigió después con el reloj bien o antes con él adelantado; suponer lo primero perdía la última en lo segundo. */
await test("si la versión anterior corrigió después que B y la corrección de B sigue en la cola, sube la de B y queda una sola", async () => {
  for (const orden of ORDENES) { const { w, A, B } = await conAnterior(0, orden, { ultimo: "A", abierta: true }); assert.deepEqual(acaba(w, A, B), ["15", "15", "15"], orden); }
});
await test("un gasto borrado en la versión anterior después de recibir la corrección de B no vuelve", async () => {
  for (const orden of ORDENES) for (const min of [-60, 0, 60]) for (const abierta of [false, true]) {
    const { w, A, B } = await conAnterior(min, orden, { abierta }); A.borra(); await A.estado(); w.nube.t += 5 * MIN; await B.vuelve(orden); await asienta(w, A, B);
    assert.deepEqual(acaba(w, A, B), ["", "", ""], orden + " " + min);
  }
});
/* CON LOS RELOJES EN HORA NO PUEDE SALIR PEOR QUE ENTRE DOS ANTERIORES (Chatin, 25/12/2026). La hora de corregir viajaba redondeada
 * hacia el futuro (2 min tras un día sin red): si las dos correcciones iban con menos, la primera pasaba por la última. */
const COMBOS = [[false, false], [false, true], [true, false]], cual = (x) => x ? "anterior" : "nueva";
async function dosSinRed(aVieja, bVieja, { entre, sin, primero, orden, cierra, hueco = 12, sufijo, cargo = "a mano" }) {
  const [fila, gasto] = CARGOS[cargo], w = mundo(fila, sufijo), A = w.movil(0, gasto, aVieja), B = w.movil(0, gasto, bVieja); await asienta(w, A, B); A.red = B.red = false;
  await A.corrige(12); w.nube.t += entre * 1000; await B.corrige(15); if (cierra) { A.cierra(); B.cierra(); }
  w.nube.t += sin * MIN; for (const m of primero === "A" ? [A, B] : [B, A]) { await m.vuelve(orden); w.nube.t += hueco * 1000; }
  await asienta(w, A, B); return acaba(w, A, B).join(" ");
}
// Los casos en que entre dos anteriores quedaba la última en todas partes y así no.
async function peores(casos, combos) {
  const mal = [];
  for (const c of casos) { if (await dosSinRed(true, true, c) !== "15 15 15") continue;
    for (const [a, b] of combos || COMBOS) { const hay = await dosSinRed(a, b, c); if (hay !== "15 15 15") mal.push(`${cual(a)}/${cual(b)} ${JSON.stringify(c)} → ${hay}`); } }
  return mal;
}
for (const [sin, dicho] of [[30, "30 min"], [60, "1 h"], [1440, "24 h"], [10080, "7 días"]])
  await test(`relojes en hora, los dos ${dicho} sin red y corrigiendo con 3, 12, 30 o 60 s: nunca peor que entre dos anteriores`, async () => {
    const casos = [];
    for (const entre of [3, 12, 30, 60]) for (const primero of ["A", "B"]) for (const orden of ORDENES) for (const cierra of [false, true]) for (const hueco of [12, 300]) casos.push({ entre, sin, primero, orden, cierra, hueco });
    const mal = await peores(casos, COMBOS.slice(1)); // entre dos nuevas, siempre la última
    for (const c of casos) { const hay = await dosSinRed(false, false, c); if (hay !== "15 15 15") mal.push(`nueva/nueva ${JSON.stringify(c)} → ${hay}`); }
    assert.equal(mal.length, 0, `${mal.length} mal de ${casos.length * COMBOS.length}: ${mal[0]}`);
  });
/* CON EL RELOJ A POCOS MINUTOS TAMPOCO (25/12/2026). La anterior decide comparando sus retiradas, con la hora de su móvil, con el
 * `created_at` de la fila: si la nueva sella las suyas con otra hora, el móvil anterior se queda con la primera corrección. */
async function unoSinRed(aVieja, bVieja, { a, b, ultimo, sube, cierra }) {
  const w = mundo(CARGOS["a mano"][0]), A = w.movil(a * MIN, CARGOS["a mano"][1], aVieja), B = w.movil(b * MIN, CARGOS["a mano"][1], bVieja), orden = ORDENES[0]; await asienta(w, A, B); B.red = false;
  const deA = async () => { if (sube !== "con red") A.red = false; await A.corrige(12); if (A.red) await A.estado(); else if (cierra.includes("A")) A.cierra(); }, deB = async () => { await B.corrige(15); if (cierra.includes("B")) B.cierra(); };
  const vuelveA = async () => { await A.vuelve(orden); await A.estado(); };
  if (ultimo === "B") { await deA(); if (sube === "antes") { w.nube.t += MIN; await vuelveA(); } w.nube.t += 12 * 1000; await deB(); } else { await deB(); w.nube.t += 12 * 1000; await deA(); }
  w.nube.t += MIN; if (sube === "después") { await vuelveA(); w.nube.t += MIN; }
  await B.vuelve(orden); if (sube === "la última") { w.nube.t += MIN; await A.vuelve(orden); }
  await asienta(w, A, B); return acaba(w, A, B).join(" ");
}
await test("relojes a 30 s o a 2 min, uno o los dos sin red: nunca peor que entre dos anteriores", async () => {
  const mal = [], horas = [-2, -0.5, 0, 0.5, 2]; let casos = 0;
  for (const a of horas) for (const b of horas) for (const ultimo of ["A", "B"]) for (const sube of ["con red", "antes", "después", "la última"]) for (const cierra of ["", "A", "B", "AB"]) {
    if ((sube === "con red" && cierra.includes("A")) || (sube === "antes" && ultimo === "A")) continue;
    const c = { a, b, ultimo, sube, cierra }, bien = ultimo === "B" ? "15 15 15" : "12 12 12"; casos++; if (await unoSinRed(true, true, c) !== bien) continue;
    for (const [x, y] of COMBOS) { const hay = await unoSinRed(x, y, c); if (hay !== bien) mal.push(`${cual(x)}/${cual(y)} ${JSON.stringify(c)} → ${hay}`); }
  }
  assert.equal(mal.length, 0, `${mal.length} peores de ${casos * COMBOS.length}: ${mal[0]}`);
});
/* La fila de la anterior lleva los microsegundos que le toquen: acabada en 001 o 003 se tomaba por firmada, y su hora de subir por la de corregir. */
await test("una fila de la versión anterior con cualquier final en su hora no pasa por firmada: nunca peor que entre dos anteriores", async () => {
  const casos = [], caso = { entre: 60, sin: 2, hueco: 60, cierra: false }, barrido = Object.assign({}, caso, { primero: "A", orden: ORDENES[0] }), mal = [];
  assert.equal(await dosSinRed(true, true, barrido), "15 15 15");
  for (let i = 0; i < 1000; i++) for (const [a, b] of COMBOS.slice(1)) {
    const sufijo = String(i).padStart(3, "0"), hay = await dosSinRed(a, b, Object.assign({ sufijo }, barrido)); if (hay !== "15 15 15") mal.push(`${cual(a)}/${cual(b)} ${sufijo} → ${hay}`); }
  for (const sufijo of ["001", "003", "004"]) for (const primero of ["A", "B"]) for (const orden of ORDENES) for (const cierra of [false, true]) for (const cargo of ["a mano", "del banco sin cuenta"]) casos.push(Object.assign({}, caso, { primero, orden, cierra, sufijo, cargo }));
  mal.push(...await peores(casos, COMBOS.slice(1))); assert.equal(mal.length, 0, `${mal.length} peores de ${2000 + casos.length * 2}: ${mal[0]}`);
});
await test("la fila lleva la hora de corregir: nace al subir, nunca después, y se lee igual al volver de Postgres", () => {
  const { g } = mundo().movil(0), SEG = 1000, DIA = 86400, dia = "2026-12-20T09:00:00.000Z";
  for (const [tardo, error] of [[0, 1], [3, 1], [60, 1], [5400, 2], [DIA, 25], [7 * DIA, 150], [365 * DIA, 8 * SEG]]) for (let ms = 0; ms < 5000; ms += 37) {
    const corrige = T0 + ms, sube = corrige + tardo * SEG, fila = enPg(Object.assign({ source: "manual" }, g.firmaCorreccion(dia, "manual", corrige, sube))), nace = micros(fila.created_at) / 1000, yerra = g.horaDeFila(fila) - corrige;
    assert.ok(nace <= sube && sube - nace <= 200, `${tardo} s: ${fila.created_at}`); assert.ok(yerra >= -1 && yerra <= error, `${tardo} s, +${ms} ms: ${yerra}`);
    assert.ok(g.correccionFirmada(fila)); assert.equal(Date.parse(fila.fecha), Date.parse(dia));
  }
  assert.equal(g.horaDeFila({ fecha: dia, created_at: "2026-12-20T09:00:04.321+00:00" }), T0 + 4321);
  for (const fin of ["001", "003", "004", "456"]) assert.ok(!g.correccionFirmada({ source: "manual", fecha: "2026-12-20T09:00:00+00:00", created_at: `2026-12-20T09:00:04.321${fin}+00:00` }));
  // Un cargo del banco se queda con su `fecha`: la versión anterior lo busca por ella para el recibo y la meta.
  assert.deepEqual(copy(g.firmaCorreccion(dia, "ob:caixa", T0, T0 + SEG)), { fecha: dia, created_at: new Date(T0 + SEG).toISOString() });
});

/* LA PRIMERA RESPUESTA AL VOLVER LA RED PUEDE NO TRAER LA HORA. La corrección en cola tomaba entonces la de subirla, y ya no
 * se revisaba: con el reloj bien, la de A (13:00) quedaba en 13:02 y tapaba la que B hizo a las 13:01. */
for (const [que, sin] of [["la primera respuesta llega", 1], ["las dos primeras llegan", 2], ["ninguna llega", 0]])
  await test(`A corrige sin red, B después con ella, y al volver A ${que} sin hora: manda B, y queda un gasto`, async () => {
    for (const cargo of ["a mano", "de Revolut"]) for (const orden of ORDENES) for (const [a, b] of [[0, 0], [5, 0], [-5, 0], [60, 0], [0, 5], [0, -5]]) {
      const [fila, gasto] = CARGOS[cargo], w = mundo(fila), A = w.movil(a * MIN, gasto), B = w.movil(b * MIN, gasto); await asienta(w, A, B); A.cierra(); A.red = false;
      await A.corrige(12); w.nube.t += MIN; await B.corrige(15); await B.estado(); w.nube.t += MIN;
      let van = 0; const pideA = A.pide; A.pide = () => { A.sinHora = ++van <= sin; return pideA(); };
      await A.vuelve(orden); await asienta(w, A, B); assert.deepEqual(acaba(w, A, B), ["15", "15", "15"], [cargo, orden, a, b].join(" "));
    }
  });
const pide = async (m, url) => { const r = await m.g.mcDatosFetch(url || URL_NUBE + "/rest/v1/expenses", {}); await new Promise((ok) => setTimeout(ok, 0)); return r; };
/* Lo que falla o es de otra tabla tampoco trae la hora, y no gasta la espera: al agotarla, la corrección tomaba la de subirla. */
await test("al volver la red fallan otras lecturas y la primera de gastos llega sin hora: manda B, que corrigió después", async () => {
  for (const orden of ORDENES) {
    const w = mundo(), A = w.movil(0), B = w.movil(0); await asienta(w, A, B); A.cierra(); A.red = false;
    await A.corrige(12); w.nube.t += MIN; await B.corrige(15); await B.estado(); w.nube.t += MIN; A.red = A.sinHora = A.falla = true;
    await pide(A, URL_NUBE + "/rest/v1/app_state"); await pide(A); A.falla = false; await pide(A, URL_NUBE + "/rest/v1/budget");
    let van = 0; const pideA = A.pide; A.pide = () => { A.sinHora = !van++; return pideA(); };
    await A.vuelve(orden); await asienta(w, A, B); assert.deepEqual(acaba(w, A, B), ["15", "15", "15"], orden);
  }
});
/* Y PUEDE NO LLEGAR NUNCA, con el reloj de B cambiado a mano sin red: nada dice cuánto. Decidir con esa hora salía peor que
 * no mirarla, así que decide como la versión anterior: gana el que sube, y la hora la pone la nube. */
for (const [min, ultimo, espera] of [[-60, "B", "15"], [60, "A", "12"]]) for (const quien of ["B no la recibe", "ninguno la recibe"])
  await test(`la nube no dice su hora (${quien}) y B cambia el reloj ${min} min sin red: manda ${ultimo}, que corrigió el último`, async () => {
    for (const orden of ORDENES) for (const iba of [0, 5, -5]) for (const siempre of [false, true]) {
      const w = mundo(), A = w.movil(0), B = w.movil(iba * MIN), calla = () => { B.sinHora = true; A.sinHora = quien !== "B no la recibe"; };
      if (siempre) calla(); await asienta(w, A, B); calla(); B.red = false; B.desfase += min * MIN; w.nube.t += MIN;
      const deA = async () => { await A.corrige(12); await A.estado(); w.nube.t += MIN; };
      if (ultimo === "B") await deA(); await B.corrige(15); w.nube.t += MIN; if (ultimo === "A") await deA();
      await B.vuelve(orden); await asienta(w, A, B); assert.deepEqual(acaba(w, A, B), [espera, espera, espera], [orden, iba, siempre].join(" "));
    }
  });
/* Con la sesión caída la versión anterior no guardaba la corrección en la cola: al entrar decidía la lectura, por hora.
 * Dos gastos, porque la cola solo prueba el primero y el segundo se queda detrás sin que nadie le pregunte. */
for (const sin of [true, false]) for (const ultimo of ["A", "B"])
  await test(`A corrige dos gastos con la sesión caída, B los corrige con ella y la nube ${sin ? "no dice" : "dice"} su hora: manda ${ultimo}, el último`, async () => {
    const otroId = ID.replace(/a/g, "c"), otro = Object.assign({}, base, { id: otroId, merchant: "Kiosco" });
    for (const orden of ORDENES) {
      const w = mundo(), A = w.movil(0), B = w.movil(0); w.nube.rows.push(Object.assign({}, w.nube.rows[0], { id: otroId, comercio: "Kiosco" }));
      for (const m of [A, B]) { m.sinHora = sin; m.s.expenses.push(Object.assign({}, otro)); }
      await asienta(w, A, B); A.fuera = true;
      const deB = async () => { await B.corrige(15); await B.corrige(15, otroId); await B.estado(); w.nube.t += MIN; };
      if (ultimo === "A") await deB(); await A.corrige(12); await A.corrige(12, otroId); w.nube.t += MIN; if (ultimo === "B") await deB();
      A.fuera = false; await A.vuelve(orden); await asienta(w, A, B);
      const x = ultimo === "A" ? "12+12" : "15+15"; assert.deepEqual([w.nube.rows.map((r) => r.importe).join("+"), A.importe(), B.importe()], [x, x, x], orden);
    }
  });
await test("si la nube no dice nunca su hora, la corrección en cola sube igual", async () => {
  const w = mundo(), A = w.movil(0), B = w.movil(0); await asienta(w, A, B); A.cierra(); A.red = false; A.sinHora = true;
  await A.corrige(12); w.nube.t += MIN; await A.vuelve(); await asienta(w, A, B); assert.deepEqual(acaba(w, A, B), ["12", "12", "12"]);
});

await test("el desvío se mide, vale sin red y tras cerrar, y la respuesta no se toca", async () => {
  for (const min of [-60, -5, 5, 60]) {
    const w = mundo(), m = w.movil(min * MIN), r = await pide(m); assert.equal(r, m.respuesta);
    assert.ok(Math.abs(m.g.horaNube() - w.nube.t) < 1500, `${min} min: ${m.g.horaNube() - w.nube.t} ms`);
    m.red = false; await assert.rejects(pide(m)); m.g.reabre(); w.nube.t += 300 * MIN; assert.ok(Math.abs(m.g.horaNube() - w.nube.t) < 1500);
  }
});
await test("una respuesta lenta corrige un reloj que va mal por más de lo que tardó, y la siguiente rápida lo afina", async () => {
  for (const min of [-5, 5]) for (const ida of [1600, 4000, 20000]) {
    const w = mundo(), m = Object.assign(w.movil(min * MIN), { ida }); await pide(m);
    assert.ok(Math.abs(m.g.horaNube() - w.nube.t) <= ida / 2 + 500, `${min} min, ${ida} ms: ${m.g.horaNube() - w.nube.t}`);
    m.ida = 200; await pide(m); assert.ok(Math.abs(m.g.horaNube() - w.nube.t) < 1500);
  }
});
await test("sin cabecera, de otra dirección o con el reloj en hora (también si la respuesta tarda) no cambia nada", async () => {
  for (const [mas, url, desfase] of [[{ sinHora: true }, null, 5], [{ ida: 4000 }, null, 0], [{ ida: 20000 }, null, 0], [{ ida: 600000 }, null, 5], [{}, "https://otra.example/rest/v1/x", 5], [{}, URL_NUBE + "/functions/v1/prices", 5], [{}, null, 0]]) {
    const w = mundo(), m = Object.assign(w.movil(desfase * MIN), mas); await pide(m, url);
    assert.equal(m.g.relojDesvio(), 0, JSON.stringify([mas, url])); assert.equal(m.g.horaNube(), w.nube.t + desfase * MIN);
  }
});

/* DOS MÓVILES DECIDEN COMO LA VERSIÓN ANTERIOR, NUNCA PEOR (25/12/2026). La hora de corregir viajaba firmada en los
 * microsegundos de `fecha`: dejaba de chocar la clave única (dos filas del mismo gasto) y, con los relojes a unos minutos,
 * había cadenas en que el gasto desaparecía de los dos. Cada caso se mide contra dos móviles con la versión anterior. */
const dia = (f) => String(f).slice(5, 10);
const deTodos = (w, ...moviles) => [w.nube.rows.map((r) => `${Number(r.importe)}@${dia(r.fecha)} ${r.comercio}`).sort().join("+") || "nada", ...moviles.map((m) => m.vistos().map((e) => `${e.amount}@${dia(e.date)} ${e.merchant}`).sort().join("+") || "nada")];
const CUATRO = [[false, false], [false, true], [true, false]], quienes = (x) => x.map((y) => y ? "anterior" : "nueva").join("/");
// Cadenas de dos a cuatro correcciones con los relojes a ±5 min: la misma semilla da siempre la misma.
function cadena(s) {
  let x = (s * 2654435761 + 12345) >>> 0; const rnd = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }, de = (a) => a[Math.floor(rnd() * a.length)];
  for (let k = 0; k < 9; k++) rnd();
  const D = [-5, -2, -0.5, 0, 0.5, 2, 5], V = ["estado,sube,lee", "lee,estado,sube", "sube,lee,estado"], a = de(D), b = de(D), ops = [], n = 2 + Math.floor(rnd() * 3);
  for (let k = 0; k < n; k++) { if (k === n - 1) rnd(); ops.push({ q: de(["A", "B"]), v: de([{ amount: 10 }, { amount: 12 }, { amount: 15 }, { date: "2026-12-19T00:00:00.000Z" }, { date: "2026-12-20T09:00:00.000Z" }]), red: rnd() < 0.4, g: de([0.2, 1, 10]), cierra: rnd() < 0.3, vuelve: rnd() < 0.4, ord: de(V) }); }
  return { a, b, ops, primero: de(["A", "B"]), sin: de([1, 30, 1440]), orden: de(V) };
}
async function correCadena([va, vb], c) {
  const w = mundo(), M = { A: w.movil(c.a * MIN, null, va), B: w.movil(c.b * MIN, null, vb) }; await asienta(w, M.A, M.B); let debe = null;
  for (const o of c.ops) {
    const m = M[o.q]; w.nube.t += o.g * MIN; if (o.vuelve) await m.vuelve(o.ord); m.red = o.red;
    const e = m.gasto(); if (!e || Object.keys(o.v).every((k) => String(e[k]) === String(o.v[k]))) continue;
    await m.corrige(o.v); if (m.red) await m.estado(); const h = m.gasto(); debe = `${h.amount}@${dia(h.date)} Panaderia`; if (o.cierra) m.cierra();
  }
  w.nube.t += c.sin * MIN; for (const m of c.primero === "A" ? [M.A, M.B] : [M.B, M.A]) { await m.vuelve(c.orden); w.nube.t += 12000; }
  await asienta(w, M.A, M.B); const hay = deTodos(w, M.A, M.B); return { hay, debe, bien: debe === null || hay.every((y) => y === debe), nada: debe !== null && hay.includes("nada") };
}
for (const [que, semillas] of [["las que hacían desaparecer el gasto", [1981, 5903]], ["las que lo dejaban peor", [4573, 4504, 8, 714, 2048, 2453, 4153, 4770, 5128]], ["otras 120", Array.from({ length: 120 }, (_, i) => i)]])
  await test(`correcciones al azar con los relojes a ±5 min, ${que}: nunca peor que entre dos anteriores`, async () => {
    const mal = [];
    for (const s of semillas) {
      const antes = await correCadena([true, true], cadena(s));
      for (const x of CUATRO) { const r = await correCadena(x, cadena(s)); if ((antes.bien && !r.bien) || (r.nada && !antes.nada)) mal.push(`${s} ${quienes(x)}: ${antes.hay.join(" | ")} → ${r.hay.join(" | ")}`); }
    }
    assert.equal(mal.length, 0, `${mal.length}: ${mal.join("; ")}`);
  });
/* Corregir y volver a como estaba deja la fila como nació: el mismo apunte que vuelve a entrar, por la puerta que sea y desde un
 * móvil con otra versión, choca con ella en la clave única. */
const PUERTAS = { "a mano": ["manual", (c, e) => c.addExpense(e, "owner")], "del histórico": ["ob-hist", (c, e) => c.addExpensesBatch([e])], "de un CSV": ["import", (c, e) => c.addExpensesBatch([e])], "de un aviso": ["macrodroid", (c, e) => c.addExpense(e, "owner")] };
for (const [que, ida, vuelta] of [["el importe", { amount: 12 }, { amount: 10 }], ["el día", { date: "2026-12-19T00:00:00.000Z" }, { date: base.date }], ["el nombre", { merchant: "Horno" }, { merchant: "Panaderia" }]])
  await test(`${que} corregido y devuelto a como estaba: la fila queda igual y el mismo apunte no entra dos veces`, async () => {
    for (const [puerta, [source, entra]] of Object.entries(PUERTAS)) for (const x of CUATRO) {
      const mas = source === "ob-hist" ? { source, ent: "caixa" } : { source }, w = mundo({ source: source === "ob-hist" ? "ob-hist:caixa" : source }), A = w.movil(0, mas, x[0]), B = w.movil(0, mas, x[1]); await asienta(w, A, B);
      await A.corrige(ida); await A.estado(); w.nube.t += 10 * MIN; await A.corrige(vuelta); await asienta(w, A, B);
      assert.equal(micros(w.nube.rows[0].fecha), micros(base.date), `${puerta} ${quienes(x)}: ${w.nube.rows[0].fecha}`);
      await entra(B.g.cloud, Object.assign({}, base, mas, { id: ID.replace(/a/g, "c") })); await asienta(w, A, B);
      assert.deepEqual(deTodos(w, A, B), Array(3).fill("10@12-20 Panaderia"), `${puerta} ${quienes(x)}`);
    }
  });
await test("dos móviles corrigen a la vez hacia el mismo valor: queda uno, con ese valor", async () => {
  for (const x of CUATRO) for (const v of [{ amount: 12 }, { date: "2026-12-19T00:00:00.000Z" }]) for (const orden of ORDENES) {
    const w = mundo(), A = w.movil(0, null, x[0]), B = w.movil(0, null, x[1]); await asienta(w, A, B); A.red = B.red = false;
    await Promise.all([A.corrige(v), B.corrige(v)]); w.nube.t += MIN; await A.vuelve(orden); await B.vuelve(orden); await asienta(w, A, B);
    const n = v.amount ? "12@12-20 Panaderia" : "10@12-19 Panaderia"; assert.deepEqual(deTodos(w, A, B), [n, n, n], quienes(x) + " " + orden);
  }
});

console.log(`\n${total} bien, ${fallos} mal`); process.exitCode = fallos ? 1 : 0;
