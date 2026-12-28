#!/usr/bin/env node
/**
 * UN SOLO LOGO, Y EL MISMO DESDE EL PRIMER FOTOGRAMA.
 *
 * El 11/9 él vio DOS logos distintos en su móvil: «al cargar… se ve este icono es raro, se ve
 * alargado y no es el mismo». El dibujo estaba escrito a mano en tres sitios y uno se había quedado
 * viejo. Con la ardilla (22/12) está escrito en UNO, el <svg> de `#mc-load`, y lo demás sale de él.
 * Aquí se comprueba cada eslabón, ejecutando el código, no leyendo comentarios:
 *   · el trazo de la carga es el maestro, con 0,4 px de margen a su tamaño, en los dos sentidos
 *     (en uno solo no se ve lo que falta);
 *   · `I.logo` y el informe mensual pintan lo que haya en ese nodo, sea lo que sea.
 * Que la carga mida de verdad 56 px y vaya 29 por encima del centro lo mira `e2e/splash.spec.mjs`.
 * Los iconos (web, lanzador y avisos) y el arranque liso de Android son de `icono-fuvy`.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { LADO_CARGA, MAESTRO, SHELL, delHtml, lejos, maestro, puntos, trozos } from "../scripts/ardilla.mjs";
import { createLogicSandbox, extractPureLogicSource } from "../scripts/load-pure-logic.mjs";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const MOD = "src/modules/", UI = MOD + "02-ui-shared.js", INFORME = "src/lazy/informe.js";
const leidos = new Map();
const disco = (f) => {
  if (!leidos.has(f)) leidos.set(f, existsSync(join(raiz, f)) ? readFileSync(join(raiz, f)) : null);
  return leidos.get(f);
};
const texto = (lee, f) => String(lee(f)).replace(/\r\n/g, "\n");
/* Cada mutante cambia un solo sitio: lo demás no se vuelve a calcular. */
const memoria = new Map(), una = (clave, fn) => { if (!memoria.has(clave)) memoria.set(clave, fn()); return memoria.get(clave); };

/* La app de verdad con un trazo inventado en `#mc-load`: quien lleve una copia propia no lo pinta. */
const MARCA = { d: "M1 2h3v4z", viewBox: "0 0 5 8" };
function pintado(ui, informe) {
  const js = JSON.parse(disco("src/build-order.json")).map((f) => (f === "02-ui-shared.js" ? ui : texto(disco, MOD + f)).replace(/\n?$/, "\n")).join("");
  const partes = texto(disco, SHELL).split("<!--MC_APP_SCRIPT-->"), rellenos = [], letras = [], avisos = [];
  const g = new Proxy({ createLinearGradient: () => ({ addColorStop() {} }), fillText: (s) => letras.push(String(s)), fill: (p) => { if (p) rellenos.push(p.d); } },
    { get: (o, k) => k in o ? o[k] : () => {} });
  const nodo = { getAttribute: (k) => MARCA[k], parentNode: { getAttribute: (k) => MARCA[k] } };
  const base = createLogicSandbox(), ctx = createLogicSandbox({
    React: { ...base.React, createElement: (que, p, ...hijos) => ({ que, p, hijos }) },
    Path2D: class { constructor(d) { this.d = d; } },
    document: { ...base.document, querySelector: (s) => s === "#mc-load path" ? nodo : null,
      createElement: (que) => que === "canvas" ? { getContext: () => g, toBlob() {} } : base.document.createElement() },
  });
  vm.runInNewContext(extractPureLogicSource(partes[0] + js.trimEnd() + partes[1]), ctx);
  vm.runInContext(informe, ctx);
  const logo = vm.runInContext("I.logo({width:40})", ctx);
  ctx.shareMonthReport({ budget: 0, settings: {}, accounts: [], expenses: [] }, { netWorth: 0 }, (m) => avisos.push(m));
  return { logo, rellenos, letras, avisos };
}

