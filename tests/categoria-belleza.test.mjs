#!/usr/bin/env node
/* #1105 (20/12): Belleza es categoría elegible y las altas de estética/uñas/perfumería caen en ella,
   igual en la app y en el servidor; la peluquería sigue en Peluquería y Mascotas se ofrece. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const js = transformSync(fs.readFileSync(path.join(root, "supabase/functions/_shared/ingest_logic.ts"), "utf8"), { loader: "ts", format: "esm" }).code;
const { categorizar } = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
const cli = loadPureLogicFromFile();
let failed = 0;
function t(name, fn) { try { fn(); console.log(`  ✓ ${name}`); } catch (e) { failed++; console.error(`  ✗ ${name}\n      ${e.message}`); } }
console.log("categoria-belleza");
const CASOS = [
  ["Centro de Estetica Laura", "belleza"], ["Sephora Diagonal", "belleza"], ["Douglas Perfumerias", "belleza"],
  ["Primor", "belleza"], ["Nails Studio Gracia", "belleza"], ["Manicura Marta", "belleza"], ["Depilacion laser Lasing", "belleza"],
  ["Peluqueria Pepe", "pelu"], ["Barberia El Clan", "pelu"], ["Salon de belleza y peluqueria Ana", "pelu"],
  ["Nails Bar Sol", "belleza"], ["Brow Bar Gracia", "belleza"], ["Bar La Belleza", "bares"], ["Snack Bar Marina", "bares"],
  ["Pizzeria Napoli", "bares"], ["Carniceria Lopez", "super"], ["Pescaderia Marina", "super"], ["Media Markt Badalona", "compras"],
  ["Kiwoko", "mascotas"], ["Clinica veterinaria Sants", "mascotas"],
];
for (const [m, esp] of CASOS) {
  t(`${m} → ${esp}`, () => {
    assert.equal(cli.categoryOfNewMerchant(m), esp);
    assert.equal(categorizar(m), esp, "servidor distinto de la app");
  });
}
t("Belleza y Mascotas están en el catálogo con subs", () => {
  const ids = cli.catalogoCategorias().map((c) => c.id);
  assert.ok(ids.includes("belleza") && ids.includes("mascotas"));
});
if (failed) process.exit(1);
