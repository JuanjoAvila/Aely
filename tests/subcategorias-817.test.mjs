#!/usr/bin/env node
/**
 * #817 (06/12, «lo de las subcategorias me gusta»): subcategorías OPCIONALES de 2 niveles.
 * La principal no cambia (presupuestos, límites, filtros y servidor leen solo `category`); la sub
 * vive en `state.subcats` (clave del gasto → id de sub), viaja con el estado como `merchantAlias`
 * y no toca la tabla `expenses`: ningún upsert de un móvil viejo puede borrarla.
 */
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const cli = loadPureLogicFromFile();
const ev = (x) => vm.runInNewContext(x, cli);

let failed = 0;
function t(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); }
  catch (e) { failed++; console.error(`  ✗ ${name}\n      ${e.message}`); }
}
console.log("subcategorias-817");

const farm = { id: "f1", merchant: "Farmacia Collado", category: "salud", amount: 12.4, date: "2026-12-03T10:00:00Z", source: "manual" };
const dent = { id: "f2", merchant: "Clinica Dental", category: "salud", amount: 25, date: "2026-12-04T10:00:00Z", source: "manual" };
const sinSub = { id: "f3", merchant: "Herboristeria", category: "salud", amount: 9.7, date: "2026-12-04T11:00:00Z", source: "manual" };
const bar = { id: "b1", merchant: "Bar Pepe", category: "bares", amount: 8, date: "2026-12-04T12:00:00Z", source: "manual" };

t("catálogo: salud y coche tienen subs; el súper (la de por defecto al apuntar) no", () => {
  assert.deepEqual(Array.from(cli.subsOf("salud")).slice(0, 3), ["farmacia", "dentista", "optica"]);
  assert.ok(Array.from(cli.subsOf("coche")).includes("taller"));
  assert.equal(cli.subsOf("super").length, 0);
  assert.equal(cli.subsOf("gasolina").length, 0, "Gasolina sigue siendo principal, sin subs");
  assert.equal(cli.subsOf("nada").length, 0);
  /* Tope subido de 5 a 9 con la taxonomía completa (06/12, «todas y mas»): la fila de Apuntar ya
     desliza en horizontal. Ingreso no sale en Apuntar (`!isIn`) y lleva las 15 suyas. */
  for (const cat of Object.keys(ev("SUBCATS"))) assert.ok(cli.subsOf(cat).length <= (cat === "ingreso" ? 15 : 9), cat + " con demasiadas subs");
});

t("resolveSub: una sub solo vale bajo su principal", () => {
  assert.equal(cli.resolveSub("salud", "farmacia"), "farmacia");
  assert.equal(cli.resolveSub("coche", "farmacia"), null);
  assert.equal(cli.resolveSub("salud", ""), null);
  assert.equal(cli.resolveSub("salud", null), null);
  assert.equal(cli.resolveSub("salud", "toString"), null);
});

t("subPon/subOf: se guarda por gasto, se quita con null y queda huérfana si cambia la principal", () => {
  let m = cli.subPon(undefined, farm, "farmacia");
  assert.equal(cli.subOf(farm, { subcats: m }), "farmacia");
  assert.equal(cli.subOf(dent, { subcats: m }), null);
  assert.equal(cli.subOf(farm, {}), null);
  // Cambiar la principal deja la pareja sin valor aunque el mapa la conserve.
  assert.equal(cli.subOf(Object.assign({}, farm, { category: "coche" }), { subcats: m }), null);
  const m2 = cli.subPon(m, farm, null);
  assert.equal(cli.subOf(farm, { subcats: m2 }), null);
  assert.equal(Object.keys(m2).length, 0);
  assert.equal(Object.keys(m).length, 1, "no muta el mapa de antes");
  // Pareja inválida = no se guarda nada.
  assert.equal(cli.subPon(m2, farm, "taller"), m2);
});

t("regresión: sin subcategorías el desglose por categoría es el de siempre", () => {
  const st = { expenses: [farm, dent, sinSub, bar], settings: {}, accounts: [] };
  const period = { startMs: Date.parse("2026-12-01T00:00:00Z"), todayEndMs: Date.parse("2026-12-31T00:00:00Z") };
  const antes = JSON.stringify(cli.categorySpentByMonth(st, null, null, period));
  const conSubs = Object.assign({}, st, { subcats: cli.subPon(cli.subPon({}, farm, "farmacia"), dent, "dentista") });
  assert.equal(JSON.stringify(cli.categorySpentByMonth(conSubs, null, null, period)), antes);
  assert.deepEqual(JSON.parse(JSON.stringify(cli.subSpentByCat(st, null, null, period))), {});
});

