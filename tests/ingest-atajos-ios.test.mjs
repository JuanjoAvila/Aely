#!/usr/bin/env node
/**
 * ATAJOS DE iOS → ingest (2026-12-03). Contrato del cuerpo que manda la automatización
 * «Transacción» de Atajos (ver docs/ios/ATAJOS.md). Sin red: se ejecuta el handler REAL de
 * `supabase/functions/ingest/index.ts` con la base falsa de los vecinos (helpers/ingest-handler-fixture).
 *
 * Cuerpo del Atajo: { fuente:"wallet", titulo:<Comercio>, texto:<Importe>, evento:"ios-"+hash }.
 * SIN `fecha`: el servidor pone la hora de llegada. Una fecha ISO hoy se lee como 1970 (parseInt
 * de "2026-12-03T…" = 2026 ms); se deja documentado abajo para que nadie la añada sin arreglarlo.
 */
import assert from "node:assert/strict";
import { fakeDb, handlerJs, logic, makeHandler, post } from "./helpers/ingest-handler-fixture.mjs";

async function t(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); }
  catch (e) { console.error(`  ✗ ${name}`); throw e; }
}
const env0 = () => fakeDb({ state: { budget: 100 } });
const atajo = (comercio, importe, evento) => ({ fuente: "wallet", titulo: comercio, texto: importe, evento });
const filasGasto = (env) => env.rows.filter((r) => r.user_id === "user" && !String(r.source || "").includes("#dup"));

console.log("ingest-atajos-ios");

for (const [importeTxt, esperado] of [
  ["12,50 €", 12.5],
  ["12,50 €", 12.5],          // iOS en castellano pone espacio duro antes del €
  ["1.234,56 €", 1234.56],
  ["€12.50", 12.5],                // iPhone en inglés
  ["€1,234.56", 1234.56],
]) {
  await t(`importe «${importeTxt}» → ${esperado} €`, async () => {
    const env = env0();
    const r = await post(env, atajo("MERCADONA", importeTxt, "ios-" + esperado.toString().replace(".", "_")));
    assert.equal(r.status, 200);
    assert.equal(r.data.ok, true);
    assert.equal(r.data.tipo, "gasto");
    assert.equal(r.data.importe, esperado);
    assert.equal(filasGasto(env).length, 1);
    // Sin `fecha` el servidor usa la hora de llegada.
    assert.ok(Math.abs(new Date(r.data.fecha).getTime() - Date.now()) < 60_000);
  });
}

await t("comercio con tildes y comillas se guarda tal cual", async () => {
  const env = env0();
  const comercio = 'Café "La Ñora" – Cádiz';
  const r = await post(env, atajo(comercio, "3,20 €", "ios-tildes"));
  assert.equal(r.status, 200);
  assert.equal(r.data.comercio, comercio);
  assert.equal(filasGasto(env)[0].comercio, comercio);
  assert.equal(filasGasto(env)[0].ingest_event_id, "wallet:unknown:ios-tildes");
});

for (const [nombre, importeTxt] of [["0,00 €", "0,00 €"], ["vacío", ""], ["sin moneda", "12,50"]]) {
  await t(`importe ${nombre} → no se apunta`, async () => {
    const env = env0();
    const r = await post(env, atajo("MERCADONA", importeTxt, "ios-cero"));
    assert.equal(r.status, 200);
    assert.equal(r.data.skipped, true);
    assert.equal(r.data.error, "wallet: sin importe reconocible");
    assert.equal(env.rows.filter((x) => x.importe !== undefined).length, 0);
  });
}

await t("comercio vacío → no se apunta", async () => {
  const env = env0();
  const r = await post(env, atajo("", "12,50 €", "ios-sincomercio"));
  assert.equal(r.data.skipped, true);
  assert.equal(env.rows.filter((x) => x.importe !== undefined).length, 0);
});

await t("mismo `evento` dos veces → una sola fila (reintento del Atajo)", async () => {
  const env = env0();
  const b = atajo("MERCADONA", "12,50 €", "ios-0f3a9c");
  const a = await post(env, b);
  const r = await post(env, b);
  assert.equal(r.status, 200);
  assert.equal(r.data.dup, true);
  assert.equal(r.data.ack, a.data.ack);
  assert.equal(filasGasto(env).length, 1);
});

