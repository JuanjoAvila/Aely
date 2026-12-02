#!/usr/bin/env node
/**
 * Portabilidad RGPD: el export lleva gastos de la clave partida y nunca campos sensibles.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { createLogicSandbox } from "../scripts/load-pure-logic.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const order = JSON.parse(fs.readFileSync(path.join(root, "src/build-order.json"), "utf8"));
const source = order.map((f) => fs.readFileSync(path.join(root, "src/modules/", f), "utf8")).join("\n");
const end = source.indexOf("\nclass ErrorBoundary");
assert.ok(end > 0, "punto de corte ErrorBoundary");

const disk = new Map();
const storage = {
  getItem: (k) => (disk.has(k) ? disk.get(k) : null),
  setItem: (k, v) => disk.set(k, String(v)),
  removeItem: (k) => disk.delete(k),
};
const ctx = createLogicSandbox({ localStorage: storage });
ctx.window.localStorage = storage;
vm.createContext(ctx);
vm.runInContext(source.slice(0, end), ctx);

const expense = {
  id: "550e8400-e29b-41d4-a716-446655440099",
  date: "2026-09-20T12:00:00.000Z",
  amount: 12.34,
  merchant: "Tienda export",
  category: "otros",
  source: "manual",
};
const state = {
  budget: 400,
  accounts: [{ id: "a1", ent: "sabadell", value: 500 }],
  debts: [],
  fixed: [],
  oneoffs: [],
  goals: [],
  settings: { theme: "green", refreshToken: "no-debe-salir", passwordHint: "nope" },
  expenses: [expense],
};

ctx.mcSaveRaw("micartera_v3", state);
assert.ok(disk.has("micartera_v3_exp"), "gastos en clave partida");

function walkKeys(obj, fn, trail) {
  if (obj == null || typeof obj !== "object") return;
  if (Array.isArray(obj)) {
    obj.forEach((v, i) => walkKeys(v, fn, trail + "[" + i + "]"));
    return;
  }
  Object.keys(obj).forEach((k) => {
    fn(k, trail);
    walkKeys(obj[k], fn, trail ? trail + "." + k : k);
  });
}

function assertNoSensitive(obj) {
  walkKeys(obj, (k) => {
    assert.ok(!ctx.mcExportSensitiveKey(k), "campo sensible en export: " + k);
    assert.ok(!/token|secret|password|passwd/i.test(k), "nombre prohibido: " + k);
  });
}

console.log("exportar-datos");

const pack = ctx.mcBuildUserExport();
assert.equal(pack.schema, 1);
assert.ok(pack.exportedAt);
assert.ok(pack.appVersion);
assert.equal(pack.stateKey, "micartera_v3");
assert.equal(pack.state.budget, 400);
assert.equal(pack.state.expenses.length, 1);
assert.equal(pack.state.expenses[0].merchant, "Tienda export");
assert.equal(pack.state.settings.theme, "green");
assert.equal(pack.state.settings.refreshToken, undefined);
assert.equal(pack.state.settings.passwordHint, undefined);
assertNoSensitive(pack);

const json = JSON.stringify(pack);
JSON.parse(json);
console.log("  ✓ mcBuildUserExport incluye gastos partidos, JSON válido y sin campos sensibles");