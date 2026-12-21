#!/usr/bin/env node
/**
 * La app no abría con el WebView 113 de Android (auditoría del 13/12/2026).
 *
 * Con ICU 72 (WebView 113, Node 19.8.1 y 20.0.0) «en-CA» se escribe «12/13/2026» y «12/2026» en vez
 * de «2026-12-13» y «2026-12». La app partía ese texto por «-», salía NaN y el primer
 * `inicioDeMesMs` lanzaba RangeError. El texto de Intl es para leerlo, no para partirlo: lo que no
 * cambia entre versiones son las piezas de `formatToParts`.
 *
 * Aquí se impone el texto de ICU 72 sobre el Intl de esta máquina, se carga el código REAL y se
 * exige el mismo resultado que con el Intl de hoy. Las horas van fijas: no depende del día ni de la TZ.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const lee = (f) => fs.readFileSync(path.join(root, f), "utf8");
const tsJs = transformSync(lee("supabase/functions/_shared/presupuesto.ts"), { loader: "ts", format: "esm" }).code;
// El sufijo hace distinta la URL: cada carga estrena módulo, sin los formatters de la anterior.
const modulo = (js, n) => import("data:text/javascript;base64," + Buffer.from(js + "\n// " + n).toString("base64"));
const servidor = (n) => modulo(tsJs, n);
// widget.ts importa de presupuesto.ts: van juntos en un módulo, que desde un data: no hay rutas relativas.
const widgetJs = transformSync(lee("supabase/functions/_shared/presupuesto.ts") + "\n"
  + lee("supabase/functions/ingest/widget.ts").replace(/^import \{[\s\S]*?\} from "\.\.\/_shared\/presupuesto\.ts";/m, ""), { loader: "ts", format: "esm" }).code;
assert.ok(!/^import\b/m.test(widgetJs), "widget.ts importa algo más que presupuesto.ts: actualiza esta prueba");
const widget = (n) => modulo(widgetJs, "widget " + n);
const madridDaySrc = /const madridDay=(function\(\)\{[^\n]*\});/.exec(lee("src/modules/11-app-main.js"));
assert.ok(madridDaySrc, "11-app-main.js ya no define madridDay en una línea: actualiza esta prueba");

const DTF = Intl.DateTimeFormat, tlds = Date.prototype.toLocaleDateString;
const esCA = (l) => String(Array.isArray(l) ? l[0] : l) === "en-CA";
function imponeIcu72() {
  Intl.DateTimeFormat = class extends DTF {
    constructor(l, o) {
      super(l, o);
      if (!esCA(l)) return;
      // `format` es un getter del prototipo: se tapa en la instancia. `formatToParts` queda intacto.
      Object.defineProperty(this, "format", { value: (d) => {
        const p = {}; this.formatToParts(d).forEach((x) => { p[x.type] = x.value; });
        return [p.month, p.day, p.year].filter(Boolean).join("/");
      } });
    }
  };
  Date.prototype.toLocaleDateString = function (l, o) {
    return esCA(l) ? new Intl.DateTimeFormat(l, o).format(this) : tlds.call(this, l, o);
  };
}
function quitaIcu72() { Intl.DateTimeFormat = DTF; Date.prototype.toLocaleDateString = tlds; }

const ms = (s) => Date.parse(s);
const iso = (n) => new Date(n).toISOString();
const deudas = (restarPres) => ({ budget: 1000, accounts: [{ ent: "sabadell", role: "ambos" }], settings: {}, expenses: [], fixed: [], reservaLog: [],
  debts: [{ id: "d1", name: "Préstamo sintético", value: 12000, monthly: 260, months: 40, day: 5, asOf: 2026 * 12 + 4, account: "sabadell", restarPres }] });

/* Cada caso devuelve [lo que sale, lo que tiene que salir]. */
const inicios = {
  "día 1 a las 00:30 (aún 31 en UTC)": ["2026-08-31T22:30:00Z", "2026-08-31T22:00:00.000Z"],
  "31 a las 23:30": ["2026-08-31T21:30:00Z", "2026-07-31T22:00:00.000Z"],
  "marzo, tras adelantar la hora": ["2026-03-29T10:00:00Z", "2026-02-28T23:00:00.000Z"],
  "abril, primer mes en horario de verano": ["2026-04-01T10:00:00Z", "2026-03-31T22:00:00.000Z"],
  "octubre, tras atrasar la hora": ["2026-10-25T10:00:00Z", "2026-09-30T22:00:00.000Z"],
  "noviembre, primer mes en horario de invierno": ["2026-11-01T10:00:00Z", "2026-10-31T23:00:00.000Z"],
  "enero, con cambio de año": ["2026-12-31T23:30:00Z", "2026-12-31T23:00:00.000Z"],
};
const casos = {};
for (const [n, [cuando, sale]] of Object.entries(inicios)) {
  casos["01-i18n inicioDeMesMs: " + n] = ({ cli }) => [iso(cli.inicioDeMesMs(ms(cuando))), sale];
  casos["presupuesto.ts inicioDeMesMs: " + n] = ({ srv }) => [iso(srv.inicioDeMesMs(ms(cuando))), sale];
}
Object.assign(casos, {
  "01-i18n: cada zona lleva su mes": ({ cli }) => [
    ["America/New_York", "Europe/Madrid", "UTC"].map((z) => iso(cli.inicioDeMesMs(ms("2026-09-01T12:00:00Z"), z))),
    ["2026-09-01T04:00:00.000Z", "2026-08-31T22:00:00.000Z", "2026-09-01T00:00:00.000Z"]],
  "02-ui-shared netWorthPointOk: un día bueno vale y uno imposible no": ({ cli }) => [
    ["2026-09-01", "2026-02-30", "2026-12-14"].map((d) => cli.netWorthPointOk(d, 100, "2026-12-13")), [true, false, false]],
  "02-ui-shared netWorthSeries: días ISO y el gasto de las 00:30 en su día de Madrid": ({ cli }) => {
    const s = { accounts: [{ id: "a1", ent: "sabadell", name: "Cuenta sintética", value: 1000, role: "ambos" }], settings: {}, debts: [], fixed: [],
      investments: [], invHistory: [], assets: [], accountBalanceHistory: {}, reservaLog: [], oneoffs: [], flows: [],
      expenses: [{ id: "g1", date: "2026-12-10T23:30:00.000Z", amount: 25, category: "super", merchant: "Compra sintética", source: "manual", ent: "sabadell" },
        { id: "g2", date: "2026-12-08T12:00:00.000Z", amount: 10, category: "super", merchant: "Otra sintética", source: "manual", ent: "sabadell" }] };
    const serie = cli.netWorthSeries(s, { today: "2026-12-13", liquid: 1000, invested: 0, debtTotal: 0 });
    return [serie.slice(-4).map((p) => p.day), ["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"], JSON.stringify(serie)];
  },
  "08-motor-bank madridYmdParts": ({ cli }) => [
    Object.assign({}, cli.madridYmdParts(ms("2026-08-31T22:30:00Z"))), { y: 2026, m: 9, d: 1, ym: "2026-09" }],
  "08-motor-bank closedMonthWindow y 02-ui-shared netWorthDay": ({ cli }) => {
    const w = cli.closedMonthWindow(ms("2026-12-31T23:30:00Z"));
    return [[w.dayOfMonth, w.closedYm, w.closedMonth, w.closedYear, cli.netWorthDay(ms("2026-12-31T23:30:00Z"))], [1, "2026-12", 11, 2026, "2027-01-01"]];
  },
  "11-app-main madridDay: el día civil de Madrid, en ISO": ({ cli }) => {
    // Vive dentro de App, que no se puede cargar sin navegador: se evalúa su línea tal cual en el mismo
    // ámbito que el resto del código, con el reloj parado a las 00:30 de Madrid.
    const fija = "(function(){ const D=globalThis.Date; globalThis.Date=class extends D{ constructor(...a){ a.length?super(...a):super(" + ms("2026-08-31T22:30:00Z")
      + "); } static now(){ return " + ms("2026-08-31T22:30:00Z") + "; } }; try{ return (" + madridDaySrc[1] + ")(); }finally{ globalThis.Date=D; } })()";
    return [vm.runInContext(fija, cli), "2026-09-01"];
  },
  "presupuesto.ts reservadoDeudas: la cuota del mes se aparta": ({ srv }) => {
    const ahora = ms("2026-11-21T12:00:00Z"), ini = ms("2026-10-31T23:00:00Z");
    return [[srv.reservadoDeudas(deudas(true), ini, ahora), srv.reservadoDeudas(deudas(false), ini, ahora)], [260, 0]];
  },
});

