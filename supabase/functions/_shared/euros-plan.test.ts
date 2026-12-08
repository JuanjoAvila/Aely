import assert from "node:assert/strict";
import { importePlanTR } from "./ingest_logic.ts";

/* LECTOR DE EUROS DEL PLAN DE TR (`RE_EUROS`, revisión de Grok del 07/12). El importe del plan va
   directo al dinero invertido de la cartera: una cifra mal leída es un número inventado.
   Lo que ya entraba bien (formas de TR de #684c, `tests/tr-plan-notis.test.mjs`) sigue aquí para que
   el arreglo no lo rompa; en especial «for €50.00 at €121.27 per share», que dice que el bueno NO es
   «el último» (hipótesis de la revisión): es el que no es precio por acción. */
const T = "Savings plan executed";
const casos: Array<[string, number]> = [
  // ya iban bien
  ["Has invertido 50 € en Vanguard FTSE All-World. Próxima ejecución: 02/01.", 50],
  ["You invested €50 in Vanguard FTSE All-World. Next execution: 02/01.", 50],
  ["Bought 0.4123 shares of FTSE All-World for €50.00 at €121.27 per share", 50],
  ["Se han invertido 1.250 € en tu plan de inversión de Core MSCI World.", 1250],
  ["Plan ejecutado el 07.12.2026 por 50 €", 50],
  ["Plan de inversión ejecutado: aportación a tu plan 50 €", 50],
  // (a) el precio por acción delante del importe
  ["Sparplan ausgeführt: 0,2345 Stück zu je 213,22 € gekauft. Gesamt 50,00 €", 50],
  ["Plan de inversión ejecutado. Precio 213,22 €, importe 50 €", 50],
  ["Plan ejecutado: 0,23 acciones a 213,22 € por acción, total 50,00 €", 50],
  ["Plan ejecutado: 0,5 acciones a 100,00 €, total 50,00 €", 50],
  ["Sparplan ausgeführt: 0,2345 Aktien je 213,22 €, Gesamt 50,00 €", 50],
  ["Sparplan ausgeführt: 213,22 € je Aktie, Gesamt 50,00 €", 50],
  // un «a»/«je» suelto NO es precio (regresión 08/12: daban 0)
  ["Tu plan de ahorro a 50 € se ejecutó", 50],
  ["Ejecutado a 50 € cada mes", 50],
  ["Sparplan ausgeführt: je Monat 50 €", 50],
  ["Sparplan ausgeführt: 50 € je Monat", 50],
  ["Your savings plan at €50 was executed", 50],
  ["Plan d'investissement exécuté à 50 €", 50],
  // (b) sin límite izquierdo cortaba un número por la mitad
  ["Plan ejecutado x1234,567 €", 0],
  ["Plan ejecutado 213,2234 €", 0],
  // (c) miles con espacio o espacio duro
  ["Plan de inversión ejecutado por 1 000,00 €", 1000],
  ["Plan de inversión ejecutado por € 1\u00a0000,00", 1000],
  // (d) «EUR 50», «50 euros», «50 EURO»
  ["Plan de inversión ejecutado: EUR 50", 50],
  ["Has invertido 50 euros en tu plan", 50],
  ["Sparplan ausgeführt: 50 EURO", 50],
];
Deno.test("RE_EUROS: el importe del plan de TR, no el precio ni medio número", () => {
  const mal = casos.filter(([tx, eur]) => importePlanTR(tx, T) !== eur)
    .map(([tx, eur]) => `${tx} → ${importePlanTR(tx, T)} (esperado ${eur})`);
  assert.deepEqual(mal, []);
});
