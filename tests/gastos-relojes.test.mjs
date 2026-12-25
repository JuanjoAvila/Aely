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

function mundo(filaMas) {
  const nube = { t: T0 + 60 * MIN, rows: [enTabla(base, filaMas)], estado: { deleted: [], deletedAt: {}, _savedAt: T0 } };
  const iso = () => new Date(nube.t).toISOString();
  function movil(desfase, gastoMas) {
    const m = { desfase, red: true, ctx: null, cola: { pend: [], fin: Promise.resolve() } };
    const caido = { data: null, error: { message: "TypeError: Failed to fetch" } };
    const sb = { auth: { getSession: async () => ({ data: { session: { user: { id: "owner" }, expires_at: 9e12 } }, error: null }), onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; } },
      from(tabla) {
        const f = []; let op = "select", body = null;
        const casa = (r) => f.every(([k, v]) => v === null ? r[k] == null : k === "fecha" ? Date.parse(r[k]) === Date.parse(v) : k === "importe" ? Number(r[k]) === Number(v) : String(r[k]) === String(v));
        const ocupa = (x, yo) => nube.rows.some((r) => r !== yo && Date.parse(r.fecha) === Date.parse(x.fecha) && Number(r.importe) === Number(x.importe) && r.comercio === x.comercio);
        const q = { select: () => q, in: () => q, update(b) { op = "update"; body = b; return q; }, delete() { op = "delete"; return q; }, upsert(b) { op = "upsert"; body = b; return q; }, insert(b) { op = "upsert"; body = b; return q; },
          eq(k, v) { f.push([k, v]); return q; }, is(k, v) { f.push([k, v]); return q; },
          then(ok, no) { return Promise.resolve().then(() => {
            if (!m.red) return copy(caido);
            if (tabla !== "expenses") return { data: [], error: null };
            const hit = nube.rows.filter(casa);
            if (op === "delete") nube.rows = nube.rows.filter((r) => !hit.includes(r));
            if (op === "update") { if (hit.some((r) => ocupa(Object.assign({}, r, body), r))) return { data: null, error: { code: "23505", message: "duplicate key" } }; hit.forEach((r) => Object.assign(r, copy(body))); }
            if (op === "upsert") { const out = []; for (const n of [].concat(body)) { if (ocupa(n)) continue; if (nube.rows.some((r) => r.id === n.id)) return { data: null, error: { code: "23505", message: "duplicate key" } }; const r = Object.assign({ created_at: iso() }, copy(n)); nube.rows.push(r); out.push(r); } return { data: copy(out), error: null }; }
            return { data: copy(hit), error: null };
          }).then(ok, no); } };
        return q;
      } };
    const ctx = createLogicSandbox(); ctx.window.supabase = { createClient: () => sb };
    ctx.hora = () => nube.t + m.desfase;
    ctx.fetch = async () => { if (!m.red) throw new TypeError("Failed to fetch"); const ida = m.ida || 200; nube.t += ida; return m.respuesta = { ok: true, headers: { get: (k) => String(k).toLowerCase() === "date" && !m.sinHora ? new Date(nube.t - ida / 2).toUTCString() : null } }; };
    ctx.window.fetch = ctx.fetch;
    delete ctx.Date; const c = vm.createContext(ctx);
    vm.runInContext("{const D=Date;globalThis.Date=class extends D{constructor(...a){if(a.length)super(...a);else super(hora());}static now(){return hora();}};}", c);
    guion.runInContext(c); m.ctx = c;
    const g = m.g = vm.runInContext("cloud.enabled=()=>true;CONFIG.SUPABASE_URL='" + URL_NUBE + "';({cloud,mcDatosFetch,store,lapidasAlEditar,lapidaPon,expenseDeletionKey,expenseDeletedSet,expenseIsTombstoned,subeEdicionesDeGasto,versionesDeGasto,aplicaVersiones,subeVersion,lapidasUnion,expensesFromRows,expenseIdentityScopes,keepCategoryChoices,mergeExpensesFromCloud,gastoCorregido:typeof gastoCorregido==='function'?gastoCorregido:null,relojDesvio:typeof relojDesvio==='function'?relojDesvio:null,horaNube:typeof horaNube==='function'?horaNube:null,reabre:()=>{if(typeof _relojDesvio!=='undefined')_relojDesvio=null;},notaConfirmada:typeof notaConfirmada==='function'?notaConfirmada:null})", c);
    m.s = { expenses: [Object.assign({}, base, gastoMas)], deleted: [], deletedAt: {}, _historyOwner: "owner", _savedAt: T0 };
    const set = (x) => { m.s = Object.assign({}, m.s, x, { _savedAt: ctx.hora() }); };
    m.gasto = () => m.s.expenses.find((e) => e.id === ID);
    m.pon = (campos) => set({ expenses: m.s.expenses.map((e) => e.id === ID ? Object.assign({}, e, campos) : e) });
    const subida = (e) => { if (g.notaConfirmada) m.s = g.notaConfirmada(m.s, e); };
    // Lo que hace `saveEdit` en Gastos: la clave vieja se retira y la corrección entra en la cola.
    m.corrige = (campos) => {
      const orig = m.gasto(); let upd = Object.assign({}, orig, typeof campos === "number" ? { amount: campos } : campos);
      if (g.gastoCorregido) upd = g.gastoCorregido(m.s, orig, upd);
      set(Object.assign({ expenses: m.s.expenses.map((e) => e.id === ID ? upd : e) }, g.lapidasAlEditar(m.s, g.expenseDeletionKey(orig), g.expenseDeletionKey(upd), upd.corregidoAt)));
      m.cola.pend.push({ orig, upd, owner: "owner", vivo: () => m.gasto(), subida });
      return m.sube();
    };
    m.nota = (texto) => m.pon({ note: texto, noteEdited: true, noteEditAt: ctx.hora(), notePending: true });
    m.sube = () => g.subeEdicionesDeGasto(m.cola);
    // El estado (con las lápidas) y la tabla se leen por separado, y pueden llegar en los dos órdenes.
    m.estado = async () => { if (!m.red) return; set(g.lapidasUnion(m.s, nube.estado)); nube.estado = copy({ deleted: m.s.deleted, deletedAt: m.s.deletedAt || {}, _savedAt: m.s._savedAt }); };
    m.lee = async () => {
      if (!m.red) return;
      await g.mcDatosFetch(URL_NUBE + "/rest/v1/expenses?select=*", {}); await new Promise((r) => setTimeout(r, 0));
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

const pide = async (m, url) => { const r = await m.g.mcDatosFetch(url || URL_NUBE + "/rest/v1/expenses", {}); await new Promise((ok) => setTimeout(ok, 0)); return r; };
await test("el desvío se mide, vale sin red y tras cerrar, y la respuesta no se toca", async () => {
  for (const min of [-60, -5, 5, 60]) {
    const w = mundo(), m = w.movil(min * MIN), r = await pide(m); assert.equal(r, m.respuesta);
    assert.ok(Math.abs(m.g.horaNube() - w.nube.t) < 1500, `${min} min: ${m.g.horaNube() - w.nube.t} ms`);
    m.red = false; await assert.rejects(pide(m)); m.g.reabre(); w.nube.t += 300 * MIN; assert.ok(Math.abs(m.g.horaNube() - w.nube.t) < 1500);
  }
});
await test("sin cabecera, con una respuesta lenta, de otra dirección o con el reloj en hora no cambia nada", async () => {
  for (const [mas, url, desfase] of [[{ sinHora: true }, null, 5], [{ ida: 4000 }, null, 5], [{}, "https://otra.example/rest/v1/x", 5], [{}, URL_NUBE + "/functions/v1/prices", 5], [{}, null, 0]]) {
    const w = mundo(), m = Object.assign(w.movil(desfase * MIN), mas); await pide(m, url);
    assert.equal(m.g.relojDesvio(), 0, JSON.stringify([mas, url])); assert.equal(m.g.horaNube(), w.nube.t + desfase * MIN);
  }
});

console.log(`\n${total} bien, ${fallos} mal`); process.exitCode = fallos ? 1 : 0;
