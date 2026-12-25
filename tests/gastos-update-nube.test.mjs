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
          if (options.red) return { data: null, error: { message: "TypeError: Failed to fetch" } };
          const choca = hit.some((r) => rows.some((o) => o !== r && o.user_id === r.user_id && Date.parse(o.fecha) === Date.parse(patch.fecha ?? r.fecha) && Number(o.importe) === Number(patch.importe ?? r.importe) && o.comercio === (patch.comercio ?? r.comercio)));
          if (choca) return { data: null, error: { code: "23505", message: "duplicate key value violates unique constraint \"expenses_dedup_idx\"" } };
          hit.forEach((r) => Object.assign(r, patch));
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

await test("regla 1: un solo UPDATE por id; el id y created_at no cambian; el parche no lleva id, created_at ni user_id", async () => {
  const n = nube(), antes = copy(n.rows[0]);
  assert.equal(await n.cloud.updateExpense(orig, upd, "owner"), "ok");
  assert.deepEqual(escrituras(n), ["update"]);
  assert.equal(n.rows.length, 1); assert.equal(n.rows[0].id, antes.id); assert.equal(n.rows[0].created_at, antes.created_at);
  assert.equal(Number(n.rows[0].importe), 12);
  for (const k of ["id", "created_at", "user_id"]) assert.ok(!(k in n.log[0].patch), k);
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
  // Por el camino de la cola: si aquí consta borrado, tampoco se da de alta.
  const q = nube({ rows: [] });
  const s = { expenses: [], deleted: [q.ctx.expenseDeletionKey(upd)], deletedAt: {} };
  q.ctx.mcLoadRaw = () => s;
  assert.equal(await q.ctx.escribeEdicionNube(orig, upd, "owner"), true);
  assert.deepEqual(escrituras(q), []); assert.equal(q.rows.length, 0);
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
  assert.deepEqual(escrituras(n), ["update", "update"]);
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
  assert.equal(await a.cloud.updateExpense(orig, upd, "owner"), null); assert.deepEqual(escrituras(a), []);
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

console.log((fallos ? "FALLOS " : "OK ") + (total - fallos) + "/" + total);
process.exit(fallos ? 1 : 0);