await t("dos compras iguales con `evento` distinto → dos filas", async () => {
  const env = env0();
  await post(env, atajo("MERCADONA", "12,50 €", "ios-aaa"));
  await new Promise((res) => setTimeout(res, 5));
  const r = await post(env, atajo("MERCADONA", "12,50 €", "ios-bbb"));
  assert.equal(r.data.ok, true);
  assert.notEqual(r.data.skipped, true);
  assert.equal(filasGasto(env).length, 2);
});

await t("`evento` con caracteres no válidos cae al camino viejo y esconde la 2ª compra igual", async () => {
  // Por eso el Atajo manda un HASH (solo [a-z0-9]) y no «fecha+comercio+importe» en claro.
  const env = env0();
  const a = await post(env, atajo("MERCADONA", "12,50 €", "ios-ok1"));
  // Sin esta pausa las dos llegan en el MISMO milisegundo la mitad de las veces: misma `fecha`,
  // el upsert choca con (user,fecha,importe,comercio) y sale «conflicto exacto» sin possibleDup.
  // Eso es el reloj de la base falsa, no el Atajo: en un iPhone dos compras no llegan a la vez.
  await new Promise((res) => setTimeout(res, 5));
  const r = await post(env, atajo("MERCADONA", "12,50 €", "2026-12-03 MERCADONA 12,50 €"));
  assert.notEqual(r.data.fecha ?? env.rows.at(-1).fecha, a.data.fecha);
  assert.equal(r.data.skipped, true);
  assert.equal(r.data.possibleDup, true);
  assert.equal(filasGasto(env).length, 1);
});

await t("`fecha` ISO se lee bien (antes caía en 1970; el Atajo igualmente NO la manda)", async () => {
  const env = env0();
  const r = await post(env, { ...atajo("MERCADONA", "1,00 €", "ios-iso"), fecha: "2026-12-03T10:00:00+01:00" });
  assert.equal(r.data.fecha.slice(0, 10), "2026-12-03");
  const ms = await post(env0(), { ...atajo("MERCADONA", "1,00 €", "ios-ms"), fecha: "1796295600000" });
  assert.equal(ms.data.fecha.slice(0, 10), "2026-12-03");
});

await t("sin token → 403; token desconocido → 403", async () => {
  for (const headers of [{}, { "x-ingest-token": "no-existe" }]) {
    const env = env0();
    const res = await makeHandler(env.db)(new Request("https://app.invalid/ingest", {
      method: "POST", headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(atajo("MERCADONA", "12,50 €", "ios-tok")),
    }));
    assert.equal(res.status, 403);
    assert.equal(env.rows.filter((x) => x.importe !== undefined).length, 0);
  }
});

await t("solo entra una clave registrada, haya lo que haya en los secretos del servidor", async () => {
  const intento = async (code, clave) => {
    const env = env0();
    const res = await makeHandler(env.db, logic, code, { INGEST_TOKEN: "clave-inventada", INGEST_USER_ID: "user" })(new Request("https://app.invalid/ingest", {
      method: "POST", headers: { "content-type": "application/json", "x-ingest-token": clave },
      body: JSON.stringify(atajo("MERCADONA", "12,50 €", "ios-secreto")),
    }));
    return { status: res.status, filas: filasGasto(env).length };
  };
  assert.deepEqual(await intento(handlerJs, "clave-inventada"), { status: 403, filas: 0 });
  assert.deepEqual(await intento(handlerJs, "token"), { status: 200, filas: 1 });
  // Mutante: un handler que también mirase los secretos dejaría pasar la clave, y esto lo vería.
  const mutante = handlerJs.replace("let userId = tok?.user_id || null;",
    'let userId = tok?.user_id || (token === Deno.env.get("INGEST_TOKEN") ? Deno.env.get("INGEST_USER_ID") : null);');
  assert.notEqual(mutante, handlerJs, "el mutante no ha cambiado nada");
  assert.deepEqual(await intento(mutante, "clave-inventada"), { status: 200, filas: 1 });
});

console.log("ingest-atajos-ios: OK");
