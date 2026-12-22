#!/usr/bin/env node
/**
 * UN SOLO LOGO, Y EL MISMO DESDE EL PRIMER FOTOGRAMA.
 *
 * El 11/9 él vio DOS logos distintos en su móvil: «al cargar… se ve este icono es raro, se ve
 * alargado y no es el mismo». El dibujo estaba escrito a mano en tres sitios y uno se había quedado
 * viejo. Con la ardilla (22/12) está escrito en UNO, el <svg> de `#mc-load`, y lo demás sale de él.
 * Aquí se comprueba cada eslabón, ejecutando el código y midiendo los PNG, no leyendo comentarios:
 *   · el trazo de la carga es el maestro, con 0,4 px de margen a su tamaño, en los dos sentidos
 *     (en uno solo no se ve lo que falta);
 *   · `I.logo` y el informe mensual pintan lo que haya en ese nodo, sea lo que sea;
 *   · el arranque de Android, que se ve justo antes, lleva ese dibujo en el mismo tamaño y sitio.
 * Que la carga mida de verdad 56 px y vaya 29 por encima del centro lo mira `e2e/splash.spec.mjs`.
 * Los iconos (web, lanzador y avisos) son de `icono-fuvy`.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { PNG } from "pngjs";
import { ALTO_DP, DENSIDADES, LIENZO_DP, MAESTRO, SHELL, SUBE_DP, cobertura, delHtml, lejos, maestro, pngDe, puntos, trozos } from "../scripts/ardilla.mjs";
import { createLogicSandbox, extractPureLogicSource } from "../scripts/load-pure-logic.mjs";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const MOD = "src/modules/", UI = MOD + "02-ui-shared.js", RES = "android/app/src/main/res/";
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
function pintado(ui) {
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
  const { logo, rellenos, letras, avisos } = una(texto(lee, UI), () => pintado(texto(lee, UI)));
  exige(logo.que === "svg" && logo.p.viewBox === MARCA.viewBox && logo.p.width === 40 && logo.hijos.length === 1 && logo.hijos[0].p.d === MARCA.d,
    "I.logo no pinta el trazo de `#mc-load`: volvería a haber dos logos");
  exige(!avisos.length && rellenos.length === 1 && rellenos[0] === MARCA.d, "el informe mensual no lleva la ardilla de `#mc-load`");
  exige(letras[0] === "Fuvy" && !letras.some((s) => s.includes("💼")), "la cabecera del informe no es la ardilla y el nombre");
  for (const f of readdirSync(join(raiz, MOD))) exige(!texto(lee, MOD + f).includes(web.d.slice(0, 40)), `${f} lleva una copia del trazo`);

  // 3. El arranque de Android: mismo dibujo, tamaño y sitio que la carga, medido en sus píxeles.
  const css = shell.match(/#mc-load \.mcl-mark svg\{width:(\d+)px;height:(\d+)px;/);
  exige(css && +css[1] === ALTO_DP && +css[2] === ALTO_DP, `shell.html: la ardilla de la carga ya no mide ${ALTO_DP} px y la del arranque sí`);
  for (const [n, k] of Object.entries(DENSIDADES)) {
    const f = pngDe(n), b = lee(f); if (!b) { fallos.push("falta " + f); continue; }
    const p = una(b, () => PNG.sync.read(b)), lado = LIENZO_DP * k; exige(p.width === lado && p.height === lado, `${f} mide ${p.width}x${p.height} y son ${lado}`);
    let x0 = 1e9, x1 = 0, y0 = 1e9, y1 = 0, blanco = true;
    for (let i = 0; i < p.data.length; i += 4) {
      if (p.data[i + 3] && (p.data[i] & p.data[i + 1] & p.data[i + 2]) !== 255) blanco = false;
      if (p.data[i + 3] < 128) continue;
      const x = i / 4 % p.width, y = Math.floor(i / 4 / p.width); x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
    }
    exige(blanco, `${f} no es blanco`);
    exige(Math.abs(y1 - y0 - ALTO_DP * k) <= 1, `${f}: la ardilla mide ${(y1 - y0) / k} de alto y en la carga ${ALTO_DP}`);
    exige(Math.abs(p.height / 2 - (y0 + y1) / 2 - SUBE_DP * k) <= 1 && Math.abs(p.width / 2 - (x0 + x1) / 2) <= 1, `${f}: la ardilla no está donde en la carga y al pasar de una a otra salta`);
    // Fuera de un círculo de 192 dp recorta el sistema (11/9: «sale algo cortado los bordes»).
    exige(Math.hypot(Math.max(x1 - p.width / 2, p.width / 2 - x0), p.height / 2 - y0) <= 96 * k, `${f} se sale del círculo que enseña Android`);
    const e = ALTO_DP * k / web.alto, C = una(n + web.d, () => cobertura(web.d, lado, lado, e, (lado - web.ancho * e) / 2, lado / 2 - (SUBE_DP + ALTO_DP / 2) * k));
    exige(p.width === lado && C.every((v, i) => Math.abs(Math.min(1, v) * 255 - p.data[i * 4 + 3]) <= 1), `${f} no es el dibujo de la carga: node scripts/ardilla.mjs`);
  }
  const xml = (f) => texto(lee, RES + f).replace(/<!--[\s\S]*?-->/g, "");
  exige(xml("values/styles.xml").includes('"windowSplashScreenAnimatedIcon">@mipmap/splash_icono<'), "styles.xml: el arranque de Android 12+ no usa splash_icono");
  exige(xml("drawable/splash.xml").includes('android:gravity="center" android:src="@mipmap/splash_icono"'), "splash.xml: el arranque de Android anterior al 12 no lleva la ardilla centrada");
  return fallos;
}

console.log("aely-logo-unico");
assert.deepEqual(revisa(disco), []);
console.log(`  \u2713 la carga es el maestro (se aparta ${peor.toFixed(2)} px de 0,4), y la app y el arranque de Android la copian`);

/* Un mutante por sitio: si alguno pasa, este guardián no guarda nada. */
const shell = texto(disco, SHELL), ui = texto(disco, UI), trazo = delHtml(shell).d, ojo = trazo.match(/z(M[^z]*a[^z]*z)/)[1];
const alReves = "M" + puntos(trozos(ojo)[0]).reverse().map((p) => p.map((v) => v.toFixed(2)).join(" ")).join("L") + "z";
const cambia = (f, de, a) => {
  const s = texto(disco, f); assert.equal(s.split(de).length, 2, "mutante sobre fuente real: " + de);
  return (g) => g === f ? s.replace(de, () => a) : disco(g);
};
const mueve = (f, filas) => {
  const p = PNG.sync.read(disco(f)); p.data.copyWithin(filas * p.width * 4, 0); p.data.fill(0, 0, filas * p.width * 4);
  const b = PNG.sync.write(p); return (g) => g === f ? b : disco(g);
};
for (const [nombre, lee, re] of [
  ["el trazo de la carga, retocado a mano", cambia(SHELL, trazo, trazo.replace(/^M(\d+)/, (_, n) => "M" + (+n + 3))), /shell\.html: el cuerpo se aparta/],
  ["la carga pierde el ojo", cambia(SHELL, trazo, trazo.replace(ojo, "")), /shell\.html: la ardilla tiene 2 piezas/],
  ["el ojo sale tapado", cambia(SHELL, trazo, trazo.replace(ojo, alReves)), /shell\.html: el ojo gira/],
  ["la carga cambia de tamaño y el arranque no", cambia(SHELL, "#mc-load .mcl-mark svg{width:56px;height:56px;", "#mc-load .mcl-mark svg{width:64px;height:64px;"), /ya no mide 56/],
  ["I.logo con su propio dibujo", cambia(UI, 'React.createElement("path",{d:ARDILLA.d})', `React.createElement("path",{d:"${trazo}"})`), /^I\.logo/],
  ["el informe vuelve al maletín", cambia(UI, 'g.fillText("Fuvy", xNombre, 70)', 'g.fillText("💼 Fuvy", 72, 70)'), /cabecera del informe/],
  ["el informe sin ardilla", cambia(UI, "g.fill(new Path2D(ARDILLA.d));", ""), /el informe mensual no lleva/],
  ["una densidad del arranque, 2 px más abajo", mueve(pngDe("xxhdpi"), 2), /mipmap-xxhdpi.*salta/],
  ["una densidad con el PNG de otra", (f) => disco(f === pngDe("hdpi") ? pngDe("xhdpi") : f), /mipmap-hdpi.*mide 576x576/],
  ["Android 12+ sin la ardilla", cambia(RES + "values/styles.xml", "@mipmap/splash_icono", "@mipmap/ic_launcher"), /^styles\.xml/],
  ["Android antiguo sin la ardilla", cambia(RES + "drawable/splash.xml", "@mipmap/splash_icono", "@mipmap/ic_launcher"), /^splash\.xml/],
]) {
  const f = revisa(lee); assert.ok(f.some((x) => re.test(x)), `el mutante «${nombre}» pasa sin que nadie lo vea: ${JSON.stringify(f)}`);
  console.log(`  \u2713 mutante cazado: ${nombre}`);
}
console.log("aely-logo-unico: OK");
