import assert from "node:assert/strict";
import { clasificarConMotivo, extraerComercio } from "./ingest_logic.ts";

/* TRES AVISOS DE TR QUE SE LEÍAN MAL (i305-tr F2, F4 y F5, 18/12/2026). Textos inventados con la
   forma de los avisos de TR. */
const T = "Trade Republic";

// F2: una devolución que abre la frase es dinero que VUELVE, no un gasto. Lo trae el banco.
for (const x of ["Devolución de 12,50 € de Amazon", "Devolució de 12,50 € d'Amazon", "Reembolso de 12,50 € de Amazon"]) {
  assert.equal(clasificarConMotivo(x, T, "tr").tipo, "ignorado", x);
}
// …pero una compra EN una tienda que se llama así sigue siendo gasto.
assert.equal(clasificarConMotivo("Has gastado 8,20 € en DEVOLUCIONES SL", T, "tr").tipo, "gasto");
assert.equal(extraerComercio("Has gastado 8,20 € en DEVOLUCIONES SL", T), "DEVOLUCIONES SL");

// F4: la coletilla de estado no es del nombre: «Ikea pendiente de confirmación» no casa con «Ikea».
for (const x of [
  "Has gastado 30,00 € en Ikea pendiente de confirmación",
  "Has gastado 30,00 € en Ikea (pendiente de confirmación)",
  "Has gastado 30,00 € en Ikea - pendiente de confirmación.",
  "You spent €30.00 at Ikea pending confirmation",
  "Has gastat 30,00 € en Ikea pendent de confirmació",
]) assert.equal(extraerComercio(x, T), "Ikea", x);
// Un nombre que lleva la palabra dentro no se recorta.
assert.equal(extraerComercio("Has gastado 9,00 € en BAR PENDIENTE", T), "BAR PENDIENTE");

// F5: en catalán la compra va «a» la tienda: «Has gastat 6,40 € a Caprabo».
assert.equal(extraerComercio("Has gastat 6,40 € a Caprabo", T), "Caprabo");
assert.equal(clasificarConMotivo("Has gastat 6,40 € a Caprabo", T, "tr").tipo, "gasto");
assert.equal(extraerComercio("Has pagat 3,10 € a BAR STOP", T), "BAR STOP");
assert.equal(clasificarConMotivo("Has pagat 3,10 € a BAR STOP", T, "tr").tipo, "gasto", "el comercio no se escanea");
// El «a» de un bizum no es un comercio: sigue su camino de siempre.
assert.equal(clasificarConMotivo("Has fet un Bizum de 5,00 € a Anna", T, "tr").tipo, "gasto_nocard");
console.log("tr-coletillas-305 OK");
