#!/usr/bin/env node
/* #1107: marcas conocidas que tienen que caer en su categoría. La app y el servidor llevan la regla por separado y
   han de acertar igual (`misma-regla-en-dos-sitios`). Se mira la categoría por defecto, la que se ve sin tocar nada. */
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
console.log("autocat-marcas");
const CASOS = [
  // Caía en «otros»: la marca no estaba en la lista de ropa.
  ["Benetton Group", "ropa"], ["United Colors of Benetton", "ropa"],
  // Ya acertaban: guardan que el arreglo no los mueva.
  ["Lefties", "ropa"], ["El Corte Inglés", "compras"], ["Just Eat", "bares"],
];
for (const [m, esp] of CASOS) {
  t(`${m} → ${esp}`, () => {
    assert.equal(cli.categoryOfNewMerchant(m), esp);
    assert.equal(categorizar(m), esp, "servidor distinto de la app");
  });
}
if (failed) process.exit(1);
