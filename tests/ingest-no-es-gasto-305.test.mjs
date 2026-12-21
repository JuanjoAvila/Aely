#!/usr/bin/env node
/**
 * i305 (18/12/2026): GASTOS INVENTADOS. Su pareja borró a mano gastos que no lo eran, uno con el
 * nombre «confirmación de pago». En Wallet el comercio es el TÍTULO y el título no se escanea en
 * busca de ruido (lo protege de «BAR STOP», 06/08): así que un aviso del canal de pagos cuyo título
 * es una CABECERA («Confirmación de pago», «Pago pendiente», «Preautorización», «Devolución»…) y que
 * trae un importe en el texto entraba como gasto con la cabecera de comercio, y además duplicaba el
 * pago de verdad que Wallet ya había avisado con su comercio. Textos inventados, con la forma de los
 * reales («<importe> con <tarjeta> ••1234»).
 */
import assert from "node:assert/strict";
import { fakeDb, post } from "./helpers/ingest-handler-fixture.mjs";

console.log("ingest-no-es-gasto-305");
const now = Date.now() - 3600000;
const wa = (titulo, texto, i) => ({ fuente: "wallet", titulo, texto, fecha: String(now + i * 700), evento: "ev305_" + i });

const cabeceras = [
  ["Confirmación de pago", "12,40 € con Visa CaixaBank ••1234"],
  ["Pago confirmado", "12,40 € con Visa CaixaBank ••1234"],
  ["Pago pendiente", "12,40 € con Visa CaixaBank ••1234"],
  ["Preautorización", "50,00 € con Visa CaixaBank ••1234"],
  ["Devolución", "12,40 € con Visa CaixaBank ••1234"],
  ["Reembolso", "12,40 € con Visa CaixaBank ••1234"],
  ["Pago rechazado", "12,40 € con Visa CaixaBank ••1234"],
  ["Payment confirmed", "€12.40 with Visa ••1234"],
  ["Confirmació de pagament", "12,40 € amb Visa ••1234"],
];
for (const nativeTwins of [false, true]) {
  for (const [i, [titulo, texto]] of cabeceras.entries()) {
    const env = fakeDb({ nativeTwins, uuidIds: true });
    const r = await post(env, wa(titulo, texto, i));
    assert.equal(r.status, 200);
    assert.equal(env.rows.length, 0, "«" + titulo + "» no es un comercio: no se apunta (" + JSON.stringify(env.rows.map((x) => x.comercio)) + ")");
  }
}

// El pago de verdad y su confirmación: UNA fila, con el comercio del pago.
for (const nativeTwins of [false, true]) {
  const env = fakeDb({ nativeTwins, uuidIds: true });
  await post(env, wa("MERCADONA", "12,40 € con Visa CaixaBank ••1234", 20));
  await post(env, wa("Confirmación de pago", "12,40 € con Visa CaixaBank ••1234", 21));
  assert.deepEqual(env.rows.map((x) => x.comercio), ["MERCADONA"]);
}

// Guardianes: un comercio de verdad que empieza parecido sigue entrando.
for (const titulo of ["PAGO DE LA PLAZA", "Bar La Confirmación", "DEVOLUCIONES SL"]) {
  const env = fakeDb({ nativeTwins: true, uuidIds: true });
  const r = await post(env, wa(titulo, "8,20 € con Visa ••1234", 30));
  assert.equal(r.data.tipo, "gasto", titulo + " es un comercio");
  assert.equal(env.rows.length, 1);
}
// TR: la preautorización y la devolución recibida ya se tiraban; que siga así.
for (const texto of ["Preautorización de 50,00 € en REPSOL", "Has recibido una devolución de 23,99 € de Amazon"]) {
  const env = fakeDb({ nativeTwins: true, uuidIds: true });
  await post(env, { fuente: "tr", titulo: "Trade Republic", texto, fecha: String(now), evento: "ev305_tr" });
  assert.equal(env.rows.length, 0, texto);
}

/* Y AL REVÉS (i305-ingest, 18/12): si la cabecera SÍ trae el comercio en el texto, es el aviso de un
   pago y cuenta UNA vez, como el «Pago confirmado: has gastado…» de TR. Si ese mismo pago ya estaba
   apuntado (mismo comercio e importe, cerca), es solo su confirmación y no se repite. */
for (const nativeTwins of [false, true]) {
  const solo = fakeDb({ nativeTwins, uuidIds: true });
  const r = await post(solo, wa("Pago confirmado", "Has pagado 9,90 € en LIDL", 40));
  assert.equal(r.data.tipo, "gasto", "cabecera con comercio en el texto: es un pago");
  assert.deepEqual(solo.rows.map((x) => x.comercio), ["LIDL"]);
  const doble = fakeDb({ nativeTwins, uuidIds: true });
  await post(doble, wa("LIDL", "9,90 € con Visa ••1234", 41));
  await post(doble, wa("Pago confirmado", "Has pagado 9,90 € en LIDL", 42));
  assert.deepEqual(doble.rows.map((x) => x.comercio), ["LIDL"], "la confirmación de un pago ya apuntado no se repite");
  // Dos cafés iguales de verdad, sin cabecera: siguen siendo dos.
  const cafes = fakeDb({ nativeTwins, uuidIds: true });
  await post(cafes, wa("BAR PACO", "1,50 € con Visa ••1234", 43));
  await post(cafes, wa("BAR PACO", "1,50 € con Visa ••1234", 44));
  assert.equal(cafes.rows.length, 2, "dos compras iguales por la misma puerta se conservan");
}
// TR con el importe DETRÁS del comercio (verificador i305, 18/12): el comercio sale limpio, sin
// arrastrar «12,40 €», y la confirmación de un pago ya apuntado por TR no lo repite.
for (const nativeTwins of [false, true]) {
  const env = fakeDb({ nativeTwins, uuidIds: true });
  const r = await post(env, { fuente: "tr", titulo: "Trade Republic", texto: "Confirmación de pago en MERCADONA 12,40 €", fecha: String(now), evento: "ev305_trc" });
  assert.equal(r.data.tipo, "gasto");
  assert.deepEqual(env.rows.map((x) => x.comercio), ["MERCADONA"], "el comercio no arrastra el importe");
}
console.log("  ok");
