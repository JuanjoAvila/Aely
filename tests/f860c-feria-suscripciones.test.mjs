#!/usr/bin/env node
/**
 * #860 (f860c, 07/12): faltaban Feria y las suscripciones que él paga (YouTube Premium, Spotify,
 * Real-Debrid). Feria = sub de Ocio y alta nueva de «feria/fira» desde Otros o Compras; Real-Debrid,
 * Crunchyroll y compañía = Suscripciones al darse de alta. Solo altas: el histórico no se mueve.
 * App, servidor (ingest) y la pista de la IA (categorize) dicen lo mismo.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const src = fs.readFileSync(path.join(root, "supabase/functions/_shared/ingest_logic.ts"), "utf8");
const js = transformSync(src, { loader: "ts", format: "esm" }).code;
const { categorizar } = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
const cli = loadPureLogicFromFile();
const ev = (x) => vm.runInNewContext(x, cli);

let failed = 0;
function t(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); }
  catch (e) { failed++; console.error(`  ✗ ${name}\n      ${e.message}`); }
}
console.log("f860c-feria-suscripciones");

const ALTAS = [
  ["Real-Debrid", "suscripciones"], ["REAL DEBRID SAS", "suscripciones"], ["real-debrid.com", "suscripciones"],
  ["AllDebrid", "suscripciones"], ["YouTube Premium", "suscripciones"], ["Google *YouTube Premium", "suscripciones"],
  ["Spotify AB", "suscripciones"], ["Crunchyroll", "suscripciones"], ["Netflix.com", "suscripciones"],
  ["Feria de Abril Sevilla", "ocio"], ["Atracciones de feria", "ocio"], ["Fira de Sant Boi", "ocio"],
  ["Recinto ferial Torrejon", "ocio"],
];
const NO_ROBAN = [["Ferreteria Lopez", "hogar"], ["Restaurante La Feria", "bares"], ["Mercadona", "super"]];

t("altas: app y servidor ponen Suscripciones y Ocio", () => {
  const mal = [];
  for (const [m, e] of ALTAS.concat(NO_ROBAN)) {
    const app = cli.categoryOfNewMerchant(m), srv = categorizar(m);
    if (app !== e || srv !== e) mal.push(`«${m}» app=${app} srv=${srv} (debería ${e})`);
  }
  assert.deepEqual(mal, []);
});

t("el histórico no se mueve: KW no aprende feria ni debrid", () => {
  const kw = JSON.stringify(ev("KW"));
  assert.ok(!/debrid|feria|\bfira\b/.test(kw), "KW movería meses cerrados");
});

t("Feria es sub de Ocio, con nombre en es/en/ca", () => {
  assert.ok(ev("subsOf('ocio')").includes("feria"));
  assert.equal(ev("resolveSub('ocio','feria')"), "feria");
  const i18n = fs.readFileSync(path.join(root, "src/modules/01-i18n.js"), "utf8");
  assert.equal((i18n.match(/\bsub_feria:"/g) || []).length, 3, "sub_feria en los tres idiomas");
});

t("la IA (categorize) sabe de Feria y Real-Debrid", () => {
  const cat = fs.readFileSync(path.join(root, "supabase/functions/categorize/index.ts"), "utf8");
  assert.match(cat, /ocio=[^;]*feria/i);
  assert.match(cat, /suscripciones=[^;]*Real-Debrid/);
});

if (failed) { console.error(`${failed} fallo(s)`); process.exit(1); }
