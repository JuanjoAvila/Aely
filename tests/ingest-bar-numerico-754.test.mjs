#!/usr/bin/env node
/**
 * #754-6: EL BAR «1801086» (04/12/2026 10:03, 4,50 €). Dos avisos del MISMO pago:
 *   · Trade Republic — título «1801086», texto «Gastaste 4,50 € en 1801086»
 *   · Google Wallet  — título «1801086», texto «4,50 € con Trade Republic Visa Card ••9116»
 * Diagnóstico con la BD (solo lectura): a las 09:03 UTC no hay fila ni descarte (`ingest_skip`) de
 * NINGUNO de los dos, y 27 min después otra compra sí entró. El servidor no los rechazó: nunca le
 * llegaron. Dos apps distintas fallando a la vez = el lector estaba sordo (ColorOS lo desenchufa) y
 * al reconectar solo vaciaba la cola, sin mirar las notis que seguían en la barra. Aquí se fija:
 *   1) servidor real: los textos LITERALES entran UNA vez en cualquier orden (Wallet = duplicado);
 *   2) lector: al reconectar barre las notis activas de TR/Wallet por el mismo camino.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { fakeDb, post } from "./helpers/ingest-handler-fixture.mjs";

console.log("ingest-bar-numerico-754");
const now = Date.now() - 3600000;
const tr = { fuente: "tr", titulo: "1801086", texto: "Gastaste 4,50 € en 1801086", fecha: String(now), evento: "ev754_tr" };
const wa = { fuente: "wallet", titulo: "1801086", texto: "4,50 € con Trade Republic Visa Card ••9116", fecha: String(now + 800), evento: "ev754_wa" };

for (const nativeTwins of [false, true]) for (const orden of [[tr, wa], [wa, tr]]) {
  const env = fakeDb({ nativeTwins, uuidIds: true });
  const r1 = await post(env, orden[0]), r2 = await post(env, orden[1]);
  assert.equal(r1.status, 200); assert.equal(r1.data.tipo, "gasto");
  assert.equal(r2.data.dup, true, "el segundo aviso es el mismo pago");
  assert.equal(env.rows.length, 1);
  assert.equal(env.rows[0].importe, 4.5); assert.equal(env.rows[0].comercio, "1801086");
}
console.log("  ✓ servidor: TR + Wallet literales → un solo gasto de 4,50 € en «1801086», en ambos órdenes");

const java = fs.readFileSync(new URL("../android/app/src/main/java/com/micartera/app/TrExpenseListener.java", import.meta.url), "utf8");
const cuerpo = (firma) => { const i = java.indexOf(firma); assert.ok(i >= 0, "falta " + firma); const a = java.indexOf("{", i); let d = 0;
  for (let j = a; j < java.length; j++) { if (java[j] === "{") d++; else if (java[j] === "}" && --d === 0) return java.slice(a, j + 1); } return ""; };
const conectado = cuerpo("public void onListenerConnected()");
assert.match(conectado, /barrerActivas\(\)/, "al reconectar hay que barrer las notis que siguen en la barra");
const barrido = cuerpo("private void barrerActivas()");
assert.match(barrido, /getActiveNotifications\(\)/);
assert.match(barrido, /handleNotiGasto\(sbn, "tr"\)/, "TR por el mismo camino que en vivo");
assert.match(barrido, /esPagoDeWallet\(sbn\)[\s\S]*handleNotiGasto\(sbn, "wallet"\)/, "Wallet con el mismo filtro de canal");
assert.match(barrido, /barrible\(/, "solo TR/Wallet y recientes");
assert.match(cuerpo("static boolean barrible("), /BARRIDO_MS/);
console.log("  ✓ lector: al reconectar recoge las notis de TR/Wallet que quedaron en la barra");
