#!/usr/bin/env node
/**
 * IBKR: caducidad del token Flex (plan de brókers, pieza 5 — 01/12/2026).
 *
 * El token caduca (los pasos piden 1 año) y Flex solo lo dice cuando ya ha muerto. La tarjeta de
 * la conexión tiene que:
 *   1. Avisar 15 días antes con los días que quedan (y «mañana» el último).
 *   2. Si ya pasó la fecha o la lectura dio token muerto: decirlo y con qué fecha son los datos,
 *      nunca «al día».
 *   3. Si la última lectura falló por otra cosa (IBKR lento, 1018…), «sin actualizar desde…», no
 *      «al día»: antes enseñaba «al día · 3 nov» con datos de hace semanas.
 * Datos SINTÉTICOS (AGENTS §9).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const ctx = loadPureLogicFromFile();
const J = (x) => JSON.parse(JSON.stringify(x));
const ok = (name) => console.log(`  ✓ ${name}`);
console.log("ibkr-caducidad");

const NOW = Date.UTC(2026, 11, 1, 12);
const dia = 864e5;
const link = (extra = {}, meta = {}) => Object.assign({ broker: "ibkr", status: "active", last_sync: "2026-12-01T06:00:00.000Z", last_code: null,
  meta: Object.assign({ connectedAt: "2026-01-01T00:00:00.000Z", tokenExpiresAt: new Date(NOW + 200 * dia).toISOString() }, meta) }, extra);
const est = (l, local) => J(ctx.brkApiEstado(l, local || null, NOW));

assert.equal(typeof ctx.brkApiEstado, "function", "brkApiEstado existe");

/* 1. Lejos de caducar: al día. Pendientes, si las hay, mandan sobre «al día». */
assert.deepEqual(est(link()), { k: "bx_sub_on", x: "2026-12-01T06:00:00.000Z" });
assert.deepEqual(est(link(), { pend: [{ key: "A" }, { key: "B" }] }), { k: "bx_new_n", n: 2 });
ok("token lejos de caducar: al día (o lo pendiente)");

/* 2. A 15 días o menos: aviso con los días, por encima de lo pendiente. */
assert.deepEqual(est(link({}, { tokenExpiresAt: new Date(NOW + 15 * dia).toISOString() }), { pend: [{ key: "A" }] }), { k: "bx_tok_soon", n: 15, warn: true });
assert.deepEqual(est(link({}, { tokenExpiresAt: new Date(NOW + 16 * dia).toISOString() })).k, "bx_sub_on");
assert.deepEqual(est(link({}, { tokenExpiresAt: new Date(NOW + 20 * 3600e3).toISOString() })), { k: "bx_tok_1", n: 1, warn: true });
// Enlace de antes de la pieza 5 (sin fecha guardada): se estima con el alta + 365 días.
assert.deepEqual(est(link({}, { tokenExpiresAt: undefined, connectedAt: new Date(NOW - 355 * dia).toISOString() })), { k: "bx_tok_soon", n: 10, warn: true });
ok("aviso 15 días antes, «mañana» el último, y estimado para enlaces viejos");

/* 3. Fecha pasada aunque el servidor aún no lo sepa, o enlace caducado: nunca «al día». */
assert.deepEqual(est(link({}, { tokenExpiresAt: new Date(NOW - dia).toISOString() }), { asOf: "2026-11-28" }), { k: "bx_tok_gone", x: "2026-11-28", warn: true });
assert.deepEqual(est(link({ status: "expired", last_code: "flex_1012" }, { expiredAt: "2026-11-30T10:00:00.000Z" }), { asOf: "2026-11-27" }), { k: "bx_sub_exp_at", x: "2026-11-27", warn: true });
assert.deepEqual(est(link({ status: "expired" })), { k: "bx_sub_exp_at", x: "2026-12-01T06:00:00.000Z", warn: true }, "sin asOf, la última lectura buena");
assert.deepEqual(est(link({ status: "expired", last_sync: null })), { k: "bx_sub_exp", warn: true });
ok("caducado: lo dice y con la fecha de los datos");

/* 4. Lectura fallida por otra causa: «sin actualizar desde…». */
assert.deepEqual(est(link({ last_code: "flex_1019" })), { k: "bx_sub_stale", x: "2026-12-01T06:00:00.000Z", warn: true });
ok("fallo temporal: sin actualizar desde la última buena");

/* 5. Textos en los tres idiomas (en/ca salen del bundle al build: se miran en la fuente). */
const I18N_SRC = fs.readFileSync(path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "src", "modules", "01-i18n.js"), "utf8");
for (const k of ["bx_tok_soon", "bx_tok_1", "bx_tok_gone", "bx_sub_exp_at", "bx_sub_stale"]) {
  assert.equal((I18N_SRC.match(new RegExp("\\b" + k + ":\"", "g")) || []).length, 3, k + " en es/en/ca");
}
ok("textos es/en/ca");
