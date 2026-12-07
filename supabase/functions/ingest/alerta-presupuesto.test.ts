import { assertEquals } from "jsr:@std/assert";
import { alertaDePresupuesto } from "./widget.ts";

/* #860 (07/12): a Gis le llegó «80 % del presupuesto» sin llegar al 50 % en Inicio. La alerta en frío
   comparaba el GASTO BRUTO del mes natural (statsDelMes en modo split), pero Inicio compara gasto
   menos ingresos sin la nómina (modo "mes", 26/10) o el neto de Mi ciclo. La foto v2 del widget ya
   calcula la cifra de Inicio: la alerta tiene que salir de ella. */
const legacy = { budget: 500, against: 420 }; // bruto: 84 %
const foto = { contract: 2, budget: 500, against: 220, againstDelta: 30, counts: 1 }; // Inicio: 44 %

Deno.test("#860 la alerta usa la cifra de Inicio (widget v2), no el bruto del mes", () => {
  assertEquals(alertaDePresupuesto(30, true, foto, legacy), null);
});
Deno.test("#860 con la cifra de Inicio cruzando el 80 % sí avisa", () => {
  const a = alertaDePresupuesto(30, true, { ...foto, against: 410 }, legacy);
  assertEquals(a, { kind: "p80", monthSpent: 410, budget: 500 });
});
Deno.test("#860 sin foto, la cifra que trae ingest (regla del mes de Inicio) decide", () => {
  assertEquals(alertaDePresupuesto(30, true, null, { budget: 500, against: 220 }), null);
  assertEquals(alertaDePresupuesto(30, true, null, { budget: 500, against: 410 })?.kind, "p80");
});
Deno.test("#860 el gasto tocho sigue avisando cuando no cruza umbral", () => {
  assertEquals(alertaDePresupuesto(120, true, foto, legacy), { kind: "big", monthSpent: 220, budget: 500 });
});
Deno.test("#860 lo que no mueve el presupuesto no avisa", () => {
  assertEquals(alertaDePresupuesto(30, false, { ...foto, against: 410, counts: 0 }, legacy), null);
});
Deno.test("#860 umbrales: 50, 95 y superado con la foto", () => {
  assertEquals(alertaDePresupuesto(30, true, { ...foto, against: 260 }, legacy)?.kind, "p50");
  assertEquals(alertaDePresupuesto(30, true, { ...foto, against: 480 }, legacy)?.kind, "p95");
  assertEquals(alertaDePresupuesto(30, true, { ...foto, against: 510 }, legacy)?.kind, "over");
});
