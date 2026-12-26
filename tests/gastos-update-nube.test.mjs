/* CAMBIAR EL IMPORTE O EL DÍA DE UN GASTO: UN SOLO UPDATE POR ID (25/12/2026). Un caso por regla del encargo.
 * La nube es un doble en memoria que aplica los filtros de PostgREST y la clave única (user_id, fecha,
 * importe, comercio), y apunta cada escritura para comprobar que nunca hay DELETE ni alta al corregir. */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createLogicSandbox, extractPureLogicSource } from "../scripts/load-pure-logic.mjs";

const root = new URL("../", import.meta.url), read = (p) => fs.readFileSync(new URL(p, root), "utf8");
const js = JSON.parse(read("src/build-order.json")).map((f) => read("src/modules/" + f)).join("\n");
const source = extractPureLogicSource(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->", () => js));
const ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", OTRO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const copy = (x) => JSON.parse(JSON.stringify(x));
let total = 0, fallos = 0;
async function test(name, fn) { try { await fn(); total++; console.log("✓ " + name); } catch (e) { fallos++; console.log("✗ " + name + "\n  " + (e && e.stack || e)); } }

const orig = { id: ID, date: "2026-12-20T09:00:00.000Z", amount: 10, merchant: "Panaderia", category: "super", source: "manual", note: "Pan de masa madre", noteEdited: true };
const upd = Object.assign({}, orig, { amount: 12 });
const fila = (e, mas) => Object.assign({ id: e.id, user_id: "owner", fecha: e.date, importe: e.amount, comercio: e.merchant, cat: e.category, source: "manual",
  no_card: false, nota: "Pan de masa madre", nota_edit: true, ob_name: null, ingest_event_id: null, created_at: "2026-12-20T09:00:01.000Z" }, mas);

function nube(options = {}) {
  const rows = copy(options.rows || [fila(orig)]), log = [];
  const state = { session: { user: { id: "owner" }, expires_at: 9e9 }, authCalls: 0 };
  const sb = { auth: { getSession: async () => {
    state.authCalls++; if (options.switchAt === state.authCalls) state.session = { user: { id: "other" }, expires_at: 9e9 };
    return { data: { session: options.noSession ? null : state.session }, error: null };
  }, onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; } }, from(table) {
    const filters = []; let op = "select", patch = null, body = null;
    const casa = (r) => filters.every(([k, v, tipo]) => tipo === "is" ? r[k] == null : String(r[k]) === String(v) || (k === "fecha" && Date.parse(r[k]) === Date.parse(v)) || (k === "importe" && Number(r[k]) === Number(v)));
    const q = { select() { return q; }, update(p) { op = "update"; patch = p; return q; }, delete() { op = "delete"; return q; },
      upsert(b) { op = "upsert"; body = b; return q; }, insert(b) { op = "insert"; body = b; return q; },
      eq(k, v) { filters.push([k, v]); return q; }, is(k, v) { filters.push([k, v, "is"]); return q; }, in() { return q; },
      then(ok, no) { return Promise.resolve().then(() => {
        if (table !== "expenses") return { data: [], error: null };
        if (op === "select") return { data: copy(rows.filter(casa)), error: null };
        if (op === "update") {
          if (options.antes) options.antes(rows);
          const hit = rows.filter(casa);
          log.push({ op, patch: copy(patch), filtros: copy(filters) });
          if (options.rechazo) return { data: null, error: { code: options.rechazo, message: "rechazado" } };
          if (options.red) return { data: null, error: { message: "TypeError: Failed to fetch" } };
          const choca = hit.some((r) => rows.some((o) => o !== r && o.user_id === r.user_id && Date.parse(o.fecha) === Date.parse(patch.fecha ?? r.fecha) && Number(o.importe) === Number(patch.importe ?? r.importe) && o.comercio === (patch.comercio ?? r.comercio)));
          if (choca) return { data: null, error: { code: "23505", message: "duplicate key value violates unique constraint \"expenses_dedup_idx\"" } };
          hit.forEach((r) => Object.assign(r, patch, patch.created_at === "now" ? { created_at: new Date().toISOString() } : {})); // Postgres lee "now" como su hora
          if (options.pierdeRespuesta) { options.pierdeRespuesta = false; return { data: null, error: { message: "TypeError: Failed to fetch" } }; }
          return { data: copy(hit).map((r) => ({ id: r.id, fecha: r.fecha, importe: r.importe, comercio: r.comercio })), error: null };
        }
        if (op === "delete") { log.push({ op }); const hit = rows.filter(casa); hit.forEach((r) => rows.splice(rows.indexOf(r), 1)); return { data: copy(hit), error: null }; }
        const nuevas = [].concat(body || []); log.push({ op, body: copy(nuevas) });
        const out = [];
        for (const n of nuevas) {
          if (rows.some((r) => r.id === n.id)) return { data: null, error: { code: "23505", message: "duplicate key value violates unique constraint \"expenses_pkey\"" } };
          if (rows.some((r) => r.user_id === n.user_id && Date.parse(r.fecha) === Date.parse(n.fecha) && Number(r.importe) === Number(n.importe) && r.comercio === n.comercio)) continue;
          const f = Object.assign({ created_at: new Date().toISOString() }, n); rows.push(f); out.push(f);
        }
        return { data: copy(out), error: null };
      }).then(ok, no); } };
    return q;
  } };
  const ctx = createLogicSandbox(); ctx.window.supabase = { createClient: () => sb };
  vm.runInNewContext(source, ctx);
  const cloud = vm.runInContext("cloud", ctx);
  vm.runInContext("cloud.enabled=()=>true;", ctx);
  return { ctx, cloud, rows, log, state };
}
const escrituras = (n) => n.log.map((l) => l.op);

