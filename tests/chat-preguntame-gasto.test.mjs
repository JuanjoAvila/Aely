// «¿En qué se me va el dinero?» (Pregúntame): primero en qué gastas más, luego qué sube,
// aviso si el mes en curso ya pasa del último cerrado, pico real en las barras y bordes
// (enero, un mes, sin datos, empates e importes sin cambio de moneda). Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { cargarMotor, base, mov, dia } from "./helpers/plan-reparto-fixture.mjs";

const lee = (f) => fs.readFileSync(new URL("../src/lazy/" + f, import.meta.url), "utf8");
const cifrasJs = lee("chat-cifras.js");
const pregJs = lee("chat-preguntas.js");

function motor(ahora, lang = "es") {
  const c = cargarMotor(null, ahora);
  vm.runInContext(
    "var React=this.React||{createElement:function(){}};\n" +
      fs.readFileSync(new URL("../src/modules/16-help-assistant.js", import.meta.url), "utf8") +
      "\n" +
      lee("ayuda.js"),
    c
  );
  vm.runInContext(
    cifrasJs +
      "\nthis.eur0=eur0; this.catOf=catOf; var PREG={}, FIN=null; window.MC_CHAT={fin:function(){ return FIN; },cifras:chatCifras,estado:function(){ return ESTADO; },pregunta:function(id,texto,fn){ PREG[id]=fn; }};\n" +
      pregJs,
    c
  );
  vm.runInContext("CURLANG=" + JSON.stringify(lang) + ";", c);
  return c;
}

const ct = (x) => Math.round(x * 100);
const di = (s, m) => {
  m.ESTADO = s;
  return m.PREG.dinero();
};
const frase = (f) =>
  (Array.isArray(f) ? f.map((x) => (x && x.b != null ? x.b : x)).join("") : String(f)).replace(/\u00a0/g, " ");
const euros = (f) =>
  (frase(f).match(/\d[\d.]*(?:,\d+)?(?= €)/g) || []).map((x) => ct(+x.replace(/\./g, "").replace(",", ".")));
const g = (id, y, m, d, amount, category, extra) =>
  mov(id, d, amount, Object.assign({ date: dia(d, m, y), category }, extra || {}));
const enGastos = (s, ym, id, m) =>
  ct(
    (
      m
        .categorySpentByMonth(s, null, null, m.gastosMesVentana(ym))
        .find((r) => m.catOf(r.id).id === id) || { spent: 0 }
    ).spent
  );

let fallos = 0;
const caso = (nombre, fn) => {
  try {
    fn();
    console.log("✓ " + nombre);
  } catch (e) {
    fallos++;
    console.log("✗ " + nombre + "\n    " + String(e.stack || e).split("\n").slice(0, 3).join("\n    "));
  }
};

caso("Lo primero que se lee es en qué gastas más (al céntimo con Categorías), detrás lo que más sube", () => {
  const M = motor(Date.parse("2026-11-21T11:00:00Z"));
  const s = base({
    expenses: [
      g("a1", 2026, 9, 2, 180.5, "super"),
      g("a2", 2026, 9, 9, 29.96, "suscripciones"),
      g("b1", 2026, 10, 4, 210.25, "super"),
      g("b2", 2026, 10, 9, 74.95, "suscripciones"),
      g("c1", 2026, 11, 4, 95, "super"),
      // No cuentan en Categorías: ingreso, traspaso/inversión, otro banco y posible duplicado.
      g("n1", 2026, 10, 5, -900, "ingreso"),
      g("n2", 2026, 10, 6, 400, "inversion"),
      g("n3", 2026, 10, 7, 350, "ocio", { ent: "caixabank", source: "ob:caixabank" }),
      g("n4", 2026, 10, 8, 500, "ocio", { possibleDup: true }),
    ],
  });
  const d = M.chatCifras.gasto(s);
  const r = di(s, M);
  const txt = frase(r.frase);

  assert.equal(d.id, "super", "la categoría principal es en la que más se gasta, no la que más sube");
  assert.equal(ct(d.vals[d.en]), enGastos(s, "2026-10", "super", M), "cuadra al céntimo con Categorías");
  assert.equal(d.subeId, "suscripciones", "la mayor subida se conserva aparte");
  assert.equal(ct(d.sube), 4499, "subida exacta de suscripciones");
  assert.equal(euros(r.frase)[0], 21025, "el primer importe leído es el del gasto mayor");
  assert.match(txt, /octubre/i, "dice de qué mes es");
  assert.ok(txt.indexOf("Supermercado") < txt.indexOf("Suscripciones"), "primero en qué gasta más, detrás lo que más sube");
});

