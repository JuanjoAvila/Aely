#!/usr/bin/env node
/**
 * Dos cosas que resuelven `t` y `tf` solas, sin que quien pinta tenga que acordarse (24/12/2026):
 *  - con {n:1} sale el singular (`clave_one`): «1 recibo», nunca «1 recibos»;
 *  - {aparato} dice «este móvil», «este iPad» o «este ordenador» según dónde esté abierta la app.
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const src = fs.readFileSync(path.join(root, "src", "modules", "01-i18n.js"), "utf8");

function abre({ ua = "", platform = "", toques = 0, raton = false } = {}) {
  const s = {
    console, Intl, Math, Date, JSON, Object, Array, String, Number, RegExp,
    NF: new Intl.NumberFormat("es-ES"), DISP: { sym: "€", k: 1 }, SIMPLEMODE: false,
    navigator: { userAgent: ua, platform, maxTouchPoints: toques },
    matchMedia: () => ({ matches: raton }),
  };
  s.globalThis = s;
  vm.runInNewContext(src + "\n;globalThis.LANG=LANG;globalThis.t=t;globalThis.tf=tf;globalThis.pon=function(l){CURLANG=l;};", s);
  return s;
}

const ANDROID = { ua: "Mozilla/5.0 (Linux; Android 15; Pixel 5) Chrome/140 Mobile", platform: "Linux armv8l", toques: 5 };
const APARATOS = [
  ["Android", ANDROID, "este móvil", "this phone", "aquest mòbil"],
  ["iPhone", { ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)", platform: "iPhone", toques: 5 }, "este móvil", "this phone", "aquest mòbil"],
  ["iPad (se presenta como Mac)", { ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", platform: "MacIntel", toques: 5 }, "este iPad", "this iPad", "aquest iPad"],
  ["Mac", { ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", platform: "MacIntel", raton: true }, "este ordenador", "this computer", "aquest ordinador"],
  ["Windows", { ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", platform: "Win32", raton: true }, "este ordenador", "this computer", "aquest ordinador"],
  ["Android con ratón", { ...ANDROID, raton: true }, "este móvil", "this phone", "aquest mòbil"],
  ["sin datos", {}, "este móvil", "this phone", "aquest mòbil"],
];

console.log("textos-singular-y-aparato");
const app = abre(ANDROID);
const claves = Object.keys(app.LANG.es).filter((k) => k.endsWith("_one") && app.LANG.es[k.slice(0, -4)] !== undefined);
assert.ok(claves.length >= 25, "han desaparecido singulares: quedan " + claves.length);
for (const lang of ["es", "en", "ca"]) {
  app.pon(lang);
  for (const uno of claves) {
    const k = uno.slice(0, -4), sin = (s) => s.replace(/\{(?!n\})[a-z]+\}/gi, "·");
    const dice = (n) => sin(app.tf(k, { n }));
    const plural = (n) => sin(app.LANG[lang][k]).split("{n}").join(n);
    assert.equal(dice(0), plural(0), `${lang} ${k}: con 0 va el plural`);
    assert.equal(dice(2), plural(2), `${lang} ${k}: con 2 va el plural`);
    assert.equal(dice(1), sin(app.LANG[lang][uno]).split("{n}").join(1), `${lang} ${k}: con 1 va el singular`);
    if (lang === "es") assert.notEqual(dice(1), plural(1), `${lang} ${k}: el singular dice lo mismo que el plural`);
    // Las palabras que de verdad salían mal: «1 recibos», «1 meses»…
    assert.doesNotMatch(dice(1), /(^|[^\d.,])1 (recibos|meses|cuotas|movimientos|personas|gastos|compras|ventas|hojas|filas|bills|months|transactions|people|expenses|buys|sells|splits|sheets|rows|rebuts|mesos|quotes|moviments|persones|despeses|compres|vendes|fulls|files)\b/i, `${lang} ${k}: «${dice(1)}»`);
  }
}
assert.equal(app.tf(claves[0].slice(0, -4), { n: "1" }), app.tf(claves[0].slice(0, -4), { n: 1 }), "el número puede venir como texto");
console.log(`  ✓ ${claves.length} textos con 0, 1 y 2 en los tres idiomas`);

const conAparato = Object.keys(app.LANG.es).filter((k) => /\{[aA]parato\}/.test(app.LANG.es[k]));
assert.ok(conAparato.length >= 8, "han desaparecido textos con {aparato}: quedan " + conAparato.length);
for (const [nombre, dispositivo, ...frases] of APARATOS) {
  const s = abre(dispositivo);
  ["es", "en", "ca"].forEach((lang, i) => {
    s.pon(lang);
    for (const k of conAparato) {
      const dicho = s.t(k);
      assert.ok(dicho.toLowerCase().includes(frases[i].toLowerCase()), `${nombre} ${lang} ${k}: «${dicho}»`);
      assert.doesNotMatch(dicho, /\{[aA]parato\}/, `${nombre} ${lang} ${k}: hueco sin rellenar`);
    }
  });
}
console.log(`  ✓ ${conAparato.length} textos dicen el aparato de verdad en ${APARATOS.length} casos`);
console.log("\ntextos-singular-y-aparato: OK");