await test("regla 1: un solo UPDATE por id; el id no cambia, created_at se renueva; el parche no lleva id ni user_id", async () => {
  const n = nube(), antes = copy(n.rows[0]);
  assert.equal(await n.cloud.updateExpense(orig, upd, "owner"), "ok");
  assert.deepEqual(escrituras(n), ["update"]);
  assert.equal(n.rows.length, 1); assert.equal(n.rows[0].id, antes.id); assert.ok(Date.now() - Date.parse(n.rows[0].created_at) < 60000);
  assert.equal(Number(n.rows[0].importe), 12);
  for (const k of ["id", "user_id"]) assert.ok(!(k in n.log[0].patch), k);
  const f = n.log[0].filtros.map((x) => x[0]).sort();
  assert.deepEqual(f, ["comercio", "fecha", "id", "importe", "source", "user_id"]);
});

await test("regla 6: no se pierden nota, categoría, ob_name, source, ingest_event_id ni las marcas de recibo y deuda", async () => {
  const rica = fila(orig, { source: "ob:banco~recibo.r1#refX", ob_name: "PANADERIA SL", ingest_event_id: "evt-1", cat: "ocio", nota: "Nota del otro móvil" });
  const n = nube({ rows: [rica] });
  assert.equal(await n.cloud.updateExpense(Object.assign({}, orig, { source: "ob" }), Object.assign({}, upd, { source: "ob" }), "owner"), "ok");
  for (const k of ["source", "ob_name", "ingest_event_id", "cat", "nota", "nota_edit", "no_card"]) assert.deepEqual(n.rows[0][k], rica[k], k);
});

await test("regla 2: si otro móvil cambió la fila, el UPDATE no toca nada y no se crea nada", async () => {
  const n = nube({ rows: [fila(Object.assign({}, orig, { amount: 15 }))] });
  assert.equal(await n.cloud.updateExpense(orig, upd, "owner"), "otra");
  assert.deepEqual(escrituras(n), []); assert.equal(Number(n.rows[0].importe), 15);
  // Cambió entre la lectura y el UPDATE: cero filas, se relee y no se crea nada.
  const m = nube({ antes(rows) { rows[0].importe = 15; } });
  assert.equal(await m.cloud.updateExpense(orig, upd, "owner"), "otra");
  assert.deepEqual(escrituras(m), ["update"]); assert.equal(m.rows.length, 1); assert.equal(Number(m.rows[0].importe), 15);
});

await test("regla 2: un gasto borrado en otro móvil no vuelve", async () => {
  const n = nube({ rows: [] });
  assert.equal(await n.cloud.updateExpense(orig, upd, "owner"), "falta");
  const m = nube({ antes(rows) { rows.splice(0, rows.length); } });
  assert.equal(await m.cloud.updateExpense(orig, upd, "owner"), "borrada");
  assert.equal(m.rows.length, 0);
  // Por el camino de la cola: si la corrección ya había salido y la fila no está, se borró después. No se repite.
  const q = nube({ rows: [] });
  const s = { expenses: [], deleted: [q.ctx.expenseDeletionKey(upd)], deletedAt: {} };
  q.ctx.mcLoadRaw = () => s;
  assert.equal(await q.ctx.escribeEdicionNube(orig, upd, "owner", null, { enviada: "2026-08-15T10:00:00Z" }), true);
  assert.deepEqual(escrituras(q), []); assert.equal(q.rows.length, 0);
  // Si nunca salió, sube con su clave ya retirada: no se ve en ningún móvil y ocupa el sitio del gasto borrado.
  assert.equal(await q.ctx.escribeEdicionNube(orig, upd, "owner", null, {}), true);
  assert.deepEqual(q.rows.map(r => r.id), [orig.id]);
  assert.equal(q.ctx.expenseIsTombstoned(q.ctx.expenseFromRow(q.rows[0]), q.ctx.expenseDeletedSet(s)), true);
});

