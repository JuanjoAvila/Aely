#!/usr/bin/env node
/**
 * Identidad de fila de gasto (2026-09-07): uuid en altas nuevas; escrituras por id cuando
 * es uuid; fallback eterno por fecha|importe|comercio si el id es corto (legado del móvil).
 * Sin ese fallback el borrado queda mudo — peor que impreciso.
 */
import {codeMask} from "../scripts/beta-source-code.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const core = readFileSync(join(root, "src/modules/00-core.js"), "utf8");
const ctx = loadPureLogicFromFile();

function method(name){const mask=codeMask(core),start=mask.indexOf("async "+name+"(");assert.ok(start>=0,name);let end=mask.indexOf("{",start)+1,depth=1;for(;depth&&end<mask.length;end++){if(mask[end]==="{")depth++;if(mask[end]==="}")depth--;}assert.equal(depth,0);return core.slice(start,end);}

function t(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); }
  catch (e) { console.error(`  ✗ ${name}`); throw e; }
}

console.log("expense-id-cloud");

t("isExpenseUuid: acepta uuid RFC y rechaza id corto de uid()", () => {
  assert.equal(ctx.isExpenseUuid("a1b2c3d4-e5f6-4789-a012-3456789abcde"), true);
  assert.equal(ctx.isExpenseUuid("550e8400-e29b-41d4-a716-446655440000"), true);
  assert.equal(ctx.isExpenseUuid("k7x9m2ab"), false); // uid() legado
  assert.equal(ctx.isExpenseUuid(""), false);
  assert.equal(ctx.isExpenseUuid(null), false);
});

t("mcExpenseId: genera uuid válido (y distinto en dos llamadas)", () => {
  const a = ctx.mcExpenseId();
  const b = ctx.mcExpenseId();
  assert.equal(ctx.isExpenseUuid(a), true);
  assert.equal(ctx.isExpenseUuid(b), true);
  assert.notEqual(a, b);
});

t("expenseCloudKeys: uuid → by id; id corto → by atributos (legado)", () => {
  const uuid = "550e8400-e29b-41d4-a716-446655440000";
  const u = ctx.expenseCloudKeys({ id: uuid, date: "2026-09-01T12:00:00.000Z", amount: 12.5, merchant: "X" });
  assert.equal(u.by, "id");
  assert.equal(u.id, uuid);

  const legacy = ctx.expenseCloudKeys({
    id: "k7x9m2ab",
    date: "2026-09-01T12:00:00.000Z",
    amount: 40,
    merchant: "Bizum a Pedro",
  });
  assert.equal(legacy.by, "attrs");
  assert.equal(legacy.fecha, "2026-09-01T12:00:00.000Z");
  assert.equal(legacy.importe, 40);
  assert.equal(legacy.comercio, "Bizum a Pedro");
});

t("expenseCloudKeys: comercio vacío si falta (mismo contrato que el .eq viejo)", () => {
  const k = ctx.expenseCloudKeys({ id: "shortid1", date: "2026-01-01T12:00:00.000Z", amount: 1 });
  assert.equal(k.by, "attrs");
  assert.equal(k.comercio, "");
});

t("expenseCloudKeys: sin fecha o importe → abort (nunca solo user_id)", () => {
  assert.equal(ctx.expenseCloudKeys({ id: "k7x9m2ab", amount: 40 }).by, "abort");
  assert.equal(ctx.expenseCloudKeys({ id: "k7x9m2ab", date: "2026-09-01T12:00:00.000Z" }).by, "abort");
  assert.equal(ctx.expenseCloudKeys({ id: "k7x9m2ab", date: "", amount: 40 }).by, "abort");
  // importe 0 es válido (no «falta»)
  assert.equal(ctx.expenseCloudKeys({ id: "k7x9m2ab", date: "2026-09-01T12:00:00.000Z", amount: 0 }).by, "attrs");
});

t("expenseCloudEq: abort no emite ninguna query", () => {
  let eqs = 0;
  const q = {
    eq() { eqs++; return this; },
    delete() { eqs++; return this; },
    update() { eqs++; return this; },
  };
  const out = ctx.expenseCloudEq(q, "user-1", { id: "corto", amount: 12.5 });
  assert.equal(eqs, 0, "sin fecha no debe llamar a .eq");
  assert.equal(out.error, null);
});

