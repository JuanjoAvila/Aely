// Entitlements (0036, camino-a-vender §5, parte neutra): tieneAcceso() existe, es de solo lectura y hoy,
// con la bandera ACCESO_DE_PAGO apagada, devuelve true para todos. Nada visible cambia.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = fs.readFileSync(new URL("../src/modules/00-core.js", import.meta.url), "utf8");
const m = src.match(/function tieneAcceso\(ent, ahoraMs\)\{[\s\S]*?\r?\n\}\r?\n/);
assert.ok(m, "no encuentro tieneAcceso en 00-core.js");
const cargar = (bandera) => new Function(`const ACCESO_DE_PAGO = ${bandera};\n` + m[0] + "return tieneAcceso;")();
const AHORA = Date.parse("2026-12-06T10:00:00Z");

test("bandera apagada en la fuente", () => {
  assert.match(src, /const ACCESO_DE_PAGO = false;/);
});

test("apagada: true para todos, con fila, sin fila o caducada", () => {
  const f = cargar(false);
  for (const ent of [null, undefined, { plan: "prueba", estado: "caducado", trial_hasta: "2020-01-01T00:00:00Z" }, { plan: "x", estado: "cancelado" }]) {
    assert.equal(f(ent, AHORA), true);
  }
});

test("encendida (futuro): prueba vigente sí, vencida no, pago activo sí, cancelado no", () => {
  const f = cargar(true);
  assert.equal(f({ plan: "prueba", estado: "activo", trial_hasta: "2026-12-20T00:00:00Z" }, AHORA), true);
  assert.equal(f({ plan: "prueba", estado: "activo", trial_hasta: "2026-12-01T00:00:00Z" }, AHORA), false);
  assert.equal(f({ plan: "prueba", estado: "activo", trial_hasta: null }, AHORA), false);
  assert.equal(f({ plan: "pro", estado: "activo" }, AHORA), true);
  assert.equal(f({ plan: "pro", estado: "cancelado" }, AHORA), false);
  assert.equal(f(null, AHORA), false);
});

test("solo lectura: el cliente nunca escribe entitlements", () => {
  const dir = new URL("../src/modules/", import.meta.url);
  for (const f of fs.readdirSync(dir)) {
    const s = fs.readFileSync(new URL(f, dir), "utf8");
    assert.doesNotMatch(s, /from\(\s*["']entitlements["']\s*\)\s*\.(insert|update|upsert|delete)/, f);
  }
});