const giro = (P) => Math.sign(P.reduce((s, [x, y], i) => { const [u, v] = P[(i + 1) % P.length]; return s + x * v - u * y; }, 0));
let peor = 0;
function revisa(lee) {
  const fallos = [], exige = (ok, txt) => { if (!ok) fallos.push(txt); };

  // 1. La pantalla de carga: el maestro, a los 94 px de su tarjeta.
  const shell = texto(lee, SHELL), web = delHtml(shell), ref = maestro(String(lee(MAESTRO)));
  if (!web) return ["shell.html: no encuentro la ardilla en `#mc-load`"];
  const subs = trozos(web.d).map((s) => puntos(s)), px = 94 / web.alto;
  exige(web.ancho === ref.ancho, `shell.html: la caja mide ${web.ancho} de ancho y el maestro ${ref.ancho}: sale descentrada`);
  exige(subs.length === 3, `shell.html: la ardilla tiene ${subs.length} piezas y son tres (cuerpo, ojo y cola)`);
  ["el cuerpo", "el ojo", "la cola"].forEach((n, i) => {
    if (!subs[i]) return;
    const d = una(i + web.d, () => Math.max(lejos(subs[i], ref.subs[i]), lejos(ref.subs[i], subs[i])) * px); if (lee === disco) peor = Math.max(peor, d);
    exige(d <= 0.4, `shell.html: ${n} se aparta ${d.toFixed(2)} px del maestro. No se toca a mano: node scripts/ardilla.mjs`);
  });
  exige(subs.length < 2 || giro(subs[0]) === -giro(subs[1]), "shell.html: el ojo gira como el cuerpo y sale tapado");

  // 2. La app: nadie lleva su propia copia.
  const { logo, rellenos, letras, avisos } = una(texto(lee, UI) + texto(lee, INFORME), () => pintado(texto(lee, UI), texto(lee, INFORME)));
  exige(logo.que === "svg" && logo.p.viewBox === MARCA.viewBox && logo.p.width === 40 && logo.hijos.length === 1 && logo.hijos[0].p.d === MARCA.d,
    "I.logo no pinta el trazo de `#mc-load`: volvería a haber dos logos");
  exige(!avisos.length && rellenos.length === 1 && rellenos[0] === MARCA.d, "el informe mensual no lleva la ardilla de `#mc-load`");
  exige(letras[0] === "Fuvy" && !letras.some((s) => s.includes("💼")), "la cabecera del informe no es la ardilla y el nombre");
  for (const f of readdirSync(join(raiz, MOD))) exige(!texto(lee, MOD + f).includes(web.d.slice(0, 40)), `${f} lleva una copia del trazo`);
  exige(!texto(lee, INFORME).includes(web.d.slice(0, 40)), "informe.js lleva una copia del trazo");

  // 3. Y en la carga mide lo del encargo.
  const css = shell.match(/\.mcl-tapa \.ard\{[^}]*width:(\d+)px;height:(\d+)px;/);
  exige(css && +css[1] === LADO_CARGA && +css[2] === LADO_CARGA, `shell.html: la ardilla de la carga ya no mide ${LADO_CARGA} px`);
  return fallos;
}

console.log("aely-logo-unico");
assert.deepEqual(revisa(disco), []);
console.log(`  \u2713 la carga es el maestro (se aparta ${peor.toFixed(2)} px de 0,4), y la app la copia`);

/* Un mutante por sitio: si alguno pasa, este guardián no guarda nada. */
const shell = texto(disco, SHELL), ui = texto(disco, UI), trazo = delHtml(shell).d, ojo = trazo.match(/z(M[^z]*a[^z]*z)/)[1];
const alReves = "M" + puntos(trozos(ojo)[0]).reverse().map((p) => p.map((v) => v.toFixed(2)).join(" ")).join("L") + "z";
const cambia = (f, de, a) => {
  const s = texto(disco, f); assert.equal(s.split(de).length, 2, "mutante sobre fuente real: " + de);
  return (g) => g === f ? s.replace(de, () => a) : disco(g);
};
for (const [nombre, lee, re] of [
  ["el trazo de la carga, retocado a mano", cambia(SHELL, trazo, trazo.replace(/^M(\d+)/, (_, n) => "M" + (+n + 3))), /shell\.html: el cuerpo se aparta/],
  ["la carga pierde el ojo", cambia(SHELL, trazo, trazo.replace(ojo, "")), /shell\.html: la ardilla tiene 2 piezas/],
  ["el ojo sale tapado", cambia(SHELL, trazo, trazo.replace(ojo, alReves)), /shell\.html: el ojo gira/],
  ["la carga cambia de tamaño", cambia(SHELL, "width:116px;height:116px;", "width:120px;height:120px;"), /ya no mide 116/],
  ["I.logo con su propio dibujo", cambia(UI, 'React.createElement("path",{d:ARDILLA.d})', `React.createElement("path",{d:"${trazo}"})`), /^I\.logo/],
  ["el informe vuelve al maletín", cambia(INFORME, 'g.fillText("Fuvy", xNombre, 70)', 'g.fillText("💼 Fuvy", 72, 70)'), /cabecera del informe/],
  ["el informe sin ardilla", cambia(INFORME, "g.fill(new Path2D(ARDILLA.d));", ""), /el informe mensual no lleva/],
]) {
  const f = revisa(lee); assert.ok(f.some((x) => re.test(x)), `el mutante «${nombre}» pasa sin que nadie lo vea: ${JSON.stringify(f)}`);
  console.log(`  \u2713 mutante cazado: ${nombre}`);
}
console.log("aely-logo-unico: OK");