await test("regla 3: respuesta perdida después de escribir: repetir no duplica ni pierde nada", async () => {
  const n = nube({ pierdeRespuesta: true });
  assert.equal(await n.ctx.escribeEdicionNube(orig, upd, "owner"), false);
  assert.equal(Number(n.rows[0].importe), 12);
  assert.equal(await n.ctx.escribeEdicionNube(orig, upd, "owner"), true);
  assert.equal(n.rows.length, 1); assert.equal(Number(n.rows[0].importe), 12);
  assert.ok(!escrituras(n).includes("delete") && !escrituras(n).includes("upsert"));
});

await test("regla 4: si la fila aún no está en la nube, el alta de siempre", async () => {
  const n = nube({ rows: [] });
  assert.equal(await n.ctx.escribeEdicionNube(orig, upd, "owner"), true);
  assert.deepEqual(escrituras(n), ["upsert"]);
  assert.equal(n.rows.length, 1); assert.equal(Number(n.rows[0].importe), 12); assert.equal(n.rows[0].id, ID);
});

await test("regla 5: choque con la clave única: ni se pierde el gasto ni se borra el otro", async () => {
  const otro = fila(upd, { id: OTRO, created_at: "2026-12-21T09:00:00.000Z" });
  const n = nube({ rows: [fila(orig), otro] });
  assert.equal(await n.cloud.updateExpense(orig, upd, "owner"), "choque");
  assert.equal(n.rows.length, 2);
  assert.equal(Number(n.rows.find((r) => r.id === ID).importe), 10);
  assert.deepEqual(n.rows.find((r) => r.id === OTRO), otro);
  assert.equal(await n.ctx.escribeEdicionNube(orig, upd, "owner"), true);
  assert.deepEqual(escrituras(n), ["update", "update"]); // lo para la clave única, sin borrar ni dar de alta nada
});

await test("regla 7: la lápida de la versión vieja sigue en el estado, que es lo que leen los móviles viejos", async () => {
  const n = nube();
  const s = Object.assign({ expenses: [orig] }, n.ctx.lapidasAlEditar({ deleted: [], deletedAt: {} }, n.ctx.expenseDeletionKey(orig), n.ctx.expenseDeletionKey(upd), Date.now()));
  assert.ok(s.deleted.includes(n.ctx.expenseDeletionKey(orig)));
  assert.ok(n.ctx.expenseIsTombstoned(orig, n.ctx.expenseDeletedSet(s)));
  assert.ok(!n.ctx.expenseIsTombstoned(upd, n.ctx.expenseDeletedSet(s)));
});

await test("regla 9: si cambia la sesión o el titular a mitad, no se escribe", async () => {
  const a = nube({ noSession: true });
  assert.equal(await a.cloud.updateExpense(orig, upd, "owner"), "sesion"); assert.deepEqual(escrituras(a), []);
  const b = nube();
  assert.equal(await b.cloud.updateExpense(orig, upd, "otro-titular"), "ajena"); assert.deepEqual(escrituras(b), []);
  // Cambia entre la lectura y el UPDATE.
  const c = nube({ switchAt: 3 });
  const r = await c.cloud.updateExpense(orig, upd, "owner");
  assert.notEqual(r, "ok"); assert.deepEqual(escrituras(c), []); assert.equal(Number(c.rows[0].importe), 10);
});

await test("la cola de edición y la corrección que no llegó usan el UPDATE, no el borrado", async () => {
  const n = nube();
  const cola = { pend: [{ orig, upd, owner: "owner" }], fin: Promise.resolve() };
  await n.ctx.subeEdicionesDeGasto(cola);
  assert.deepEqual(escrituras(n), ["update"]); assert.equal(cola.pend.length, 0);
  const m = nube();
  await m.ctx.subeVersion({ fila: fila(orig), vieja: orig, buena: upd }, "owner");
  assert.deepEqual(escrituras(m), ["update"]); assert.equal(Number(m.rows[0].importe), 12);
});

