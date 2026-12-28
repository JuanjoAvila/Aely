#!/usr/bin/env node
/**
 * Los textos de las versiones que hay en los móviles siguen en los JSON nuevos (25/12/2026).
 * El service worker de la 4.26.330 pisa i18n/*.json con los de la versión recién publicada; si la app se cierra antes de
 * acabar de bajarla, vuelve su portada con esos textos. Los que se habían quitado salían como «gv5_subs_none».
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadLangFromSource } from "../scripts/i18n-bundle.mjs";
import { VERSIONES } from "./textos-prod.mjs";

const raiz = new URL("../", import.meta.url);
const huecos = (s) => (JSON.stringify(s).match(/\{\w+\}/g) || []).sort().join();
// Lo que le falta o le cambia a esa versión si le tocan estos textos.
const rotos = (de, a) => Object.keys(de).filter((k) => a[k] == null || Array.isArray(a[k]) !== Array.isArray(de[k]) || typeof a[k] !== typeof de[k] || huecos(de[k]) !== huecos(a[k]));

const fuente = loadLangFromSource(fs.readFileSync(new URL("src/modules/01-i18n.js", raiz), "utf8"));
for (const [v, textos] of Object.entries(VERSIONES)) for (const l of ["es", "en", "ca"]) {
  const de = textos(l), json = JSON.parse(fs.readFileSync(new URL("public/i18n/" + l + ".json", raiz), "utf8"));
  assert.ok(Object.keys(de).length > 2000, l + ": no se han leído los textos de la " + v);
  assert.deepEqual(rotos(de, fuente[l]), [], l + ": textos que la " + v + " usa y ya no están");
  assert.deepEqual(rotos(de, json), [], l + ".json: textos que la " + v + " usa y ya no están");
  const sin = { ...json }; delete sin.gv5_subs_none;
  assert.deepEqual(rotos(de, sin), ["gv5_subs_none"], "control: si falta uno, se nota");
}
console.log("✓ los textos de la 4.26.330, la 4.26.343 y la 4.26.394 siguen en es, en y ca");
