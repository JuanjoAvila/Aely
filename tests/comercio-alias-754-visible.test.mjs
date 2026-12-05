#!/usr/bin/env node
// #754-6 paso 4b: el alias del comercio por código («1801086» -> «Bar Pepe») también se ve en
// Inicio y en la notificación propia del gasto («✓ Gasto apuntado»). Solo el texto mostrado: la
// fila sigue con el código y la noti conserva el código en su id y su deep-link.
// El widget no enseña nombres de comercio (solo cifras): no hay texto que cambiar.
import assert from "node:assert/strict";
import fs from "node:fs";
import { fakeDb, post } from "./helpers/ingest-handler-fixture.mjs";
const root = new URL("../", import.meta.url), read = (p) => fs.readFileSync(new URL(p, root), "utf8");

// 1) Servidor: devuelve el nombre a mostrar con el alias de app_state; el comercio sigue siendo el código.
const now = Date.now() - 3600000;
const tr = { fuente: "tr", titulo: "1801086", texto: "Gastaste 4,50 € en 1801086", fecha: String(now), evento: "ev754v_tr" };
const state = { accounts: [{ ent: "trade_republic", role: "diario" }], settings: {}, merchantAlias: { "1801086": "Bar Pepe" } };
{
  const env = fakeDb({ state, uuidIds: true });
  const r = await post(env, tr);
  assert.equal(r.status, 200); assert.equal(r.data.comercio, "1801086");
  assert.equal(r.data.comercio_visto, "Bar Pepe", "la noti propia debe decir el nombre que él le puso");
  assert.equal(env.rows[0].comercio, "1801086", "la fila conserva el código");
}
{
  const env = fakeDb({ uuidIds: true });
  const r = await post(env, { ...tr, evento: "ev754v_tr2" });
  assert.equal(r.data.comercio_visto, "1801086", "sin alias, el código");
}
{
  const env = fakeDb({ state: { ...state, merchantAlias: { "MERCADONA": "Super" } }, uuidIds: true });
  const r = await post(env, { ...tr, titulo: "MERCADONA", texto: "Gastaste 4,50 € en MERCADONA", evento: "ev754v_m" });
  assert.equal(r.data.comercio_visto, "MERCADONA", "solo comercios con código numérico");
}
console.log("  ✓ servidor: comercio_visto con el alias de app_state");

// 2) Lector nativo: los textos de la noti usan el nombre visto; id y deep-link, el código.
const java = read("android/app/src/main/java/com/micartera/app/TrExpenseListener.java");
assert.match(java, /String visto = r\.optString\("comercio_visto", comercio\);/);
for (const titulo of ["💰 Dinero recibido", "🔄 Bizum enviado apuntado", "✓ Gasto apuntado", "💥 Gasto tocho apuntado"]) {
  const i = java.indexOf('Notif.show(this, "' + titulo + '"'); assert.ok(i > 0, titulo);
  const linea = java.slice(i, java.indexOf("\n", i));
  assert.match(linea, /\+ visto,/, titulo + " enseña el alias");
}
assert.match(java, /String gotoTok = "exp\|" \+ importe \+ "\|" \+ comercio;/, "el deep-link sigue por código");
console.log("  ✓ lector: la noti propia dice el alias");

// 3) Inicio: «Últimos movimientos» enseña el alias.
const dash = read("src/modules/03-tab-dash.js");
assert.match(dash, /React\.createElement\("div",\{className:"nm"\}, comercioVisto\(e,state\.merchantAlias\)\|\|catName\(e\.category\)\)/);
console.log("  ✓ Inicio: últimos movimientos con el alias");