/* Widget de Mi ciclo: el ciclo termina mañana a las 00:00 de Madrid (`tomorrow`, sin exportar: sale en `diag.end`). */
const cicloDe = (ahora) => {
  const start = ahora - 5 * 86400000;
  const nomina = { id: "n1", fecha: iso(start), importe: -1500, comercio: "Nomina sintetica", cat: "nomina", source: "ob:sabadell#refnomina" };
  const pago = { id: "p1", fecha: iso(ahora - 60000), importe: 25, comercio: "Compra sintetica", cat: "super", source: "ob:sabadell#refpago" };
  return { start, filas: [nomina, pago], nomina };
};
function fotoCiclo(wid, ahora) {
  const { start, filas, nomina } = cicloDe(ahora), diag = {};
  const data = { budget: 1000, accounts: [{ ent: "sabadell", role: "diario", spendFrom: true }], settings: { budgetCycle: true, expenseBanks: ["sabadell"] },
    widgetPeriod: { v: 2, kind: "ciclo", start, anchor: wid.claveComoLaApp(nomina), scope: "" } };
  const foto = () => wid.widgetSnapshot(data, filas, ahora, { id: "p1", event: "sintetico", key: "sintetica" }, undefined, diag);
  foto(); data.widgetPeriod.scope = diag.edgeScope;   // la primera pasada dice el alcance que la app habría escrito
  return { foto: foto(), diag };
}
for (const [n, [cuando, sale]] of Object.entries({
  "a mediodía": ["2026-12-13T12:00:00Z", "2026-12-13T23:00:00.000Z"],
  "a las 00:30 de Madrid (aún ayer en UTC)": ["2026-08-31T22:30:00Z", "2026-09-01T22:00:00.000Z"],
  "la víspera de adelantar la hora": ["2026-03-28T12:00:00Z", "2026-03-28T23:00:00.000Z"],
  "el día que se atrasa la hora": ["2026-10-25T10:00:00Z", "2026-10-25T23:00:00.000Z"],
  "en Nochevieja": ["2026-12-31T12:00:00Z", "2026-12-31T23:00:00.000Z"],
})) casos["ingest/widget.ts Mi ciclo, fin del ciclo " + n] = ({ wid }) => [iso(fotoCiclo(wid, ms(cuando)).diag.end), sale];
casos["ingest/widget.ts Mi ciclo: hay foto y lleva el gasto"] = ({ wid }) => {
  const { foto, diag } = fotoCiclo(wid, ms("2026-12-13T12:00:00Z"));
  return [[diag.motivo, foto && foto.periodKind, foto && foto.spent, foto && foto.budget], ["ok", "ciclo", 25, 1000]];
};

