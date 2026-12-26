/* DOS MÓVILES CORRIGEN EL MISMO GASTO CON EL RELOJ MAL O SIN RED (25/12/2026). La nube es una tabla en
 * memoria con reloj propio; cada móvil es un contexto aparte con el suyo desfasado y pasa por el código de
 * la app: `subeEdicionesDeGasto`, `versionesDeGasto`, `lapidasUnion` y la fusión de la lectura.
 * Se pide lo mismo que daban dos móviles con la versión anterior (borrar y dar de alta), nunca peor. */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createLogicSandbox, extractPureLogicSource } from "../scripts/load-pure-logic.mjs";

const root = new URL("../", import.meta.url), read = (p) => fs.readFileSync(new URL(p, root), "utf8");
const js = JSON.parse(read("src/build-order.json")).map((f) => read("src/modules/" + f)).join("\n");
const guion = new vm.Script(extractPureLogicSource(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->", () => js)));
const ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", MIN = 60000, T0 = Date.parse("2026-12-20T09:00:00.000Z");
const copy = (x) => JSON.parse(JSON.stringify(x));
let total = 0, fallos = 0;
async function test(name, fn) { try { await fn(); total++; console.log("✓ " + name); } catch (e) { fallos++; console.log("✗ " + name + "\n  " + String(e && e.message || e).split("\n").slice(0, 4).join(" ")); } }

const base = { id: ID, date: "2026-12-20T09:00:00.000Z", amount: 10, merchant: "Panaderia", category: "super", source: "manual" };
const enTabla = (e, mas) => Object.assign({ id: e.id, user_id: "owner", fecha: e.date, importe: e.amount, comercio: e.merchant, cat: e.category, source: "manual", no_card: false,
  nota: null, nota_edit: false, importe_orig: null, divisa: null, ob_name: null, ingest_event_id: null, created_at: new Date(T0).toISOString() }, mas);

/* Las horas, como en Postgres: guarda y compara hasta el microsegundo, y al leerlas les quita los ceros del final. */
const micros = (x) => Date.parse(x) * 1000 + Number(((/\.(\d+)/.exec(String(x)) || [])[1] || "").padEnd(6, "0").slice(3, 6));
const enPg = (r) => { for (const k of ["fecha", "created_at"]) if (r[k]) r[k] = new Date(r[k]).toISOString().slice(0, 19) + ("." + String(micros(r[k]) % 1e6).padStart(6, "0")).replace(/\.?0+$/, "") + "+00:00"; return r; };

function mundo(filaMas) {
  const nube = { t: T0 + 60 * MIN, rows: [enPg(enTabla(base, filaMas))], estado: { deleted: [], deletedAt: {}, _savedAt: T0 } };
  const iso = () => new Date(nube.t).toISOString();
  // `anterior`: un móvil con la versión que borra y da de alta.
  function movil(desfase, gastoMas, anterior) {
    const m = { desfase, red: true, ctx: null, cola: { pend: [], fin: Promise.resolve() } };
    const caido = { data: null, error: { message: "TypeError: Failed to fetch" } };
    const sb = { auth: { getSession: async () => m.caduca && !m.red ? { data: { session: null }, error: caido.error } : ({ data: { session: m.fuera ? null : { user: { id: "owner" }, expires_at: 9e12 } }, error: null }), onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; } },
      from(tabla) {
        const f = []; let op = "select", body = null;
        const casa = (r) => f.every(([k, v]) => v === null ? r[k] == null : k === "fecha" ? micros(r[k]) === micros(v) : k === "importe" ? Number(r[k]) === Number(v) : String(r[k]) === String(v));
        const ocupa = (x, yo) => nube.rows.some((r) => r !== yo && micros(r.fecha) === micros(x.fecha) && Number(r.importe) === Number(x.importe) && r.comercio === x.comercio);
        const q = { select: () => q, in: () => q, maybeSingle: () => q, update(b) { op = "update"; body = b; return q; }, delete() { op = "delete"; return q; }, upsert(b) { op = "upsert"; body = b; return q; }, insert(b) { op = "upsert"; body = b; return q; },
          eq(k, v) { f.push([k, v]); return q; }, is(k, v) { f.push([k, v]); return q; },
          then(ok, no) { return Promise.resolve().then(() => {
            if (!m.red) return copy(caido);
            if (tabla === "app_state") return { data: { data: copy(nube.estado), updated_at: iso() }, error: null };
            if (tabla !== "expenses") return { data: [], error: null };
            // `m.pierde`: esa escritura tarda dos segundos, se escribe y la respuesta no llega; con "y cae", la red tampoco vuelve; con "antes", no llega a escribirse.
            if (m.pierde === "antes" && (op === "update" || op === "upsert")) { m.pierde = null; nube.t += 2000; return copy(caido); }
            if (m.pierde && (op === "update" || op === "upsert")) { const cae = m.pierde === "y cae"; m.pierde = null; nube.t += 2000; return q.then(() => { m.red = !cae; return copy(caido); }); }
            const hit = nube.rows.filter(casa);
            if (op === "delete") nube.rows = nube.rows.filter((r) => !hit.includes(r));
            if (op === "update") { if (hit.some((r) => ocupa(Object.assign({}, r, body), r))) return { data: null, error: { code: "23505", message: "duplicate key" } }; hit.forEach((r) => enPg(Object.assign(r, copy(body), body.created_at === "now" ? { created_at: iso() } : {}))); }
            if (op === "upsert") { const out = []; for (const n of [].concat(body)) { if (ocupa(n)) continue; if (nube.rows.some((r) => r.id === n.id)) return { data: null, error: { code: "23505", message: "duplicate key" } }; const r = enPg(Object.assign({ created_at: iso() }, copy(n))); nube.rows.push(r); out.push(r); } return { data: copy(out), error: null }; }
            return { data: copy(hit), error: null };
          }).then(ok, no); } };
        return q;
      } };
    const ctx = createLogicSandbox(); ctx.window.supabase = { createClient: () => sb };
    ctx.hora = () => nube.t + m.desfase;
    delete ctx.Date; const c = vm.createContext(ctx);
    vm.runInContext("{const D=Date;globalThis.Date=class extends D{constructor(...a){if(a.length)super(...a);else super(hora());}static now(){return hora();}};}", c);
    guion.runInContext(c); m.ctx = c;
    const g = m.g = vm.runInContext("cloud.enabled=()=>true;({cloud,store,mcSaveRaw,mcStateKey,lapidasAlEditar,lapidaPon,expenseDeletionKey,expenseDeletedSet,expenseIsTombstoned,subeEdicionesDeGasto,versionesDeGasto,aplicaVersiones,subeVersion,subirGasto,lapidasUnion,expensesFromRows,expenseIdentityScopes,keepCategoryChoices,mergeExpensesFromCloud,expenseRenameDraft,expenseRenameAck,borradoPendiente,borradosPendPon,borradosPendQuita,borradosPorSubir,subirBorrado,lapidaLevanta,reabre:()=>{if(typeof _expRowMemo!=='undefined')_expRowMemo=new Map();},notaConfirmada:typeof notaConfirmada==='function'?notaConfirmada:null})", c);
    if (anterior) g.cloud.updateExpense = null;
    m.cierra = () => { m.cola.pend = []; g.reabre(); };
    m.s = { expenses: [Object.assign({}, base, gastoMas)], deleted: [], deletedAt: {}, _historyOwner: "owner", _savedAt: T0 };
    const set = (x) => { m.s = Object.assign({}, m.s, x, { _savedAt: ctx.hora() }); g.mcSaveRaw(g.mcStateKey(), m.s); };
    m.gasto = (id) => m.s.expenses.find((e) => e.id === (id || ID));
    m.pon = (campos) => set({ expenses: m.s.expenses.map((e) => e.id === ID ? Object.assign({}, e, campos) : e) });
    const subida = (e) => { const v = g.notaConfirmada ? g.notaConfirmada(m.s, e) : m.s; if (v !== m.s) set(v); };
    // Lo que hace `saveEdit` en Gastos: la clave vieja se retira y la corrección entra en la cola.
    m.corrige = (campos, id) => {
      const orig = m.gasto(id), upd = Object.assign({}, orig, typeof campos === "number" ? { amount: campos } : campos);
      set(Object.assign({ expenses: m.s.expenses.map((e) => e.id === orig.id ? upd : e) }, g.lapidasAlEditar(m.s, g.expenseDeletionKey(orig), g.expenseDeletionKey(upd))));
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
    // Borrar desde la ficha y Deshacer, por el camino de la app.
    const pone = (f) => { const v = f(m.s); if (v !== m.s) set(v); };
    m.quita = async () => {
      const e = m.gasto(), b = g.borradoPendiente(m.s, e); m.quitado = { e, b };
      set(Object.assign({ expenses: m.s.expenses.filter((x) => x.id !== ID), borradosPend: g.borradosPendPon(m.s.borradosPend, [b]) }, g.lapidaPon(m.s, g.expenseDeletionKey(e))));
      await g.subirBorrado(b, pone); // también sin red, como la app
    };
    m.borrados = async () => { if (m.red) for (const b of g.borradosPorSubir(m.s)) await g.subirBorrado(b, pone); };
    m.deshace = async () => {
      const { e, b } = m.quitado; m.quitado = null;
      set(Object.assign({ expenses: m.s.expenses.concat([e]), borradosPend: g.borradosPendQuita(m.s.borradosPend, [b]) }, g.lapidaLevanta(m.s, g.expenseDeletionKey(e))));
      await g.subirGasto(e, "gastos-borrar");
    };
    // El estado (con las lápidas) y la tabla se leen por separado, y pueden llegar en los dos órdenes.
    m.estado = async () => { if (!m.red) return; set(g.lapidasUnion(m.s, nube.estado)); nube.estado = copy({ deleted: m.s.deleted, deletedAt: m.s.deletedAt || {}, _savedAt: m.s._savedAt }); };
    m.lee = async () => {
      if (!m.red) return;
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

/* Cada caso se corre con dos móviles de la versión anterior y con las otras tres parejas: han de acabar igual. Donde allí se
 * perdía la última corrección, se pierde también aquí; adivinar la hora de corregir salió peor (25/12/2026). */
const COMBOS = [[false, false], [false, true], [true, false]], cual = (x) => x ? "anterior" : "nueva", quienes = (x) => x.map(cual).join("/");
async function comoAntes(corre, dicho) {
  const antes = await corre(true, true);
  for (const x of COMBOS) assert.deepEqual(await corre(...x), antes, `${quienes(x)} ${dicho}`);
  return antes;
}
for (const min of [-60, -5, -1, 0, 1, 5, 60]) for (const ultimo of ["B", "A"])
  await test(`reloj de B ${min > 0 ? "+" : ""}${min} min, B sin red y corrige ${ultimo === "B" ? "la última" : "la primera"}: como entre dos anteriores`, async () => {
    for (const orden of ORDENES) for (const cierra of [false, true]) await comoAntes(async (a, b) => {
      const w = mundo(), A = w.movil(0, null, a), B = w.movil(min * MIN, null, b);
      await asienta(w, A, B); B.red = false;
      if (ultimo === "B") { await A.corrige(12); await A.estado(); w.nube.t += MIN / 2; await B.corrige(15); }
      else { await B.corrige(15); w.nube.t += MIN / 2; await A.corrige(12); await A.estado(); }
      if (cierra) B.cierra(); w.nube.t += 90 * MIN; await B.vuelve(orden); await asienta(w, A, B); return acaba(w, A, B);
    }, orden + " " + cierra);
  });
await test("en hora, A corrige con red y B después sin ella: manda B", async () => {
  for (const orden of ORDENES) for (const x of COMBOS) {
    const w = mundo(), A = w.movil(0, null, x[0]), B = w.movil(0, null, x[1]); await asienta(w, A, B); B.red = false;
    await A.corrige(12); await A.estado(); w.nube.t += MIN; await B.corrige(15); w.nube.t += MIN; await B.vuelve(orden); await asienta(w, A, B);
    assert.deepEqual(acaba(w, A, B), ["15", "15", "15"], quienes(x) + " " + orden);
  }
});
await test("los dos sin red y solo llega el estado del último: como entre dos anteriores", async () => {
  await comoAntes(async (a, b) => {
    const w = mundo(), A = w.movil(0, null, a), B = w.movil(0, null, b); await asienta(w, A, B); A.red = B.red = false;
    await A.corrige(12); w.nube.t += 10 * MIN; await B.corrige(15); B.red = true; await B.estado(); B.red = false;
    A.cierra(); w.nube.t += MIN; await A.vuelve("estado,lee,estado"); w.nube.t += MIN; await B.vuelve(); await asienta(w, A, B); return acaba(w, A, B);
  }, "");
});
for (const [nombre, ultimo] of [["antes que la vuelta a 10", "10"], ["después de la vuelta a 10", "15"]])
  await test(`A corrige 10 a 12 y vuelve a 10; B, sin red, pone 15 ${nombre}: como entre dos anteriores`, async () => {
    for (const orden of ORDENES) for (const sinRedA of [false, true]) await comoAntes(async (a, b) => {
      const w = mundo(), A = w.movil(0, null, a), B = w.movil(0, null, b); await asienta(w, A, B); B.red = false; A.red = !sinRedA;
      await A.corrige(12); await A.estado(); w.nube.t += 5 * MIN;
      if (ultimo === "10") { await B.corrige(15); w.nube.t += 5 * MIN; await A.corrige(10); } else { await A.corrige(10); w.nube.t += 5 * MIN; await B.corrige(15); }
      await A.estado(); w.nube.t += 30 * MIN; await A.vuelve(orden); w.nube.t += MIN; await B.vuelve(orden); await asienta(w, A, B); return acaba(w, A, B);
    }, orden + " A sin red: " + sinRedA);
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
 * descartaba porque la fila ya no se llamaba igual: con cuenta, el gasto desaparecía de los demás móviles. Llega siempre,
 * y con el nombre del que corrige, como cuando se borraba y se daba de alta. */
const CARGOS = { "del banco con cuenta": [{ source: FUENTE(), ob_name: "Panaderia" }, Object.assign({ obName: "Panaderia" }, DE_BANCO)],
  "del banco sin cuenta": [{ source: "ob:caixa", ob_name: "Panaderia" }, { source: "ob", ent: "caixa", obName: "Panaderia" }],
  "de una notificación": [{ source: "macrodroid" }, { source: "macrodroid", ent: "trade_republic" }], "de Revolut": [{ source: "revolut" }, { source: "revolut" }], "a mano": [{}, {}] };
const D18 = { date: "2026-12-18T00:00:00.000Z" }, corto = (imp, dia, nombre) => `${Number(imp)}@${String(dia).slice(8, 10)} ${nombre}`;
const quedan = (w, ...moviles) => [w.nube.rows.map((r) => corto(r.importe, r.fecha, r.comercio)).join("+"), ...moviles.map((m) => m.vistos().map((e) => corto(e.amount, e.date, e.merchant)).join("+"))];
const todos = (x, n) => Array(n).fill(x);
for (const [que, [fila, gasto]] of Object.entries(CARGOS)) for (const [cambio, espera] of [[T19, "10@19 Panaderia"], [12, "12@20 Panaderia"]])
  await test(`B renombra un gasto ${que} y A, sin haberlo leído, le corrige ${cambio === 12 ? "el importe" : "el día"}: queda la corrección, como entre dos anteriores`, async () => {
    for (const orden of ORDENES) for (const conRed of [true, false]) {
      const hay = await comoAntes(async (a, b) => {
        const w = mundo(fila), A = w.movil(0, gasto, a), B = w.movil(0, gasto, b); await asienta(w, A, B);
        w.nube.t += 5 * MIN; await B.renombra("Lola"); await B.estado(); A.red = conRed; w.nube.t += 5 * MIN;
        await A.corrige(cambio); w.nube.t += 30 * MIN; await A.vuelve(orden); await asienta(w, A, B);
        const C = w.movil(0, gasto); await C.estado(); await C.lee(); return quedan(w, A, B, C);
      }, orden + " A con red: " + conRed);
      // Límite, igual que en la versión anterior: sin cuenta, un móvil puede enseñar además «10 Lola» junto a la corregida.
      assert.deepEqual([hay[0], hay[3], ...hay.slice(1, 3).map((x) => x.split("+").find((y) => y === espera))], todos(espera, 4), orden + " A con red: " + conRed);
    }
  });

/* RENOMBRAR SIN QUE LLEGUE A SUBIR, REABRIR Y VOLVER AL VALOR DE ANTES (25/12/2026). La segunda corrección no toca el nombre, y
 * se dejaba el que tenía la nube: con el importe y el día del principio, la fila casaba con la retirada de la primera corrección
 * y el gasto desaparecía de los dos móviles. */
const NATIVO = { source: "native:trade_republic#eabc#t1797757200000#n1" };
for (const [que, [fila, gasto]] of Object.entries(Object.assign({}, CARGOS, { "leído de la pantalla del banco": [NATIVO, NATIVO] })))
  for (const [cambio, ida, vuelta] of [["importe", { amount: 12 }, { amount: 10 }], ["día", T19, { date: base.date }]])
    await test(`renombrar un gasto ${que} y cambiarle el ${cambio} sin red, y después devolverlo: ${que === "del banco con cuenta" ? "acaba como entre dos anteriores" : "no desaparece y se llama como aquí"}`, async () => {
      for (const orden of ORDENES) for (const como of ["reabre sin red", "reabre con red", "sesión sin renovar"]) {
        const hay = await comoAntes(async (a, b) => {
          const w = mundo(fila), A = w.movil(0, gasto, a), B = w.movil(0, gasto, b); await asienta(w, A, B);
          A.red = false; A.caduca = como === "sesión sin renovar"; await A.corrige(Object.assign({ merchant: "Horno" }, ida)); if (!A.caduca) A.cierra();
          w.nube.t += 30 * MIN; A.red = como !== "reabre sin red"; await A.corrige(vuelta); w.nube.t += MIN; await A.vuelve(orden); await B.vuelve(orden);
          await asienta(w, A, B); return quedan(w, A, B);
        }, orden + ", " + como);
        // Límite, igual que en la versión anterior: con cuenta, la retirada del nombre del banco esconde el gasto en los móviles.
        assert.deepEqual(que === "del banco con cuenta" ? hay.slice(0, 1) : hay, todos("10@20 Horno", que === "del banco con cuenta" ? 1 : 3), orden + ", " + como);
      }
    });

/* LOS DOS CORRIGEN SIN RED COSAS DISTINTAS, gasto a gasto según de dónde vino. Del banco con cuenta, la versión anterior deja
 * en pantalla las dos: se mira la nube y el móvil que corrigió el último. */
for (const que of ["a mano", "del banco sin cuenta", "del banco con cuenta"]) for (const primero of ["A", "B"])
  await test(`gasto ${que}: sin red corrige A y después B, y vuelve antes ${primero}: como entre dos anteriores`, async () => {
    for (const orden of ORDENES) for (const [antes, despues] of [[12, 15], [12, T19], [T19, 15], [T19, D18]]) await comoAntes(async (a, b) => {
      const [fila, gasto] = CARGOS[que], w = mundo(fila), A = w.movil(0, gasto, a), B = w.movil(0, gasto, b); await asienta(w, A, B); A.red = B.red = false;
      await A.corrige(antes); w.nube.t += 10 * MIN; await B.corrige(despues); w.nube.t += 30 * MIN;
      for (const m of primero === "A" ? [A, B] : [B, A]) { await m.vuelve(orden); w.nube.t += 30 * MIN; }
      await asienta(w, A, B); return quedan(w, ...que === "a mano" ? [A, B] : [B]);
    }, orden + " " + JSON.stringify([antes, despues]));
  });
/* A CORRIGE CON EL RELOJ MAL Y B DESPUÉS, SIN RED, habiéndolo visto o no. */
async function conRelojMal(min, orden, a, b, { conRed = true, visto, abierta, ultimo = "B", g = [30, 30], borra } = {}) {
  const w = mundo(), A = w.movil(min * MIN, null, a), B = w.movil(0, null, b); await asienta(w, A, B); B.red = false;
  const deA = async () => { A.red = conRed; await A.corrige(12); if (conRed) await A.estado(); else { w.nube.t += MIN; await A.vuelve(orden); await A.estado(); } };
  if (ultimo === "B") { await deA(); w.nube.t += g[0] * MIN; if (visto) { await Object.assign(B, { red: true }).vuelve("estado,lee,estado"); B.red = false; } }
  await B.corrige(15); if (!abierta) B.cierra();
  w.nube.t += g[1] * MIN; if (ultimo === "A") { await deA(); w.nube.t += g[0] * MIN; }
  await B.vuelve(orden); await asienta(w, A, B);
  if (borra) { A.borra(); await A.estado(); w.nube.t += 5 * MIN; await B.vuelve(orden); await asienta(w, A, B); }
  return acaba(w, A, B);
}
for (const min of [60, -60, 5, 0]) for (const [ultimo, visto] of [["B", false], ["B", true], ["A", false]])
  await test(`A, con el reloj ${min > 0 ? "+" : ""}${min} min, y B sin red${visto ? ", que ya vio lo de A," : ""} corrigen, ${ultimo} el último: como entre dos anteriores`, async () => {
    for (const orden of ORDENES) for (const conRed of [true, false]) for (const abierta of [false, true]) for (const g of [[30, 30], [10, 60], [0.2, 1]])
      await comoAntes((a, b) => conRelojMal(min, orden, a, b, { conRed, visto, abierta, ultimo, g }), [orden, "con red", conRed, "abierta", abierta, g].join(" "));
  });
await test("un gasto corregido por los dos y borrado después no vuelve si entre dos anteriores no volvía", async () => {
  for (const orden of ORDENES) for (const min of [-60, 0, 60]) for (const abierta of [false, true])
    await comoAntes((a, b) => conRelojMal(min, orden, a, b, { abierta, borra: true }), orden + " " + min + " " + abierta);
});
/* LOS DOS SIN RED Y CON POCO ENTRE UNA CORRECCIÓN Y OTRA (Chatin, 25/12/2026): lo que entre dos anteriores salía bien, sale bien. */
async function dosSinRed(aVieja, bVieja, { entre, sin, primero, orden, cierra, hueco = 12, cargo = "a mano" }) {
  const [fila, gasto] = CARGOS[cargo], w = mundo(fila), A = w.movil(0, gasto, aVieja), B = w.movil(0, gasto, bVieja); await asienta(w, A, B); A.red = B.red = false;
  await A.corrige(12); w.nube.t += entre * 1000; await B.corrige(15); if (cierra) { A.cierra(); B.cierra(); }
  w.nube.t += sin * MIN; for (const m of primero === "A" ? [A, B] : [B, A]) { await m.vuelve(orden); w.nube.t += hueco * 1000; }
  await asienta(w, A, B); return acaba(w, A, B).join(" ");
}
// Los casos en que entre dos anteriores quedaba la última en todas partes y así no.
async function peores(casos) {
  const mal = [];
  for (const c of casos) { if (await dosSinRed(true, true, c) !== "15 15 15") continue;
    for (const [a, b] of COMBOS) { const hay = await dosSinRed(a, b, c); if (hay !== "15 15 15") mal.push(`${cual(a)}/${cual(b)} ${JSON.stringify(c)} → ${hay}`); } }
  return mal;
}
for (const [sin, dicho] of [[30, "30 min"], [60, "1 h"], [1440, "24 h"], [10080, "7 días"]])
  await test(`relojes en hora, los dos ${dicho} sin red y corrigiendo con 3, 12, 30 o 60 s: nunca peor que entre dos anteriores`, async () => {
    const casos = [];
    for (const entre of [3, 12, 30, 60]) for (const primero of ["A", "B"]) for (const orden of ORDENES) for (const cierra of [false, true]) for (const hueco of [12, 300]) casos.push({ entre, sin, primero, orden, cierra, hueco });
    const mal = await peores(casos);
    assert.equal(mal.length, 0, `${mal.length} peores de ${casos.length * COMBOS.length}: ${mal[0]}`);
  });
/* CON EL RELOJ A POCOS MINUTOS TAMPOCO (25/12/2026). Se decide comparando las retiradas, con la hora de cada móvil, con el
 * `created_at` de la fila: si la nueva sellara las suyas con otra hora, el móvil anterior se quedaría con la primera corrección. */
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
/* Con la sesión caída la corrección no se queda en la cola: al entrar decide la lectura, por hora, como en la versión anterior.
 * Dos gastos, porque la cola solo prueba el primero y el segundo se quedaba detrás sin que nadie le preguntara. */
for (const ultimo of ["A", "B"])
  await test(`A corrige dos gastos con la sesión caída y B los corrige con ella: manda ${ultimo}, el último`, async () => {
    const otroId = ID.replace(/a/g, "c"), otro = Object.assign({}, base, { id: otroId, merchant: "Kiosco" });
    for (const orden of ORDENES) for (const [a, b] of [...COMBOS, [true, true]]) {
      const w = mundo(), A = w.movil(0, null, a), B = w.movil(0, null, b); w.nube.rows.push(Object.assign({}, w.nube.rows[0], { id: otroId, comercio: "Kiosco" }));
      for (const m of [A, B]) m.s.expenses.push(Object.assign({}, otro));
      await asienta(w, A, B); A.fuera = true;
      const deB = async () => { await B.corrige(15); await B.corrige(15, otroId); await B.estado(); w.nube.t += MIN; };
      if (ultimo === "A") await deB(); await A.corrige(12); await A.corrige(12, otroId); w.nube.t += MIN; if (ultimo === "B") await deB();
      A.fuera = false; await A.vuelve(orden); await asienta(w, A, B);
      const x = ultimo === "A" ? "12+12" : "15+15"; assert.deepEqual([w.nube.rows.map((r) => r.importe).join("+"), A.importe(), B.importe()], [x, x, x], [orden, a, b].join(" "));
    }
  });

/* CADENAS DE CORRECCIONES (25/12/2026). Llevar la hora de corregir dentro de `fecha` hacía que la clave única no chocara (dos
 * filas del mismo gasto) y, con los relojes a unos minutos, que el gasto desapareciera de los dos móviles. */
const dia = (f) => String(f).slice(5, 10);
const deTodos = (w, ...moviles) => [w.nube.rows.map((r) => `${Number(r.importe)}@${dia(r.fecha)} ${r.comercio}`).sort().join("+") || "nada", ...moviles.map((m) => m.vistos().map((e) => `${e.amount}@${dia(e.date)} ${e.merchant}`).sort().join("+") || "nada")];
// Cadenas de dos a cuatro correcciones con los relojes a ±5 min: la misma semilla da siempre la misma.
function cadena(s) {
  let x = (s * 2654435761 + 12345) >>> 0; const rnd = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }, de = (a) => a[Math.floor(rnd() * a.length)];
  for (let k = 0; k < 9; k++) rnd();
  const D = [-5, -2, -0.5, 0, 0.5, 2, 5], V = ["estado,sube,lee", "lee,estado,sube", "sube,lee,estado"], a = de(D), b = de(D), ops = [], n = 2 + Math.floor(rnd() * 3);
  for (let k = 0; k < n; k++) { if (k === n - 1) rnd(); ops.push({ q: de(["A", "B"]), v: de([{ amount: 10 }, { amount: 12 }, { amount: 15 }, { date: "2026-12-19T00:00:00.000Z" }, { date: "2026-12-20T09:00:00.000Z" }]), red: rnd() < 0.4, g: de([0.2, 1, 10]), cierra: rnd() < 0.3, vuelve: rnd() < 0.4, ord: de(V) }); }
  return { a, b, ops, primero: de(["A", "B"]), sin: de([1, 30, 1440]), orden: de(V) };
}
/* LA CORRECCIÓN SE ESCRIBE Y LA RESPUESTA SE PIERDE (25/12/2026). La cola se paraba ahí: la de detrás no subía y, si la app se
 * cerraba, el otro móvil se quedaba sin el gasto. Y si mientras tanto otro lo devolvía a su valor, al volver se lo cambiaba otra vez. */
for (const [detras, espera] of [[{ merchant: "Horno" }, "12@20 Horno"], [{ amount: 15 }, "15@20 Panaderia"], [{ amount: 10 }, "10@20 Panaderia"], [T19, "12@19 Panaderia"]])
  await test(`se pierde la respuesta de una corrección con otra detrás (${espera}) y se cierra la app: llega la última`, async () => {
    for (const orden of ORDENES) {
      const hay = await comoAntes(async (a, b) => {
        const w = mundo(), A = w.movil(0, null, a), B = w.movil(0, null, b); await asienta(w, A, B);
        A.red = false; await A.corrige(12); w.nube.t += 10 * MIN; A.red = true; A.pierde = "una"; await A.corrige(detras); A.cierra();
        w.nube.t += 10 * MIN; await B.vuelve(orden); await A.vuelve(orden); await asienta(w, A, B); return quedan(w, A, B);
      }, orden);
      assert.deepEqual(hay, todos(espera, 3), orden);
    }
  });
for (const [que, ida, vuelta] of [["importe", { amount: 12 }, { amount: 10 }], ["día", T19, { date: base.date }]])
  await test(`A corrige el ${que}, se pierde la respuesta y se queda sin red; B lo devuelve a como estaba: manda B`, async () => {
    for (const orden of ORDENES) {
      const hay = await comoAntes(async (a, b) => {
        const w = mundo(), A = w.movil(0, null, a), B = w.movil(0, null, b); await asienta(w, A, B);
        A.pierde = "y cae"; await A.corrige(ida); await A.estado(); w.nube.t += 10 * MIN; await B.vuelve(); w.nube.t += MIN; await B.corrige(vuelta); await B.estado();
        w.nube.t += 10 * MIN; await A.vuelve(orden); await asienta(w, A, B); return quedan(w, A, B);
      }, orden);
      // Límite, igual que en la versión anterior: algún móvil puede no enseñarlo, o enseñar también lo de A.
      assert.equal(hay[0], "10@20 Panaderia", orden);
    }
  });

// Un móvil le cambia el nombre, casi siempre sin red y reabriendo la app antes de que suba, y él mismo corrige después; a veces, otra más en cualquiera de los dos.
function cadenaNombre(s) {
  let x = (s * 2654435761 + 54321) >>> 0; const rnd = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }, de = (a) => a[Math.floor(rnd() * a.length)];
  for (let k = 0; k < 9; k++) rnd();
  const D = rnd() < 0.5 ? [0] : [-5, -2, 0, 2, 5], V = ["estado,sube,lee", "lee,estado,sube", "sube,lee,estado"], a = de(D), b = de(D), q = de(["A", "B"]), otro = q === "A" ? "B" : "A", cambio = de([{ amount: 12 }, T19]);
  const op = (quien, v, red, cierra) => ({ q: quien, v, red: rnd() < red, g: de([0.2, 1, 10, 60]), cierra: rnd() < cierra, vuelve: rnd() < 0.2, ord: de(V) });
  const ops = [op(q, Object.assign({ merchant: de(["Horno", "Tahona"]) }, rnd() < 0.8 ? cambio : {}), 0.15, 0.75), op(q, de([cambio.date ? { date: base.date } : { amount: 10 }, cambio.date ? { date: base.date } : { amount: 10 }, { amount: 15 }, { merchant: "Panaderia" }]), 0.5, 0.4)];
  if (rnd() < 0.5) ops.push(op(de([q, otro]), de([{ amount: 10 }, { amount: 12 }, { date: base.date }, { merchant: "Panaderia" }, { merchant: "Horno", amount: 12 }]), 0.6, 0.4));
  return { a, b, ops, cargo: de(Object.keys(CARGOS)), caduca: rnd() < 0.3, primero: de(["A", "B"]), sin: de([1, 30, 1440]), orden: de(V), pierde: rnd() < 0.3 && de(["una", "y cae"]) };
}
async function correCadena([va, vb], c) {
  const [fila, gasto] = CARGOS[c.cargo || "a mano"], w = mundo(fila), M = { A: w.movil(c.a * MIN, gasto, va), B: w.movil(c.b * MIN, gasto, vb) }; M.A.caduca = M.B.caduca = !!c.caduca; M[c.ops[0].q].pierde = c.pierde; await asienta(w, M.A, M.B); let debe = null;
  for (const o of c.ops) {
    const m = M[o.q]; w.nube.t += o.g * MIN; if (o.vuelve) await m.vuelve(o.ord); m.red = o.red;
    const e = m.gasto(); if (!e || Object.keys(o.v).every((k) => String(e[k]) === String(o.v[k]))) continue;
    await m.corrige(o.v); if (m.red) await m.estado(); const h = m.gasto(); debe = `${h.amount}@${dia(h.date)} ${h.merchant}`; if (o.cierra) m.cierra();
  }
  w.nube.t += c.sin * MIN; for (const m of c.primero === "A" ? [M.A, M.B] : [M.B, M.A]) { await m.vuelve(c.orden); w.nube.t += 12000; }
  await asienta(w, M.A, M.B); const hay = deTodos(w, M.A, M.B); return { hay, debe, bien: debe === null || hay.every((y) => y === debe), nada: debe !== null && hay.includes("nada") };
}
const CIENTOVEINTE = Array.from({ length: 120 }, (_, i) => i);
for (const [que, semillas, genera] of [["las que hacían desaparecer el gasto", [1981, 5903], cadena], ["las que lo dejaban peor", [4573, 4504, 8, 714, 2048, 2453, 4153, 4770, 5128], cadena], ["otras 120", CIENTOVEINTE, cadena], ["120 que además lo renombran y reabren la app antes de que suba", CIENTOVEINTE, cadenaNombre]])
  await test(`correcciones al azar con los relojes a ±5 min, ${que}: nunca peor que entre dos anteriores`, async () => {
    const mal = [];
    for (const s of semillas) {
      const antes = await correCadena([true, true], genera(s));
      for (const x of COMBOS) { const r = await correCadena(x, genera(s)); if ((antes.bien && !r.bien) || (r.nada && !antes.nada)) mal.push(`${s} ${quienes(x)}: ${antes.hay.join(" | ")} → ${r.hay.join(" | ")}`); }
    }
    assert.equal(mal.length, 0, `${mal.length}: ${mal.join("; ")}`);
  });
/* Corregir y volver a como estaba deja la fila como nació: el mismo apunte que vuelve a entrar, por la puerta que sea y desde un
 * móvil con otra versión, choca con ella en la clave única. */
const PUERTAS = { "a mano": ["manual", (c, e) => c.addExpense(e, "owner")], "del histórico": ["ob-hist", (c, e) => c.addExpensesBatch([e])], "de un CSV": ["import", (c, e) => c.addExpensesBatch([e])], "de un aviso": ["macrodroid", (c, e) => c.addExpense(e, "owner")] };
for (const [que, ida, vuelta] of [["el importe", { amount: 12 }, { amount: 10 }], ["el día", { date: "2026-12-19T00:00:00.000Z" }, { date: base.date }], ["el nombre", { merchant: "Horno" }, { merchant: "Panaderia" }]])
  await test(`${que} corregido y devuelto a como estaba: la fila queda igual y el mismo apunte no entra dos veces`, async () => {
    for (const [puerta, [source, entra]] of Object.entries(PUERTAS)) for (const x of COMBOS) {
      const mas = source === "ob-hist" ? { source, ent: "caixa" } : { source }, w = mundo({ source: source === "ob-hist" ? "ob-hist:caixa" : source }), A = w.movil(0, mas, x[0]), B = w.movil(0, mas, x[1]); await asienta(w, A, B);
      await A.corrige(ida); await A.estado(); w.nube.t += 10 * MIN; await A.corrige(vuelta); await asienta(w, A, B);
      assert.equal(micros(w.nube.rows[0].fecha), micros(base.date), `${puerta} ${quienes(x)}: ${w.nube.rows[0].fecha}`);
      await entra(B.g.cloud, Object.assign({}, base, mas, { id: ID.replace(/a/g, "c") })); await asienta(w, A, B);
      assert.deepEqual(deTodos(w, A, B), Array(3).fill("10@12-20 Panaderia"), `${puerta} ${quienes(x)}`);
    }
  });
await test("dos móviles corrigen a la vez hacia el mismo valor: queda uno, con ese valor", async () => {
  for (const x of COMBOS) for (const v of [{ amount: 12 }, { date: "2026-12-19T00:00:00.000Z" }]) for (const orden of ORDENES) {
    const w = mundo(), A = w.movil(0, null, x[0]), B = w.movil(0, null, x[1]); await asienta(w, A, B); A.red = B.red = false;
    await Promise.all([A.corrige(v), B.corrige(v)]); w.nube.t += MIN; await A.vuelve(orden); await B.vuelve(orden); await asienta(w, A, B);
    const n = v.amount ? "12@12-20 Panaderia" : "10@12-19 Panaderia"; assert.deepEqual(deTodos(w, A, B), [n, n, n], quienes(x) + " " + orden);
  }
});

/* A BORRA UN GASTO QUE EL OTRO MÓVIL HABÍA CAMBIADO (26/12/2026). A tiene sin subir una corrección, B cambia el gasto y lo sube, y
 * A lo borra viendo la suya: la de B le vuelve a salir. Ya era así, y se queda: retirarla obligaba a leer la tabla antes de borrar,
 * y entre la lectura y el borrado se llevaba correcciones que A no había visto. */
const DESPUES = { "a mano": [{ amount: 15 }, { merchant: "Horno" }], "del banco sin cuenta": [{ merchant: "Tahona" }, { merchant: "Horno" }] };
const COMBOS4 = [...COMBOS, [true, true]];
for (const que of Object.keys(DESPUES)) for (const primero of ["A", "B"])
  await test(`gasto ${que}: A lo borra con una corrección sin subir y ${primero} había corregido antes: como entre dos anteriores`, async () => {
    const [deA, deB] = DESPUES[que], [fila, gasto] = CARGOS[que];
    for (const orden of ORDENES) for (const min of [-5, 0, 5]) for (const sin of [1, 1440]) await comoAntes(async (va, vb) => {
      const w = mundo(fila), A = w.movil(min * MIN, gasto, va), B = w.movil(0, gasto, vb); await asienta(w, A, B);
      const a = async () => { A.red = false; await A.corrige(deA); }, b = async () => { await B.corrige(deB); await B.estado(); };
      if (primero === "A") { await a(); w.nube.t += 3000; await b(); w.nube.t += 10 * MIN; } else { await b(); w.nube.t += 3000; await a(); w.nube.t += 3000; }
      A.red = true; await A.quita(); await A.estado(); const ve = [A.vistos().length];
      w.nube.t += sin * MIN; await A.vuelve(orden); ve.push(A.vistos().length);
      w.nube.t += 5 * MIN; await B.vuelve(orden); await asienta(w, A, B); return ve.concat(deTodos(w, A, B));
    }, [orden, min, sin].join(" "));
  });
/* A BORRA Y B LO CORRIGE DESPUÉS (Chatin, 26/12/2026): la corrección es posterior y se queda, tarde lo que tarde A en volver, aunque
 * cierre la app entre medias o el borrado siga de camino. */
for (const [que, v, sale] of [["el importe y el nombre", { amount: 12, merchant: "Horno" }, "12@12-20 Horno"], ["el día", T19, "10@12-19 Panaderia"]])
  await test(`A borra sin red, B le corrige después ${que} y A vuelve a los 0, 1, 4 o 6 s: queda la corrección`, async () => {
    for (const x of COMBOS4) for (const s of [0, 1, 4, 6]) for (const min of [-5, 0, 5]) for (const cierra of [false, true]) for (const orden of ORDENES) {
      const w = mundo(), A = w.movil(min * MIN, null, x[0]), B = w.movil(0, null, x[1]); await asienta(w, A, B);
      A.red = false; await A.quita(); await B.corrige(v); await B.estado(); w.nube.t += s * 1000; if (cierra) A.cierra();
      A.red = true; await A.borrados(); await A.vuelve(orden); await asienta(w, A, B);
      assert.deepEqual(deTodos(w, A, B), Array(3).fill(sale), [quienes(x), s + " s", min + " min", cierra ? "cierra" : "", orden].join(" "));
    }
  });
await test("A borra y, con el borrado de camino a la nube, B lo corrige: queda la corrección", async () => {
  for (const x of COMBOS4) for (const orden of ORDENES) {
    const w = mundo(), A = w.movil(0, null, x[0]), B = w.movil(0, null, x[1]); await asienta(w, A, B);
    const borra = A.g.cloud.deleteExpense; let corregido = 0;
    A.g.cloud.deleteExpense = async (...a) => { if (!corregido++) { w.nube.t += 3000; await B.corrige({ amount: 12 }); await B.estado(); } return borra(...a); };
    await A.quita(); A.g.cloud.deleteExpense = borra; assert.equal(corregido, 1); await A.vuelve(orden); await asienta(w, A, B);
    assert.deepEqual(deTodos(w, A, B), Array(3).fill("12@12-20 Panaderia"), quienes(x) + " " + orden);
  }
});
/* UNA CORRECCIÓN SUELTA QUE NO LLEGA Y EL GASTO SE BORRA SIN RED (26/12/2026). Repetirla en el acto la dejaba en la nube el tiempo justo
 * para que A la leyera; borrada ya la fila, A la daba de alta otra vez al volver y se quedaba ahí sin que ningún móvil la enseñara. */
await test("B corrige y la petición se pierde, B lo borra sin red y A vuelve leyendo antes la tabla que lo borrado: no queda en ningún sitio", async () => {
  for (const x of COMBOS4) for (const v of [{ amount: 15 }, { merchant: "Horno" }, T19]) for (const orden of ["lee,estado,sube", "sube,lee,estado"]) for (const cierra of [false, true]) {
    const w = mundo(), A = w.movil(0, null, x[0]), B = w.movil(0, null, x[1]); await asienta(w, A, B);
    B.pierde = "antes"; await B.corrige(v); await B.estado(); w.nube.t += MIN / 3; await A.vuelve("sube,estado,lee");
    w.nube.t += 20 * MIN; B.red = false; await B.quita(); if (cierra) B.cierra();
    w.nube.t += 30 * MIN; B.red = true; await B.borrados(); await B.vuelve(orden); w.nube.t += 12000; await A.vuelve(orden); await asienta(w, A, B);
    assert.deepEqual(deTodos(w, A, B), Array(3).fill("nada"), [quienes(x), JSON.stringify(v), orden, cierra ? "cierra" : ""].join(" "));
  }
});
/* CORRECCIÓN DE UN CARGO DEL BANCO QUE ESPERA EN LA COLA (26/12/2026). A cambia el nombre sin red, B cambia el día y A, al volver, lee antes de
 * subir: A ya enseña lo de B. Subir después lo suyo dejaba en la nube un día y en los dos móviles otro, para siempre. */
await test("cargo del banco: A renombra sin red, B cambia el día y A vuelve leyendo antes de subir: la nube y los dos móviles acaban con el mismo día", async () => {
  for (const que of ["del banco sin cuenta", "del banco con cuenta"]) for (const x of [[false, false], [false, true]]) for (const orden of ["lee,estado,sube", "estado,lee,sube"]) {
    const [fila, gasto] = CARGOS[que], w = mundo(fila), A = w.movil(0, gasto, x[0]), B = w.movil(0, gasto, x[1]); await asienta(w, A, B);
    A.red = false; await A.corrige({ merchant: "Bar" }); w.nube.t += 20 * MIN; await B.corrige(T19); await B.estado(); w.nube.t += 20 * MIN;
    await A.vuelve(orden); w.nube.t += 12000; await B.vuelve(orden); await asienta(w, A, B);
    const hay = deTodos(w, A, B); assert.equal(new Set(hay).size, 1, [que, quienes(x), orden, hay.join(" | ")].join(" ")); assert.notEqual(hay[0], "nada");
  }
});
await test("borrar y deshacer enseguida: el gasto que otro móvil había cambiado vuelve a los dos", async () => {
  for (const x of COMBOS4) for (const orden of ORDENES) {
    const w = mundo(), A = w.movil(0, null, x[0]), B = w.movil(0, null, x[1]); await asienta(w, A, B);
    A.red = false; await A.corrige(15); w.nube.t += 3000; await B.corrige({ merchant: "Horno" }); await B.estado(); w.nube.t += MIN;
    A.red = true; await A.quita(); w.nube.t += 3000; await A.deshace(); await A.vuelve(orden); await asienta(w, A, B);
    const hay = deTodos(w, A, B); assert.ok(!hay.includes("nada"), [quienes(x), orden, hay.join(" | ")].join(" "));
  }
});
/* LA VENTANA DE LA RESPUESTA PERDIDA (26/12/2026). Se escribe la corrección, la respuesta se pierde y A, con el reloj atrasado,
 * reabre y la vuelve a corregir: su hora sale anterior a la que la nube le puso a lo suyo, que pasa por ser de otro. La versión
 * anterior falla en los mismos casos. Recordar la versión leída los arreglaba, pero sacaba dos gastos donde antes salía uno. */
const ATRASOS = [100, 500, 2000, 10000, 30000, 60000, 120000, 300000], ESPERAS = [-200, -100, 0, 1, 200];
for (const que of ["a mano", "del banco sin cuenta"])
  await test(`gasto ${que}: respuesta perdida y otra corrección al reabrir con el reloj de 0,1 s a 5 min atrasado: como entre dos anteriores`, async () => {
    const [fila, gasto] = CARGOS[que];
    for (const atraso of ATRASOS) for (const mas of ESPERAS) for (const orden of ORDENES) await comoAntes(async (a, b) => {
      const w = mundo(fila), A = w.movil(-atraso, gasto, a), B = w.movil(0, gasto, b); await asienta(w, A, B);
      A.red = false; await A.corrige({ merchant: "Tahona", amount: 12 }); A.cierra(); w.nube.t += 60 * MIN; A.pierde = "una"; await A.vuelve(orden);
      const nacio = Date.parse(w.nube.rows[0].created_at); w.nube.t = Math.max(w.nube.t, nacio + atraso + mas); A.red = false; await A.corrige({ amount: 10 }); A.cierra();
      w.nube.t += 60 * MIN; await A.vuelve(orden); w.nube.t += 2000; await B.vuelve(orden); await asienta(w, A, B); return deTodos(w, A, B);
    }, [atraso, mas, orden].join(" "));
  });
await test("la lectura sube una corrección pendiente y la petición se pierde: se comprueba en el acto y llega ya", async () => {
  for (const orden of ORDENES) for (const pierde of ["antes", "una"]) {
    const w = mundo(), A = w.movil(0); await asienta(w, A); A.red = false; await A.corrige(15); A.cierra(); w.nube.t += MIN; A.pierde = pierde; await A.vuelve(orden);
    assert.deepEqual(deTodos(w, A), Array(2).fill("15@12-20 Panaderia"), orden + " " + pierde);
  }
});
await test("y al revés: una corrección antigua, con el reloj atrasado, no pisa la posterior del otro móvil", async () => {
  for (const atraso of [0, 2000, 60000, 300000]) for (const mas of [500, 5000, 60000]) for (const orden of ORDENES) await comoAntes(async (a, b) => {
    const w = mundo(), A = w.movil(-atraso, null, a), B = w.movil(-atraso, null, b); await asienta(w, A, B);
    A.red = false; await A.corrige(12); A.cierra(); w.nube.t += mas; await B.corrige(15); await B.estado(); w.nube.t += 60 * MIN; await A.vuelve(orden); await asienta(w, A, B); return acaba(w, A, B);
  }, [atraso, mas, orden].join(" "));
});

/* AL AZAR, CASO A CASO: borrados detrás de una corrección sin subir y relojes atrasados con la respuesta perdida, con Deshacer.
 * También donde dos anteriores ya fallan: ningún móvil puede enseñar de más, o de menos, donde allí acertaba. */
function borrado(s) {
  let x = (s * 2654435761 + 977) >>> 0; const rnd = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }, de = (a) => a[Math.floor(rnd() * a.length)];
  for (let k = 0; k < 9; k++) rnd();
  const D = rnd() < 0.5 ? [0] : [-300, -60, -5, -1, 1, 60, 300], cargo = de(["a mano", "del banco sin cuenta"]), q = de(["A", "B"]), otro = q === "A" ? "B" : "A";
  const V = cargo === "a mano" ? [{ amount: 15 }, { amount: 12 }, { merchant: "Horno" }, T19, { amount: 12, merchant: "Horno" }] : [{ merchant: "Horno" }, { merchant: "Tahona" }, T19, Object.assign({ merchant: "Horno" }, T19)];
  const op = (quien, que, red) => ({ q: quien, que, v: de(V), red: rnd() < red, g: de([0.02, 0.05, 0.3, 2, 20, 90]), cierra: rnd() < 0.3, vuelve: rnd() < 0.3, ord: de(ORDENES), pierde: que === "corrige" && rnd() < 0.3 && de(["una", "y cae"]) });
  const ops = [op(q, "corrige", 0.2), op(otro, "corrige", 0.8)]; if (rnd() < 0.4) ops.push(op(q, "corrige", 0.4));
  if (rnd() < 0.8) ops.push(op(de([q, q, otro]), "borra", 0.7)); if (rnd() < 0.2) ops.push(op(ops[ops.length - 1].q, "deshace", 1));
  return { a: de(D), b: de(D), cargo, ops, primero: de(["A", "B"]), sin: de([1, 30, 1440]), orden: de(ORDENES) };
}
async function correBorrado([va, vb], c) {
  const [fila, gasto] = CARGOS[c.cargo], w = mundo(fila), M = { A: w.movil(c.a * 1000, gasto, va), B: w.movil(c.b * 1000, gasto, vb) }, hizo = []; await asienta(w, M.A, M.B); let debe = "10@12-20 Panaderia";
  for (const o of c.ops) {
    const m = M[o.q], ve = () => m.vistos().find((e) => e.id === ID), nom = (e) => `${e.amount}@${dia(e.date)} ${e.merchant}`; w.nube.t += o.g * MIN; if (o.vuelve) await m.vuelve(o.ord); m.red = o.red;
    if (o.que === "deshace") { if (!m.quitado || m.gasto()) continue; debe = nom(m.quitado.e); await m.deshace(); }
    else if (!ve()) continue;
    else if (o.que === "borra") { await m.quita(); debe = "nada"; }
    else { const e = ve(); if (Object.keys(o.v).every((k) => String(e[k]) === String(o.v[k]))) continue; m.pierde = o.pierde; await m.corrige(o.v); m.pierde = null; debe = nom(m.gasto()); }
    hizo.push(o.q + o.que); if (m.red) await m.estado(); if (o.cierra) { m.cierra(); m.quitado = null; }
  }
  w.nube.t += c.sin * MIN; for (const m of c.primero === "A" ? [M.A, M.B] : [M.B, M.A]) { await m.vuelve(c.orden); await m.borrados(); w.nube.t += 12000; }
  await asienta(w, M.A, M.B); return { hay: deTodos(w, M.A, M.B), debe, hizo: hizo.join() };
}
await test("borrados y respuestas perdidas al azar, 400: ningún móvil enseña de más ni de menos donde entre dos anteriores acertaba", async () => {
  const mal = [], nota = (hay, debe) => hay === debe ? 3 : hay === "nada" ? 0 : debe === "nada" ? 2 - hay.split("+").length : hay.includes("+") ? 1 : 2; let casos = 0;
  for (let s = 0; s < 400; s++) {
    const c = borrado(s), antes = await correBorrado([true, true], c);
    for (const x of COMBOS) { const r = await correBorrado(x, c); if (r.hizo !== antes.hizo) continue; casos++; if ([1, 2].some((i) => nota(r.hay[i], r.debe) < nota(antes.hay[i], antes.debe))) mal.push(`${s} ${quienes(x)} debe ${antes.debe}: ${antes.hay.join(" | ")} → ${r.hay.join(" | ")}`); }
  }
  assert.ok(casos > 900, casos + " comparados"); assert.equal(mal.length, 0, `${mal.length} de ${casos}: ${mal.slice(0, 5).join("; ")}`);
});

console.log(`\n${total} bien, ${fallos} mal`); process.exitCode = fallos ? 1 : 0;