caso("Seis meses [20, 20, 170, 360, 285, 365] (último en curso): no resalta 285 y avisa de diciembre", () => {
  const M = motor(Date.parse("2026-12-28T11:00:00Z"));
  const montos = [
    [7, 20],
    [8, 20],
    [9, 170],
    [10, 360],
    [11, 285],
    [12, 365],
  ];
  const s = base({
    expenses: montos.map(([m, v], i) => g("m" + i, 2026, m, 2, v, "super")),
  });
  const d = M.chatCifras.gasto(s);
  const r = di(s, M);
  const b = r.tarjeta.barras;
  const txt = frase(r.frase);

  assert.equal(d.id, "super");
  assert.equal(ct(d.vals[d.en]), 28500, "último mes cerrado: noviembre = 285 €");
  assert.equal(ct(d.cursoPasa), 36500, "diciembre ya pasa de noviembre");
  assert.notEqual(d.yms[b.sel], "2026-11", "NO resalta noviembre (285) como si fuera el pico");
  assert.equal(d.yms[b.sel], "2026-12", "resalta el pico real (diciembre, 365)");
  assert.equal(ct(b.al(b.sel).cifra), enGastos(s, "2026-12", "super", M), "cifra de la barra resaltada cuadra con Categorías");
  assert.match(txt, /noviembre/i);
  assert.match(txt, /diciembre.*ya llevas.*365/i, "avisa de que diciembre ya pasa del último cerrado");

  // También si el mes en curso NO supera a noviembre: [20, 20, 170, 360, 285, 100] tampoco resalta 285.
  const s2 = base({
    expenses: [
      [7, 20],
      [8, 20],
      [9, 170],
      [10, 360],
      [11, 285],
      [12, 100],
    ].map(([m, v], i) => g("k" + i, 2026, m, 2, v, "super")),
  });
  const r2 = di(s2, M);
  assert.equal(r2.datos.cursoPasa, null);
  assert.notEqual(r2.datos.yms[r2.tarjeta.barras.sel], "2026-11", "tampoco resalta 285 cuando octubre (360) es mayor");
  assert.equal(r2.datos.yms[r2.tarjeta.barras.sel], "2026-10", "resalta octubre (360)");
});

caso("En enero mira los seis últimos meses y avisa si enero ya pasa de diciembre", () => {
  const ENE = motor(Date.parse("2027-01-25T11:00:00Z"));
  const s = base({
    expenses: [
      g("a1", 2026, 8, 2, 40, "super"),
      g("a2", 2026, 9, 2, 60, "super"),
      g("a3", 2026, 10, 2, 80, "super"),
      g("a4", 2026, 11, 2, 90, "super"),
      g("a5", 2026, 12, 2, 120, "super"),
      g("a6", 2027, 1, 10, 150, "super"),
    ],
  });
  const d = ENE.chatCifras.gasto(s);
  const r = di(s, ENE);
  assert.equal(d.yms.length, 6);
  assert.equal(d.yms[0], "2026-08");
  assert.equal(d.yms[d.en], "2026-12");
  assert.equal(ct(d.cursoPasa), 15000);
  assert.equal(d.yms[r.tarjeta.barras.sel], "2027-01");
  assert.match(frase(r.frase), /enero.*ya llevas.*150/i);
});

caso("Un solo mes de datos y sin datos: responde sin inventar", () => {
  const M = motor(Date.parse("2026-11-21T11:00:00Z"));
  const uno = di(base({ expenses: [g("u1", 2026, 11, 4, 45.67, "super")] }), M);
  assert.equal(uno.datos.id, "super");
  assert.equal(uno.datos.comparados, false);
  assert.equal(uno.tarjeta.barras, undefined);
  assert.equal(euros(uno.frase)[0], 4567);

  const vacio = di(base({ expenses: [] }), M);
  assert.equal(vacio.datos.id, null);
  assert.equal(vacio.tarjeta.cifra, null);
  assert.deepEqual(euros(vacio.frase), []);
});