t("desglose por subs: importe de cada una + «sin concretar», solo en principales con alguna sub", () => {
  const st = { expenses: [farm, dent, sinSub, bar], settings: {}, accounts: [],
    subcats: cli.subPon(cli.subPon({}, farm, "farmacia"), dent, "dentista") };
  const period = { startMs: Date.parse("2026-12-01T00:00:00Z"), todayEndMs: Date.parse("2026-12-31T00:00:00Z") };
  const d = JSON.parse(JSON.stringify(cli.subSpentByCat(st, null, null, period)));
  assert.deepEqual(Object.keys(d), ["salud"]);
  assert.deepEqual(d.salud, { farmacia: 12.4, dentista: 25, "": 9.7 });
});

t("el filtro de la categoría acota por sub sin cambiar el de la principal", () => {
  const st = { expenses: [farm, dent, sinSub], settings: {}, accounts: [],
    subcats: cli.subPon(cli.subPon({}, farm, "farmacia"), dent, "dentista") };
  const todo = cli.gastosFilaCat("salud"), solo = cli.gastosFilaCat("salud", "farmacia"), nada = cli.gastosFilaCat("salud", "");
  const suma = (f) => [farm, dent, sinSub].reduce((a, e) => a + f(e, st), 0);
  assert.equal(+suma(todo).toFixed(2), 47.1);
  assert.equal(+suma(solo).toFixed(2), 12.4);
  assert.equal(+suma(nada).toFixed(2), 9.7);
});

t("la etiqueta de la fila dice «Salud · Farmacia» solo si hay sub", () => {
  const st = { subcats: cli.subPon({}, farm, "farmacia") };
  assert.equal(cli.subEtiqueta(farm, st), ev("catName")("salud") + " · " + cli.subName("farmacia"));
  assert.equal(cli.subEtiqueta(dent, st), "");
});

t("i18n: cada sub y los textos nuevos existen en es/en/ca", () => {
  const LANG = { es: ev("LANG").es, en: JSON.parse(fs.readFileSync("public/i18n/en.json", "utf8")), ca: JSON.parse(fs.readFileSync("public/i18n/ca.json", "utf8")) };
  const ids = Object.values(ev("SUBCATS")).flat();
  for (const lang of ["es", "en", "ca"]) {
    for (const id of ids) assert.ok(LANG[lang]["sub_" + id], lang + " sin sub_" + id);
    for (const k of ["sub_none", "sub_t", "sub_ver_todo"]) assert.ok(LANG[lang][k], lang + " sin " + k);
  }
});

t("no viaja en la fila de la tabla: `subcats` va con el estado (sin columna ni migración)", () => {
  const e = Object.assign({}, farm, { sub: "farmacia" });
  assert.ok(!/farmacia/.test(cli.expenseSourceForCloud(e)));
  assert.ok(!ev("EXPENSE_ROW_COLS").includes("sub"));
  assert.ok(!ev("ESTADO3_FUERA").has("subcats"), "subcats tiene que viajar en app_state");
  const base = cli.estadoSyncBase({ subcats: { a: "farmacia" } });
  assert.deepEqual(JSON.parse(JSON.stringify(base.subcats)), { a: "farmacia" });
});

t("sync: dos móviles ponen subs distintas y se fusionan clave a clave (fusionarEstado3)", () => {
  const k1 = cli.keyOfExpense(farm), k2 = cli.keyOfExpense(dent);
  const base = { _savedAt: 1, subcats: {} };
  const local = { _savedAt: 2, subcats: { [k1]: "farmacia" } };
  const nube = { _savedAt: 3, subcats: { [k2]: "dentista" } };
  const r = cli.fusionarEstado3(cli.estadoSyncBase(base), local, nube);
  assert.deepEqual(JSON.parse(JSON.stringify(r.estado.subcats)), { [k1]: "farmacia", [k2]: "dentista" });
  assert.equal(r.conflictos.length, 0);
});

t("editar importe/fecha/comercio muda la sub a la clave nueva (no se pierde)", () => {
  const st = { subcats: cli.subPon({}, farm, "farmacia") };
  const upd = Object.assign({}, farm, { amount: 14, merchant: "Farmacia Sol" });
  const r = cli.subRekey(st, farm, upd);
  assert.equal(cli.subOf(upd, r), "farmacia");
  assert.equal(Object.keys(r.subcats).length, 1);
  assert.equal(cli.subRekey(st, farm, farm), st, "sin cambio de clave, mismo estado");
  const aIngreso = Object.assign({}, upd, { category: "ingreso" });
  const enIngreso = cli.subRekey(st, farm, aIngreso);
  assert.equal(cli.subOf(aIngreso, enIngreso), null, "la sub no vale bajo otra principal");
  assert.deepEqual(Object.values(enIngreso.subcats), ["-"], "queda sin concretar, y otro móvil no repone la de antes (23/12)");
  assert.equal(cli.subRekey({}, farm, upd).subcats, undefined);
});

if (failed) { console.error(`\n${failed} fallo(s)`); process.exit(1); }
console.log("OK");
