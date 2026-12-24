/* La migración propuesta del PR 254 y su marcha atrás, en un PostgreSQL desechable. Con ella, estas pasan. */
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { app, metodo, tablaNueva, nubePg, filasPg, pgListo, propuesta, sql, root, UID } from "./dinero-comun.mjs";

const op = { skip: !pgListo && "sin DINERO_PG" }, F = "2026-12-16T12:00:00.000Z", c = app("2026-12-17T12:00:00Z");
const OTRO = "00000000-0000-4000-8000-000000000002";
const cent = l => l.reduce((n, e) => n + Math.round((e.amount ?? Number(e.importe)) * 100), 0);
const inserta = (source, x = {}) => {
  const r = { user: UID, fecha: F, importe: 2.5, comercio: "Cafe sintetico", ...x };
  return `insert into public.expenses(user_id,fecha,importe,comercio,source) values('${r.user}','${r.fecha}',${r.importe},'${r.comercio}','${source}')
    on conflict (user_id,fecha,importe,comercio) do nothing;`;
};
const mete = (...a) => sql(inserta(...a));
const guardadas = () => filasPg().map(r => r.source + " " + new Date(r.fecha).toISOString().slice(11, 23)).sort();
if (pgListo) { before(tablaNueva); beforeEach(() => { propuesta(); sql("truncate public.expenses;"); }); }

test("dos bancos: se guardan los dos, el mismo día, y repetir no añade", op, () => {
  for (let i = 0; i < 3; i++) { mete("ob:bbva#accB"); mete("ob:santander#accS"); }
  assert.deepEqual(guardadas(), ["ob:bbva#accB 12:00:00.000", "ob:santander#accS 12:00:01.000"]);
});
test("si se borra el primero, repetir el segundo no lo duplica", op, () => {
  mete("ob:bbva"); mete("ob:santander"); sql("delete from public.expenses where source='ob:bbva';"); mete("ob:santander");
  assert.deepEqual(guardadas(), ["ob:santander 12:00:01.000"]);
});
test("marcas de repetido, cuota o histórico no hacen otro gasto del mismo banco", op, () => {
  mete("ob:bbva"); mete("ob:santander#accS");
  for (const s of ["ob:santander#dup#accS", "ob:santander~deuda.x~mano#accS", "ob-hist:santander#accS", "ob:santander", "ob-hist:bbva#refz"]) mete(s);
  assert.equal(filasPg().length, 2);
});
test("mismo banco: dos cuentas conocidas se separan; si falta una cuenta, como hoy", op, () => {
  mete("ob:bbva#acc1"); mete("ob:bbva#acc2"); mete("ob:bbva"); assert.equal(filasPg().length, 2);
});
test("dos cafés iguales en cada banco: cuatro gastos, y repetir no añade", op, () => {
  for (let i = 0; i < 2; i++) for (const b of ["bbva", "santander"]) { mete("ob:" + b); mete("ob:" + b + "#n2", { fecha: "2026-12-16T12:00:00.001Z" }); }
  assert.equal(filasPg().length, 4);
});
test("lo que no viene del banco se queda como hoy", op, () => {
  for (const s of ["manual", "manual:bbva", "macrodroid", "native:trade_republic#ez"]) mete(s);
  assert.deepEqual(guardadas(), ["manual 12:00:00.000"]); mete("ob:bbva"); assert.equal(filasPg().length, 1);
});
test("cada persona por su lado, y nadie puede escribir en lo de otra", op, () => {
  sql(`insert into auth.users values('${OTRO}') on conflict do nothing;`);
  mete("ob:bbva"); mete("ob:santander", { user: OTRO });
  assert.ok(guardadas().every(x => x.endsWith("12:00:00.000")));
  assert.throws(() => sql(`begin; set local role authenticated; set local app.uid='${UID}'; ${inserta("ob:ing", { user: OTRO })} commit;`), /row-level security/);
});
test("dos móviles a la vez, cada uno con los dos gastos: quedan dos", op, async () => {
  const movil = orden => new Promise((ok, mal) => {
    const p = spawn("psql", ["-h", process.env.DINERO_PG, "-U", "postgres", "-d", "dinero", "-v", "ON_ERROR_STOP=1", "-q"]); let err = "";
    p.stderr.on("data", d => err += d); p.on("close", n => n ? mal(new Error(err)) : ok());
    p.stdin.end("begin;" + orden.map(b => inserta("ob:" + b) + "select pg_sleep(0.2);").join("") + "commit;");
  });
  await Promise.all([movil(["bbva", "santander"]), movil(["santander", "bbva"]), movil(["ing", "bbva"])]);
  assert.deepEqual(filasPg().map(r => r.source).sort(), ["ob:bbva", "ob:ing", "ob:santander"]);
});

/* La app de hoy, sin cambiar, con la migración puesta: subir, bajar, volver a leer los bancos. */
const estado = expenses => ({ accounts: [{ id: "x", ent: "santander", role: "diario", spendFrom: true, value: 1000 }, { id: "y", ent: "bbva", role: "diario", value: 1000 }],
  settings: { expenseBanks: ["santander", "bbva"] }, expenses, deleted: [], gemelos: [], fixed: [], debts: [], oneoffs: [], flows: [], investments: [], goals: [], assets: [], budget: 1000, bankTx: [] });
const lectura = [["Banco Santander", "a"], ["BBVA", "b"]].map(([aspsp, id]) => { const t = [{ ext_id: id, date: "2026-12-16", amount: 2.5, merchant: "Cafe sintetico", status: "BOOK" }];
  return { aspsp, ok: true, accounts: [{ uid: "u" + id, iban: "SINTETICO-" + id, ok: true, count: 1, transactions: t }], transactions: t }; });
const lee = l => { const n = c.importObExpenses(estado(l), c.flattenBankTx(lectura), lectura); return n && n.length ? n : l; };
const baja = l => c.mergeExpensesFromCloud(l, filasPg().map(c.expenseFromRow)).list;
test("la app de hoy: los dos móviles y el widget ven 5,00 €, y varias vueltas no cambian nada", op, async () => {
  const sube = metodo(c, "addExpensesBatch", nubePg()); let uno = lee([]), dos = [];
  for (let i = 0; i < 3; i++) { await sube(uno); uno = lee(baja(uno)); dos = lee(baja(dos)); await sube(dos); }
  for (const l of [uno, dos, filasPg()]) { assert.equal(l.length, 2); assert.equal(cent(l), 500); }
  const s = await import("file://" + root + "/supabase/functions/_shared/presupuesto.ts");
  assert.equal(cent(s.filasComoLaApp(filasPg(), [])), 500);
});
test("la marcha atrás no borra ni mueve nada, vuelve al comportamiento de hoy y se puede repetir", op, () => {
  mete("ob:bbva"); mete("ob:santander"); const antes = filasPg();
  propuesta(".marcha-atras"); propuesta(".marcha-atras");
  assert.deepEqual(filasPg(), antes); mete("ob:ing"); assert.equal(filasPg().length, 2);
  assert.equal(sql("select count(*) from pg_proc where proname='expenses_separa_bancos';"), "0");
  propuesta(); propuesta(); mete("ob:ing"); assert.equal(filasPg().length, 3);
});