caso("Empates en cabeza y en subida: deterministas y sin esconder ninguna categoría", () => {
  const M = motor(Date.parse("2026-11-21T11:00:00Z"));
  const s = base({
    expenses: [
      g("a1", 2026, 9, 2, 50, "ocio"),
      g("a2", 2026, 9, 2, 50, "super"),
      g("b1", 2026, 10, 4, 120, "ocio"),
      g("b2", 2026, 10, 4, 120, "super"),
      g("c1", 2026, 11, 4, 20, "ocio"),
    ],
  });
  const r = di(s, M);
  const txt = frase(r.frase);
  assert.deepEqual(JSON.parse(JSON.stringify(r.datos.empate)), ["ocio", "super"]);
  assert.match(txt, /Ocio/);
  assert.match(txt, /Supermercado/);
  assert.equal(euros(r.frase)[0], 12000);
});

caso("Importes sin cambio de moneda: salen «—» y no se inventan", () => {
  const M = motor(Date.parse("2026-11-21T11:00:00Z"));
  // Solo compras sin cambio conocido (bankTx con origCur y amount 0).
  const soloFx = base({
    expenses: [],
    bankTx: [{ id: "tx1", ent: "sabadell", date: "2026-11-10", amount: 0, origAmount: 80, origCur: "GBP", merchant: "Tienda UK" }],
  });
  const r1 = di(soloFx, M);
  assert.equal(r1.datos.id, null);
  assert.equal(r1.datos.sinCambio, 1);
  assert.equal(r1.tarjeta.cifra, null, "sin cambio de moneda → cifra null (se pinta «—»)");
  assert.deepEqual(euros(r1.frase), [], "no se inventa ningún importe en euros");
  assert.match(frase(r1.frase), /cambio/i);

  // También si viene en expenses con origCur y amount 0.
  const soloFxExp = base({
    expenses: [g("fx1", 2026, 10, 5, 0, "super", { origAmount: 55, origCur: "USD" })],
  });
  const r2 = di(soloFxExp, M);
  assert.equal(r2.datos.id, null);
  assert.equal(r2.datos.sinCambio, 1);
  assert.equal(r2.tarjeta.cifra, null);

  // Con gastos en euros + una compra sin cambio: la cifra cuadra con Categorías y la nota avisa con «—».
  const mix = base({
    expenses: [g("e1", 2026, 10, 5, 90, "super")],
    bankTx: [{ id: "tx2", ent: "sabadell", date: "2026-10-12", amount: 0, origAmount: 40, origCur: "GBP", merchant: "Tienda UK" }],
  });
  const r3 = di(mix, M);
  assert.equal(ct(r3.tarjeta.barras.al(r3.tarjeta.barras.sel).cifra), 9000);
  assert.match(String(r3.tarjeta.nota || ""), /—/);
});

caso("Textos cortos y propios en los tres idiomas (es, en, ca)", () => {
  const montos = [
    [7, 20],
    [8, 20],
    [9, 170],
    [10, 360],
    [11, 285],
    [12, 365],
  ];
  const s = base({
    expenses: montos.map(([m, v], i) => g("i" + i, 2026, m, 2, v, "super")),
  });
  const out = {};
  for (const lang of ["es", "en", "ca"]) {
    const M = motor(Date.parse("2026-12-28T11:00:00Z"), lang);
    const r = di(s, M);
    out[lang] = frase(r.frase);
    assert.ok(out[lang].length > 10 && out[lang].length < 180, lang + " frase corta");
    assert.ok(!/\{[a-z]+\}/.test(out[lang]), lang + " sin placeholders sin sustituir");
  }
  assert.notEqual(out.es, out.en, "en no cae al español");
  assert.notEqual(out.es, out.ca, "ca no cae al español");
  assert.notEqual(out.en, out.ca, "en y ca distintos");
});

if (fallos) {
  console.log(fallos + " casos en rojo");
  process.exit(1);
}
console.log("OK chat-preguntame-gasto");
