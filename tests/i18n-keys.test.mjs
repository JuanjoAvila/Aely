#!/usr/bin/env node
/**
 * AGENTS.md §4 dice «cada clave nueva va en los TRES idiomas» — pero nada lo comprobaba, así que
 * la regla se rompía en silencio: t() cae al español y en inglés/catalán salía el texto castellano
 * (o la clave pelada si tampoco estaba en es). Este test lo hace cumplir de verdad.
 *
 * Cómo: ejecuta el módulo de i18n en un sandbox (es un script que va haciendo Object.assign sobre
 * LANG, así que leerlo con regex no vale) y compara sus claves con las que se usan de verdad en
 * los módulos: t("x") y tf("x",…).
 */
import { textosDeProd } from "./textos-prod.mjs";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const modulesDir = path.join(root, "src", "modules");
// Lo que va aparte del bundle (asistente de órdenes, #938) pinta textos igual que los módulos.
const lazyDir = path.join(root, "src", "lazy");
const FUENTES = [modulesDir, lazyDir].flatMap((d) => fs.readdirSync(d).filter((f) => f.endsWith(".js")).map((f) => path.join(d, f)));

// RELEASE_NOTES es la excepción documentada: notas de versión solo en castellano.
const ONLY_ES = new Set([]);

function loadLang() {
  const src = fs.readFileSync(path.join(modulesDir, "01-i18n.js"), "utf8");
  const sandbox = {
    console,
    Intl,
    Math,
    Date,
    JSON,
    Object,
    Array,
    String,
    Number,
    RegExp,
    // El módulo usa estos helpers de 00-core en tiempo de definición.
    NF: new Intl.NumberFormat("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    DISP: { sym: "€", k: 1 },
    SIMPLEMODE: false,
  };
  sandbox.globalThis = sandbox;
  // `const LANG = {…}` vive en el scope léxico del script, no en el objeto global del sandbox:
  // sin esta línea de salida, sandbox.LANG sale undefined.
  vm.runInNewContext(src + "\n;globalThis.LANG=LANG;", sandbox, { filename: "src/modules/01-i18n.js" });
  if (!sandbox.LANG || !sandbox.LANG.es) throw new Error("el sandbox no expuso LANG");
  // Un trozo aparte puede traer sus propios textos para no engordar la portada (asistente.js, crear
  // deudas y metas): se suman aquí y pasan por las mismas cuatro comprobaciones que los demás.
  for (const f of fs.readdirSync(lazyDir).filter((x) => x.endsWith(".js"))) {
    const trozo = fs.readFileSync(path.join(lazyDir, f), "utf8");
    for (const m of trozo.matchAll(/Object\.assign\(LANG\.(es|en|ca)\|\|\{\},(\{[\s\S]*?\n\s*\})\);/g))
      Object.assign(sandbox.LANG[m[1]], vm.runInNewContext("(" + m[2] + ")", {}, { filename: f }));
  }
  return sandbox.LANG;
}

/** Claves realmente usadas: t("x") y tf("x",{…}) en todos los módulos menos el propio i18n. */
function usedKeys() {
  const used = new Map(); // clave → fichero donde se vio primero
  for (const p of FUENTES) {
    const f = path.basename(p);
    if (f === "01-i18n.js") continue;
    const src = fs.readFileSync(p, "utf8");
    // El asistente no llama a t(): devuelve la clave como dato y la traduce el ejecutor. Su prefijo
    // «as_» es solo suyo, así que cualquier literal entero con él es una clave usada.
    if (path.dirname(p) === lazyDir) for (const m of src.matchAll(/"(as_[a-z_]+)"(?!\s*\+)/g)) if (!used.has(m[1])) used.set(m[1], f);
    // El `(?=[,)])` deja fuera las claves DINÁMICAS (`tf("bn_"+th,…)`, `t("gm_b_"+id)`): ahí el
    // literal es solo un prefijo y comprobarlo daría un falso positivo eterno.
    for (const m of src.matchAll(/\bt\(\s*"([A-Za-z0-9_]+)"\s*(?=\))/g)) if (!used.has(m[1])) used.set(m[1], f);
    for (const m of src.matchAll(/\btf\(\s*"([A-Za-z0-9_]+)"\s*(?=[,)])/g)) if (!used.has(m[1])) used.set(m[1], f);
    for (const k of branchKeys(src)) if (!used.has(k)) used.set(k, f);
  }
  return used;
}

/** Claves que van como RAMA ENTERA de una expresión: `t(c?"a":"b")`, `tf(x||"a",…)`. El regex de
 *  arriba solo ve el literal pelado, y así se coló «fj_income_tag» en Tus recibos (borrada en una
 *  limpieza, usada dentro de un ternario): la clave cruda en pantalla sin que saltara nada
 *  (auditoría 4.26.218). Se aísla el PRIMER argumento con paréntesis equilibrados y se toma cada
 *  literal que no esté pegado a un `+` (sería un prefijo dinámico) ni sea operando de una
 *  comparación (`k==="income"`). */
function branchKeys(src) {
  const out = [];
  for (const m of src.matchAll(/\btf?\(/g)) {
    let i = m.index + m[0].length, depth = 0, arg = "";
    for (; i < src.length; i++) {
      const c = src[i];
      if (c === '"' || c === "'" || c === "`") {
        let j = i + 1;
        while (j < src.length && src[j] !== c) j += src[j] === "\\" ? 2 : 1;
        arg += src.slice(i, j + 1); i = j; continue;
      }
      if (c === "(" || c === "[" || c === "{") depth++;
      else if (c === ")" || c === "]" || c === "}") { if (!depth) break; depth--; }
      else if (c === "," && !depth) break;
      arg += c;
    }
    if (!/[?|]/.test(arg)) continue; // literal pelado o variable: ya lo cubre (o no aplica) lo de arriba
    for (const lm of arg.matchAll(/"([a-z][A-Za-z0-9_]*)"/g)) {
      const before = arg.slice(0, lm.index).trimEnd().slice(-1);
      const after = arg.slice(lm.index + lm[0].length).trimStart()[0] || "";
      if (before && !"?:(|".includes(before)) continue;
      if ("+=!.[".includes(after) && after) continue;
      if (!lm[1].includes("_")) continue; // las claves llevan prefijo_; «income», «es»… son valores
      out.push(lm[1]);
    }
  }
  return out;
}

let failed = 0;
const LANG = loadLang();
const used = usedKeys();
console.log("i18n-keys");

// 1) Toda clave usada existe al menos en castellano (si no, la UI pinta la clave pelada).
const missingEs = [...used].filter(([k]) => LANG.es[k] === undefined);
if (missingEs.length) {
  failed++;
  console.log(`  ✗ ${missingEs.length} clave(s) usadas que NO existen en LANG.es (saldría la clave cruda en pantalla):`);
  for (const [k, f] of missingEs.slice(0, 25)) console.log(`      ${k}  ← ${f}`);
} else {
  console.log(`  ✓ las ${used.size} claves usadas existen en castellano`);
}

// 2) Y existe en los otros dos idiomas (AGENTS.md §4).
for (const lang of ["en", "ca"]) {
  const missing = [...used]
    .filter(([k]) => LANG.es[k] !== undefined && !ONLY_ES.has(k))
    .filter(([k]) => LANG[lang][k] === undefined);
  if (missing.length) {
    failed++;
    console.log(`  ✗ ${missing.length} clave(s) sin traducir en «${lang}» (AGENTS.md §4):`);
    for (const [k, f] of missing.slice(0, 40)) console.log(`      ${k}  ← ${f}`);
  } else {
    console.log(`  ✓ sin huecos en «${lang}»`);
  }
}

// 3) Los placeholders de tf() deben coincidir entre idiomas: si el castellano dice {n} y el
//    inglés {count}, en inglés sale el literal «{count}» sin sustituir.
const phOf = (s) => (String(s).match(/\{[a-zA-Z0-9_]+\}/g) || []).slice().sort().join(",");
const phMismatch = [];
for (const k of Object.keys(LANG.es)) {
  if (typeof LANG.es[k] !== "string") continue;
  const ref = phOf(LANG.es[k]);
  for (const lang of ["en", "ca"]) {
    const v = LANG[lang][k];
    if (typeof v !== "string") continue;
    if (phOf(v) !== ref) phMismatch.push(`${k} [${lang}] es:${ref || "—"} ≠ ${lang}:${phOf(v) || "—"}`);
  }
}
if (phMismatch.length) {
  failed++;
  console.log(`  ✗ ${phMismatch.length} traducción(es) con placeholders distintos que el castellano:`);
  for (const m of phMismatch.slice(0, 30)) console.log("      " + m);
} else {
  console.log("  ✓ los placeholders {x} cuadran en los tres idiomas");
}

// 4) Y al revés: toda clave definida se usa en algún sitio. La auditoría del 14/11/2026 encontró
//    60 claves sin uso (×3 idiomas) que viajaban en cada descarga con el presupuesto al 99 %.
//    «Se usa» = aparece como literal en src/ (cualquier comilla, no solo dentro de t()) o la
//    alcanza un prefijo dinámico pegado a un `+` (`t("cat_"+id)`). El prefijo tiene que llevar
//    «_» y 3 letras: `"g_"+preset` o un `"v"+x` cualquiera darían por usadas decenas de claves.
//    Una clave nueva que solo se forme a trozos se escribe como prefijo: `"gv5_more"+sd`.
{
  let all = fs.readFileSync(path.join(root, "src", "shell.html"), "utf8");
  for (const p of FUENTES) all += "\n" + fs.readFileSync(p, "utf8");
  all = all.replace(/^\s*"[A-Za-z0-9_]+"\s*:/gm, ""); // `  "clave": "…"` a principio de línea es una definición
  const lits = new Set([...all.matchAll(/(["'`])([A-Za-z0-9_]+)\1/g)].map((m) => m[2]));
  const prefixes = [...new Set([...all.matchAll(/["'`]([A-Za-z0-9_]+)["'`]\s*\+/g)].map((m) => m[1]))]
    .filter((p) => p.includes("_") && p.length >= 3);
  // Una clave que ancla un bloque de una tanda del panel (`from`/`to` de scripts/beta-sources.json)
  // no se puede borrar sin romper su huella: espera a que el integrador retire esa tanda.
  const anclas = new Set();
  (function walk(o) {
    if (Array.isArray(o)) return o.forEach(walk);
    if (!o || typeof o !== "object") return;
    if (o.file === "src/modules/01-i18n.js") for (const s of [o.from, o.to]) for (const m of String(s || "").matchAll(/([A-Za-z0-9_]+):/g)) anclas.add(m[1]);
    for (const k in o) walk(o[k]);
  })(JSON.parse(fs.readFileSync(path.join(root, "scripts", "beta-sources.json"), "utf8")));
  // Las que aún usan las versiones que hay en los móviles tampoco: su worker recibe estos textos antes que la portada (textos-version-prod).
  const prod = textosDeProd("es");
  const orphans = Object.keys(LANG.es).filter((k) => !lits.has(k) && !anclas.has(k) && !(k in prod) && !prefixes.some((p) => k.startsWith(p)));
  if (orphans.length) {
    failed++;
    console.log(`  ✗ ${orphans.length} clave(s) definidas que no usa nadie (bórralas en los tres idiomas):`);
    for (const k of orphans.slice(0, 40)) console.log("      " + k);
  } else {
    console.log("  ✓ ninguna clave definida sin uso");
  }
}

console.log(failed ? "\ni18n-keys: FALLA" : "\ni18n-keys: OK");
process.exit(failed ? 1 : 0);