await test("sin red la edición se queda en la cola y se repite después", async () => {
  const n = nube({ red: true });
  const cola = { pend: [{ orig, upd, owner: "owner" }], fin: Promise.resolve() };
  await n.ctx.subeEdicionesDeGasto(cola);
  assert.equal(cola.pend.length, 1); assert.equal(Number(n.rows[0].importe), 10);
});

/* Dos móviles corrigen el mismo gasto: manda la última corrección. `versionesDeGasto` lo decide con el
   created_at de la fila, y sin renovarlo en el UPDATE ganaba la vieja (revisión del 25/12/2026). */
const corregido = (c, a, b, at) => Object.assign({ expenses: [b], _historyOwner: "owner" }, c.lapidasAlEditar({ expenses: [a], deleted: [], deletedAt: {} }, c.expenseDeletionKey(a), c.expenseDeletionKey(b), at));
await test("la corrección vieja de otro móvil no pisa la nueva, ni rehace la que otro deshizo", async () => {
  const vieja = Object.assign({}, orig, { amount: 15 }), n = nube();
  // El otro móvil puso 15 hace una hora, sin red; aquí se pone 12 ahora.
  const otro = corregido(n.ctx, orig, vieja, Date.now() - 3600e3);
  assert.equal(await n.cloud.updateExpense(orig, upd, "owner"), "ok");
  const v = n.ctx.versionesDeGasto(otro, otro.expenses, n.rows);
  assert.deepEqual([v.cambia.length, v.gana.length, v.pierde.length], [0, 0, 1]);
  // Aquí se puso 12 hace un minuto y el otro móvil lo devuelve a 10: no se vuelve a subir el 12.
  const m = nube(), aqui = corregido(m.ctx, orig, upd, Date.now() - 60000);
  await m.cloud.updateExpense(orig, upd, "owner"); await m.cloud.updateExpense(upd, orig, "owner");
  const w = m.ctx.versionesDeGasto(aqui, aqui.expenses, m.rows);
  assert.deepEqual([w.cambia.length, w.gana.length, w.pierde.length], [0, 0, 0]);
});

await test("la corrección deja al día la divisa, el nombre del banco y el ordinal, y nada más", async () => {
  const banco = { source: "ob:sabadell~recibo.r1#refX#accA", ob_name: null }, e = nube().ctx.expenseFromRow(fila(orig, Object.assign({ importe_orig: 520, divisa: "TRY" }, banco)));
  const u = Object.assign({}, e, { amount: 12, merchant: "Pan", obName: "Panaderia", obOrd: 2 }); delete u.origAmount; delete u.origCur;
  const n = nube({ rows: [fila(orig, Object.assign({ importe_orig: 520, divisa: "TRY" }, banco))] });
  assert.equal(await n.cloud.updateExpense(e, u, "owner"), "ok");
  const f = n.rows[0], v = n.ctx.expenseFromRow(f);
  assert.equal(f.importe_orig, null); assert.equal(f.divisa, null); assert.equal(f.ob_name, "Panaderia");
  assert.equal(v.obOrd, 2); assert.equal(f.source, n.ctx.expenseSourceForCloud(u)); assert.equal(v.reciboId, e.reciboId); assert.ok(e.reciboId);
  // Solo el día: la divisa sigue valiendo y no se escribe nada de más.
  const m = nube({ rows: [fila(orig, Object.assign({}, banco, { importe_orig: 520, divisa: "TRY", ob_name: "PAN SL" }))] });
  const e2 = m.ctx.expenseFromRow(m.rows[0]);
  assert.equal(await m.cloud.updateExpense(e2, Object.assign({}, e2, { date: "2026-12-03T00:00:00.000Z" }), "owner"), "ok");
  assert.deepEqual(Object.keys(m.log[0].patch).sort(), ["comercio", "created_at", "fecha", "importe"]);
  assert.equal(m.rows[0].divisa, "TRY");
});

await test("un rechazo de la base no retiene las ediciones de detrás", async () => {
  const n = nube({ rechazo: "42501" });
  const cola = { pend: [{ orig, upd, owner: "owner" }, { orig, upd, owner: "owner" }], fin: Promise.resolve() };
  await n.ctx.subeEdicionesDeGasto(cola);
  assert.equal(cola.pend.length, 0); assert.deepEqual(escrituras(n), ["update", "update"]);
});

console.log((fallos ? "FALLOS " : "OK ") + (total - fallos) + "/" + total);
process.exit(fallos ? 1 : 0);
