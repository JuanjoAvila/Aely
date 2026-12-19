import assert from "node:assert/strict";
import { clasificarConMotivo } from "./ingest_logic.ts";

/* EL AVISO DE UN PAGO HECHO NO ES UNA PETICIÓN DE CONFIRMAR (i305-tr, 18/12/2026). «confirma»,
   «autoriza» y «aprueba» están en el ruido para tirar la petición del 3DS («Confirma el pago…»),
   pero se buscaban como trozo de texto: «Pago confirmado: has gastado 23,40 € en Repsol» picaba en
   «confirma» y el gasto se tiraba en silencio. Textos inventados con la forma de los avisos. */
const T = "Trade Republic";
const gastos = [
  "Pago confirmado: has gastado 23,40 € en Repsol",
  "Compra autorizada: has pagado 9,90 € en Mercadona",
  "Pago aprobado de 15,00 € en Lidl",
];
for (const x of gastos) assert.equal(clasificarConMotivo(x, T, "tr").tipo, "gasto", x);

// Lo que sí es una petición sigue fuera.
const ruido = [
  "Confirma el pago de 23,40 € en Repsol",
  "Autoriza la compra de 9,90 € en Mercadona",
  "Aprueba el pago de 15,00 € en la app",
  "Pendiente de confirmación: 30,00 € en Ikea",
];
for (const x of ruido) assert.equal(clasificarConMotivo(x, T, "tr").tipo, "ignorado", x);
console.log("ruido-palabra OK");
