/**
 * Col.1 #8 (política de Play, datos sensibles): antes de abrir el ajuste de Android de «Acceso a
 * notificaciones» se enseña el aviso destacado (qué lee, para qué, qué sale del móvil) y hace falta
 * un «Aceptar» explícito. Sin él, el ajuste NO se abre. Con él guardado, no se vuelve a preguntar.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const L = loadPureLogicFromFile();
assert.equal(typeof L.pedirAccesoNotis, "function", "falta pedirAccesoNotis");

const mkStore = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };
const mkNat = () => { const n = { abierto: 0, openNotifAccess() { n.abierto++; return Promise.resolve(); } }; return n; };

// 1) «Ahora no» → no se abre Android ni se guarda nada.
{
  const store = mkStore(), nat = mkNat(); let visto = null;
  const r = await L.pedirAccesoNotis(nat, { store, ask: (o) => { visto = o; return Promise.resolve(false); } });
  assert.equal(r, false); assert.equal(nat.abierto, 0, "sin consentimiento NO se abre el ajuste");
  assert.equal(store.m.size, 0, "cancelar no guarda consentimiento");
  assert.ok(visto && visto.title && visto.ok && visto.cancel, "el aviso tiene título y dos botones");
  assert.equal(visto.points.length, 3, "qué lee / para qué / qué sale del móvil");
  for (const [h, b] of visto.points) assert.ok(h && b && h !== b, "cada punto con texto propio");
}
// 2) Cerrar el diálogo sin respuesta (null/undefined) cuenta como no.
{
  const store = mkStore(), nat = mkNat();
  assert.equal(await L.pedirAccesoNotis(nat, { store, ask: () => Promise.resolve(null) }), false);
  assert.equal(nat.abierto, 0);
}
// 3) «Aceptar» → se guarda y se abre; la segunda vez no se pregunta.
{
  const store = mkStore(), nat = mkNat(); let preguntas = 0;
  const ask = () => { preguntas++; return Promise.resolve(true); };
  assert.equal(await L.pedirAccesoNotis(nat, { store, ask }), true);
  assert.equal(nat.abierto, 1); assert.equal(L.notisConsentido(store), true);
  assert.equal(JSON.parse(store.getItem("mc_notis_consent")).ok, true);
  await L.pedirAccesoNotis(nat, { store, ask });
  assert.equal(preguntas, 1, "con consentimiento guardado no se repite el aviso");
  assert.equal(nat.abierto, 2);
}
// 4) Consentimiento corrupto no cuenta; sin puente nativo no hace nada; un fallo nativo no rompe.
{
  const store = mkStore(); store.setItem("mc_notis_consent", "{roto");
  assert.equal(L.notisConsentido(store), false);
  assert.equal(await L.pedirAccesoNotis(null, { store, ask: () => { throw new Error("no debe preguntar"); } }), false);
  const nat = { openNotifAccess: () => Promise.reject(new Error("x")) };
  assert.equal(await L.pedirAccesoNotis(nat, { store: mkStore(), ask: () => Promise.resolve(true) }), true);
}
// 5) Textos en es/en/ca y ningún sitio abre el ajuste de Android saltándose el aviso.
{
  const i18n = readFileSync(join(root, "src/modules/01-i18n.js"), "utf8");
  for (const k of ["nc_title", "nc_reads", "nc_why", "nc_out", "nc_ok", "nc_no"]) {
    assert.equal((i18n.match(new RegExp("[ {,]" + k + ":", "g")) || []).length, 3, k + " en es/en/ca");
  }
  const fuentes = ["02-ui-shared.js", "10-app-components.js", "11-app-main.js", "03-tab-dash.js", "14-v4-screens.js"]
    .map((f) => readFileSync(join(root, "src/modules", f), "utf8")).join("\n");
  assert.doesNotMatch(fuentes, /nat\.openNotifAccess\(\)/, "openNotifAccess solo vía pedirAccesoNotis");
}
console.log("ok: acceso a notificaciones solo tras aviso destacado y Aceptar");