function corre(entorno) {
  const out = {};
  for (const [n, fn] of Object.entries(casos)) {
    try { const [sale, espera, extra] = fn(entorno); out[n] = { sale, espera, extra }; }
    catch (e) { out[n] = { error: e.name + ": " + e.message }; }
  }
  return out;
}

console.log("fecha-icu72");
const hoy = corre({ cli: loadPureLogicFromFile(), srv: await servidor("hoy"), wid: await widget("hoy") });
let icu72;
imponeIcu72();
try {
  // Sin esto la prueba podría salir verde por no estar imponiendo nada.
  assert.equal(new Intl.DateTimeFormat("en-CA", { timeZone: "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(0), "01/01/1970");
  assert.equal(new Date(0).toLocaleDateString("en-CA", { timeZone: "UTC", year: "numeric", month: "2-digit" }), "01/1970");
  icu72 = corre({ cli: loadPureLogicFromFile(), srv: await servidor("icu72"), wid: await widget("icu72") });
} finally { quitaIcu72(); }

const plano = (x) => JSON.parse(JSON.stringify(x));
let rojos = 0;
for (const n of Object.keys(casos)) {
  const modo = [["Intl de hoy", hoy[n]], ["ICU 72", icu72[n]]].map(([quien, r]) => {
    if (r.error) return quien + ": " + r.error;
    try { assert.deepEqual(plano(r.sale), plano(r.espera)); return null; }
    catch (_) { return quien + ": sale " + JSON.stringify(r.sale) + " y tenía que salir " + JSON.stringify(r.espera); }
  }).filter(Boolean);
  if (!modo.length && hoy[n].extra !== icu72[n].extra) modo.push("ICU 72: el resultado entero no es el de hoy");
  if (modo.length) rojos++;
  console.log((modo.length ? "  ✗ " : "  ✓ ") + n + (modo.length ? "\n      " + modo.join("\n      ") : ""));
}
assert.equal(rojos, 0, rojos + " de " + Object.keys(casos).length + " casos en rojo");
console.log("fecha-icu72: " + Object.keys(casos).length + " casos iguales con ICU 72 y con el Intl de hoy");
