/**
 * Servidor (widget) y app, con LAS MISMAS filas de la tabla `expenses`, dan la misma cifra.
 *
 * Por qué existe (gasto-711, 2026-12-08): una auditoría dejó apuntado «servidor 711,02 · app 85,61»
 * para el mismo usuario y el mismo mes. No era un bug de reglas: se comparó el `spent` (bruto) del
 * servidor con el `shown` (balance, modo neto) de la app. Con los datos reales, las dos vías dan
 * 711,02 de bruto y 85,61 de balance. El escenario de abajo imita ese caso (modo neto, TR de gasto
 * diario, plan de inversión, Saveback en tres apuntes, redondeo repetido, nómina, recibo de otro
 * banco) y compara CADA magnitud por su nombre, para que la confusión no se repita.
 *
 * La app entra por donde entra en el móvil: `expenseFromRow` + `mergeExpenses`. El servidor por
 * donde entra `ingest`: `filasComoLaApp` + `statsDelMes`. Ninguna de las dos se copia aquí.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ts = fs.readFileSync(path.join(root, "supabase/functions/_shared/presupuesto.ts"), "utf8");
const js = transformSync(ts, { loader: "ts", format: "esm" }).code;
const { statsDelMes, inicioDeMesMs, filasComoLaApp } = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
const cli = loadPureLogicFromFile();

console.log("widget-app-misma-fila");
const c = (n) => +Number(n).toFixed(2);
const nowMs = Date.parse("2026-12-08T12:00:00Z");
const desdeMs = inicioDeMesMs(nowMs);
const f = (day, h) => "2026-12-" + String(day).padStart(2, "0") + "T" + (h || "10") + ":00:00.000Z";
let n = 0;
const fila = (day, importe, cat, source, comercio, h) =>
  ({ id: "sint-" + (++n), fecha: f(day, h), importe, cat, source, comercio });

// Datos SINTÉTICOS: ni comercios ni importes de nadie.
const FILAS = [
  fila(1, 42.3, "super", "macrodroid", "Super Uno"),
  fila(1, -7.41, "inversion", "ob:trade_republic", "Saveback", "08"),
  fila(1, 7.41, "inversion", "ob:trade_republic", "Saveback", "09"),
  fila(1, 7.41, "inversion", "macrodroid", "Saveback", "11"),
  fila(2, 50, "inversion", "ob:trade_republic", "Plan de inversion"),
  fila(3, 15.18, "otros", "ob:trade_republic#dup", "Round up"),
  fila(3, 15.18, "inversion", "macrodroid", "Round up", "12"),
  fila(4, 120, "hogar", "ob:sabadell", "Recibo luz"),
  fila(5, 63.9, "restaurantes", "macrodroid", "Bar Dos"),
  fila(5, -600, "ingreso", "ob:trade_republic", "Nomina"),
  fila(6, 25, "ocio", "ob:revolut", "Cine"),
  fila(7, -20, "bizum", "ob:revolut", "Bizum recibido"),
];
const data = {
  budget: 1500,
  accounts: [
    { ent: "trade_republic", role: "diario" },
    { ent: "revolut", role: "diario" },
    { ent: "sabadell", role: "fijos" },
  ],
  settings: { expenseBanks: ["trade_republic", "revolut"], gTotalMode: "net" },
  reservaLog: [], deleted: [],
};

const srv = statsDelMes(filasComoLaApp(FILAS, data.deleted, [], "owner-synthetic", []), data, desdeMs);
const app = cli.monthBudgetStats(
  Object.assign({}, data, { expenses: cli.mergeExpenses([], FILAS.map(cli.expenseFromRow)).list }), nowMs);

for (const k of ["spent", "income", "shown"]) {
  assert.equal(c(srv[k]), c(app[k]), `${k}: servidor ${srv[k]} · app ${app[k]}`);
}
console.log(`  ✓ misma entrada, misma cifra: bruto ${c(srv.spent)} · ingresos ${c(srv.income)} · balance ${c(srv.shown)}`);

// Lo que confundió a la auditoría: en modo neto el bruto y el balance son números distintos
// y los dos son correctos. Comparar el bruto de un lado con el balance del otro «descuadra» siempre.
assert.notEqual(c(srv.spent), c(app.shown), "el escenario tiene que separar bruto y balance");
// Y las neutras (plan, Saveback, redondeo repetido) y el recibo del banco de fijos no cuentan.
assert.equal(c(srv.spent), c(42.3 + 63.9 + 25), "solo cuentan super, bar y cine");
console.log("  ✓ bruto ≠ balance en modo neto, y lo neutro queda fuera en los dos lados");
