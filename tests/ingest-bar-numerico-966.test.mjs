#!/usr/bin/env node
/**
 * #966: EL BAR «1801086» OTRA VEZ (09/12/2026 ~09:30, 8,20 €). Textos LITERALES de su móvil:
 *   · Trade Republic — título «1801086», texto «Gastaste 8,20 € en 1801086.» (con punto final)
 *   · Google Wallet  — título «1801086», texto «8,20 € con Trade Republic Visa Card ••9116»
 * BD en solo lectura (09:26 UTC): ni fila, ni `ingest_skip`, ni error de su cuenta desde las 08:15,
 * y las dos notis seguían en la barra cuando abrió la app a las 10:01. Al servidor no llegó nada.
 *   1) servidor: los dos textos entran UNA vez y con el MISMO comercio. El punto final de la frase
 *      de TR se colaba en el nombre («1801086.») y lo separaba del de Wallet y de su alias.
 *   2) lector: el barrido de lo que sigue en la barra corre también al volver a la app, no solo al
 *      reconectar (si Android no llega a desenlazarlo, `onListenerConnected` no vuelve a sonar).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { fakeDb, post, logic } from "./helpers/ingest-handler-fixture.mjs";

console.log("ingest-bar-numerico-966");
const now = Date.now() - 3600000;
const tr = { fuente: "tr", titulo: "1801086", texto: "Gastaste 8,20 € en 1801086.", fecha: String(now), evento: "ev966_tr" };
const wa = { fuente: "wallet", titulo: "1801086", texto: "8,20 € con Trade Republic Visa Card ••9116", fecha: String(now + 800), evento: "ev966_wa" };

for (const nativeTwins of [false, true]) for (const orden of [[tr, wa], [wa, tr]]) {
  const env = fakeDb({ nativeTwins, uuidIds: true });
  const r1 = await post(env, orden[0]), r2 = await post(env, orden[1]);
  assert.equal(r1.status, 200); assert.equal(r1.data.tipo, "gasto");
  assert.equal(r2.data.dup, true, "el segundo aviso es el mismo pago");
  assert.equal(env.rows.length, 1);
  assert.equal(env.rows[0].importe, 8.2);
  assert.equal(env.rows[0].comercio, "1801086", "sin el punto de la frase, igual venga por TR o por Wallet");
}
// El punto solo se quita si es el de la frase: una abreviatura de una letra («S.A.») es del nombre.
assert.equal(logic.extraerComercio("Gastaste 3,00 € en PANADERIA S.A.", "x"), "PANADERIA S.A.");
assert.equal(logic.extraerComercio("Gastaste 3,00 € en MERCADONA.", "x"), "MERCADONA");
console.log("  ✓ servidor: TR + Wallet literales → un solo gasto de 8,20 € en «1801086», en ambos órdenes");

const read = (p) => fs.readFileSync(new URL("../android/app/src/main/java/com/micartera/app/" + p, import.meta.url), "utf8");
const cuerpo = (src, firma) => { const i = src.indexOf(firma); assert.ok(i >= 0, "falta " + firma); const a = src.indexOf("{", i); let d = 0;
  for (let j = a; j < src.length; j++) { if (src[j] === "{") d++; else if (src[j] === "}" && --d === 0) return src.slice(a, j + 1); } return ""; };
const lector = read("TrExpenseListener.java"), plugin = read("MiCarteraPlugin.java");
assert.match(cuerpo(plugin, "protected void handleOnResume()"), /TrExpenseListener\.barrerAlVolver\(\)/,
  "al volver a la app hay que barrer las notis de TR/Wallet que siguen en la barra");
const alVolver = cuerpo(lector, "static void barrerAlVolver()");
assert.match(alVolver, /barrerActivas\(\)/);
assert.match(alVolver, /BARRIDO_VOLVER_MS/, "con freno: abrir y cerrar la app no puede martillar ingest");
assert.match(cuerpo(lector, "public void onListenerConnected()"), /instancia = this/);
assert.match(cuerpo(lector, "public void onListenerDisconnected()"), /instancia = null/);
console.log("  ✓ lector: al volver a la app recoge las notis de TR/Wallet que quedaron en la barra");