t("fuente: las cinco escrituras van por expenseCloudEq (rama id/attrs)", () => {
  const names = ["setExpenseBank", "setExpenseNoCard", "setExpenseNote", "setExpenseCat", "deleteExpense"];
  for (const n of names) {
    const i = core.indexOf("async " + n + "(");
    assert.ok(i >= 0, "falta " + n);
    let chunk = method(n);
    // El writer comparte ahora el CAS de source: vigilar también su filtro real,
    // sin exigir que la llamada siga inline ni permitir que se pierda la identidad.
    if (/expenseSourcePatch\(/.test(chunk)) {
      assert.match(chunk, /expenseSourcePatch\(sb,mcDataUid\(session\),e,/, n + " debe pasar dueño y fila al helper");
      const start=core.indexOf("async function expenseSourcePatch("),mask=codeMask(core);
      assert.ok(start>=0,"falta expenseSourcePatch");
      let end=mask.indexOf("{",start)+1,depth=1;
      for(;depth&&end<mask.length;end++){if(mask[end]==="{")depth++;if(mask[end]==="}")depth--;}
      assert.equal(depth,0);
      chunk += core.slice(start,end);
    }
    assert.match(chunk, /expenseCloudEq\(/, n + " debe filtrar con expenseCloudEq");
    // `deleteExpense` admite además la fila leída: solo ESTRECHA lo que ya filtró expenseCloudEq por id
    // (no borrar la que otro móvil cambió entre la lectura y el borrado, 22/12/2026).
    if (n === "deleteExpense") {
      const extra = /if\(fila\) q=q\.eq\("fecha",fila\.fecha\)\.eq\("importe",fila\.importe\)\.eq\("comercio",fila\.comercio\);/;
      assert.match(chunk, extra, "la comprobación de la fila solo va cuando se pasa");
      assert.ok(chunk.indexOf("expenseCloudEq(") < chunk.search(extra), "la identidad va primero");
      chunk = chunk.replace(extra, "");
    }
    assert.doesNotMatch(
      chunk,
      /\.eq\(['"]fecha['"]/,
      n + " no debe volver al .eq fecha/importe/comercio a pelo"
    );
  }
});

t("fuente: addExpense manda id cuando es uuid", () => {
  const i = core.indexOf("async addExpense(");
  assert.ok(i >= 0);
  const chunk = method("addExpense");
  assert.match(chunk, /filaDeGasto\(e,mcDataUid\(session\),/);
  // Con otra cuenta ya dentro, la corrección de la anterior no sale: se mira al leer la sesión.
  assert.match(chunk, /if\(!session\) return;\s*if\(owner&&mcDataUid\(session\)!==owner\) return null;/);
  assert.match(core, /function filaDeGasto\([\s\S]{0,1200}?if\(isExpenseUuid\(e\.id\)\) fila\.id=e\.id;/);
});

t("altas de gasto usan mcExpenseId; uid() global intacto", () => {
  const files = [
    "src/modules/08-motor-bank.js",
    "src/modules/14-v4-screens.js",
    "src/lazy/import-hoja.js",
    "src/lazy/import-banco.js",
  ];
  for (const f of files) {
    const src = readFileSync(join(root, f), "utf8");
    // Al menos una alta de gasto con mcExpenseId en cada módulo de creación
    assert.match(src, /mcExpenseId\(\)/, f + " debe crear gastos con mcExpenseId");
  }
  const i18n = readFileSync(join(root, "src/modules/01-i18n.js"), "utf8");
  assert.match(i18n, /const uid=\(\)=>\s*Math\.random\(\)\.toString\(36\)\.slice\(2,10\)/);
});

// Ejecuta el método real con una sesión desaparecida: resolver sin DELETE mentía a la UI.
const deleteSource = core.match(/async deleteExpensesByIds\(ids\)\{([\s\S]*?)\n    \},/)[1];
const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
// mcDataUid es el real del bundle: el DELETE filtra por el dueño de los datos (uid de datos, P2).
const deleteBatch0 = new AsyncFunction("sb", "isExpenseUuid", "mcDataUid", "ids", deleteSource);
const deleteBatch = (sb, isUuid, ids) => deleteBatch0(sb, isUuid, ctx.mcDataUid, ids);
await assert.rejects(() => deleteBatch(null, ctx.isExpenseUuid, ["550e8400-e29b-41d4-a716-446655440000"]));
await assert.rejects(() => deleteBatch({ auth:{ getSession:async()=>({data:{session:null}}) } }, ctx.isExpenseUuid,
  ["550e8400-e29b-41d4-a716-446655440000"]));
const ops=[];
const query={ delete(){ ops.push("delete"); return this; }, eq(k,v){ ops.push([k,v]); return this; },
  async in(k,v){ ops.push([k,v]); return {error:null}; } };
const sbBatch={ auth:{getSession:async()=>({data:{session:{user:{id:"test-owner"}}}})},
  from(table){ ops.push(table); return query; } };
await deleteBatch(sbBatch,ctx.isExpenseUuid,["550e8400-e29b-41d4-a716-446655440000","legacy"]);
assert.deepEqual(ops,["expenses","delete",["user_id","test-owner"],["id",["550e8400-e29b-41d4-a716-446655440000"]]]);
query.in=async()=>({error:new Error("DELETE failed")});
await assert.rejects(()=>deleteBatch(sbBatch,ctx.isExpenseUuid,["550e8400-e29b-41d4-a716-446655440000"]),/DELETE failed/);
console.log("\nexpense-id-cloud: OK (incluye sesión perdida, filtro por dueño e ids y error de DELETE)");
