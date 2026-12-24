// El nombre limpio de un recibo (orden 175.2, 24/12/2026): «GC RE OCTOPUS ENERGY» se lee «Octopus Energy» si la marca es segura y
// él no lo ha renombrado. Es solo para leer: el dato, los emparejamientos y el buscador siguen con el nombre guardado. Nombres inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";

const read = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8").replace(/\r/g, "");
const fn = (f, n) => { const m = read(f).match(new RegExp("^function " + n + "\\([^\\n]*(?:\\}$|[\\s\\S]*?^\\})", "m")); assert.ok(m, "no está " + n); return m[0]; };
const V14 = "src/modules/14-v4-screens.js";
const c = {}; c.window = c;
vm.runInNewContext(["const REC_NORM=new Map();", fn("src/modules/08-motor-bank.js", "recNorm"), fn("src/modules/00-core.js", "esFilaDeBanco"),
  fn(V14, "reciboFijo"), fn(V14, "reciboCat"), fn(V14, "reciboVisto")].join("\n"), c);
const tabla = () => vm.runInNewContext(read("src/lazy/marcas-trazos.js") + "\n" + read("src/lazy/marcas.js"), c);
const congela = (x) => { if (x && typeof x === "object") { Object.values(x).forEach(congela); Object.freeze(x); } return x; };
const banco = (merchant, ex) => Object.assign({ id: merchant, date: "2026-08-28T12:00:00Z", amount: 40, merchant, source: "ob", ent: "sabadell" }, ex);
const estado = (fijos, expenses) => congela({ fixed: fijos.map(([id, name, category]) => ({ id, name, category, amount: 40 })), oneoffs: [], expenses });
const visto = (s, i = 0, ex) => c.reciboVisto(s, Object.assign({ id: "fixed_" + s.fixed[i].id, name: s.fixed[i].name, kind: "fixed" }, ex));

test("mientras no ha llegado la tabla, el nombre de siempre", () => {
  assert.equal(c.mcMarcaRecibo, undefined);
  assert.equal(visto(estado([["l", "GC RE OCTOPUS ENERGY", "luz"]], [banco("GC RE OCTOPUS ENERGY")])), "GC RE OCTOPUS ENERGY");
});

test("con el texto del banco y la marca segura, se lee limpio; el estado no se toca", () => {
  tabla();
  // El estado va congelado entero: escribir en él lanzaría.
  const s = estado([["l", "GC RE OCTOPUS ENERGY", "luz"], ["n", "NETFLIX.COM", "suscripciones"]], [banco("GC RE OCTOPUS ENERGY"), banco("NETFLIX.COM", { source: "ob-hist" })]);
  assert.equal(visto(s), "Octopus Energy");
  assert.equal(visto(s, 1), "Netflix");
  assert.equal(s.fixed[0].name, "GC RE OCTOPUS ENERGY");
});

test("si ese cargo lo renombró en Gastos, el recibo que sigue con el texto del banco también se limpia", () => {
  assert.equal(visto(estado([["l", "GC RE OCTOPUS ENERGY", "luz"]], [banco("La luz", { obName: "GC RE OCTOPUS ENERGY" })])), "Octopus Energy");
});

test("el nombre que puso él se queda, aunque lleve una marca dentro", () => {
  const cargos = [banco("GC RE OCTOPUS ENERGY"), banco("Luz Octopus Energy del piso", { obName: "GC RE OCTOPUS ENERGY" })];
  for (const suyo of ["Luz Octopus Energy del piso", "OCTOPUS ENERGY", "Gc re octopus energy", "Luz"])
    assert.equal(visto(estado([["l", suyo, "luz"]], cargos)), suyo);
  // Lo apuntado a mano no es texto del banco, y sin movimientos no hay quien lo demuestre.
  assert.equal(visto(estado([["l", "GC RE OCTOPUS ENERGY", "luz"]], [banco("GC RE OCTOPUS ENERGY", { source: "manual" })])), "GC RE OCTOPUS ENERGY");
  assert.equal(visto(estado([["l", "GC RE OCTOPUS ENERGY", "luz"]], [])), "GC RE OCTOPUS ENERGY");
});

test("sin marca segura, el texto del banco tal cual", () => {
  for (const n of ["GC RE ZORBA LUM", "Netflix Spotify", "Bar Orange"]) assert.equal(visto(estado([["l", n, "otros"]], [banco(n)])), n);
});

test("una deuda y un puntual usan su categoría, y un recibo borrado no rompe nada", () => {
  const s = congela({ fixed: [], oneoffs: [{ id: "p", name: "x", category: "viajes" }] });
  assert.equal(c.reciboCat(s, { id: "debt_a", kind: "debt" }), "deudas");
  assert.equal(c.reciboCat(s, { id: "oneoff_p", kind: "oneoff" }), "viajes");
  assert.equal(c.reciboCat(s, { id: "fixed_z", kind: "fixed" }), undefined);
});

test("el nombre limpio solo se pinta: ni el motor, ni el buscador, ni lo que se guarda lo ven", () => {
  const mods = fs.readdirSync(new URL("../src/modules/", import.meta.url)).filter((f) => f.endsWith(".js"));
  for (const f of mods) if (!V14.endsWith(f)) assert.equal(/recibo(Visto|Nom)\(|mcMarcaRecibo/.test(read("src/modules/" + f)), false, f);
  const usos = read(V14).split("\n").filter((l) => /recibo(Visto|Nom)\(/.test(l) && !/^function recibo/.test(l));
  assert.ok(usos.length >= 10, "las filas y las fichas de Recibos");
  usos.forEach((l) => assert.match(l, /React\.createElement\("(span|div)"|"aria-label":|const lbl=\[|\.ico-de|pr6-ic/, l.trim()));
});
