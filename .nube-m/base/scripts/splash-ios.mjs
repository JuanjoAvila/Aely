#!/usr/bin/env node
/**
 * PANTALLAS DE ARRANQUE DE LA PWA EN IPHONE Y IPAD (2026-12-03).
 *
 * Safari NO genera pantalla de arranque a partir del manifest (Android sí): sin
 * `apple-touch-startup-image`, al abrir Fuvy desde el icono se ve blanco/vacío hasta que pinta.
 * Y solo usa la imagen si su tamaño casa EXACTO con la pantalla (por eso una por modelo, con
 * `media` por device-width/height y pixel-ratio, en vertical: el manifest fija `portrait`).
 *
 * El iPad, además, en horizontal (3/12/2026): se usa tumbado y ahí pide otra imagen, la misma
 * `media` con `orientation: landscape` (device-width/height NO se giran: son los de la pantalla en
 * vertical) y el PNG girado. Sin ella, abierto tumbado se veía vacío hasta que pintaba. El iPhone
 * se queda solo en vertical: el manifest fija `portrait` y serían nueve PNG más para nada.
 *
 * Qué hace: solo el fondo `#0B140F`, el de `#mc-load` con el tema verde (el `background_color` del manifest es un
 * punto más azul y se notaría el cambio). Con otro tema el cambio se ve: iOS elige la imagen por el tamaño de la
 * pantalla y no sabe qué tema lleva la app. Liso a propósito (22/12/2026): en la carga animada la ardilla
 * entra saltando por detrás de «Fuvy», y con ella ya puesta aquí se apagaría y volvería a entrar.
 * La imagen sigue haciendo falta aunque no lleve nada: sin ella iOS enseña blanco.
 * PNG en RGB plano: comprimen muy bien. Cero dependencias nuevas (`pngjs` ya estaba en
 * devDependencies). NO se precachean en `sw.js`: iOS las guarda al instalar.
 *
 *   node scripts/splash-ios.mjs          → escribe public/splash-ios/*.png
 *   node scripts/splash-ios.mjs --metas  → imprime las <link> para src/shell.html
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";

const raiz = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SALIDA = path.join(raiz, "public", "splash-ios");
const FONDO = [0x0b, 0x14, 0x0f];

/* Tamaños CSS vigentes (ancho x alto @ densidad). Si sale un iPhone o un iPad con pantalla nueva,
   se añade aquí, se relanza el script y se pegan las metas que imprime con --metas. */
export const PANTALLAS = [
  { w: 375, h: 667, r: 2 },  // SE 2.ª/3.ª gen., 8
  { w: 414, h: 896, r: 2 },  // XR, 11
  { w: 375, h: 812, r: 3 },  // X, XS, 11 Pro, 12/13 mini
  { w: 390, h: 844, r: 3 },  // 12, 13, 14, 16e
  { w: 428, h: 926, r: 3 },  // 12/13 Pro Max, 14 Plus
  { w: 393, h: 852, r: 3 },  // 14 Pro, 15, 15 Pro, 16
  { w: 430, h: 932, r: 3 },  // 14 Pro Max, 15 Plus/Pro Max, 16 Plus
  { w: 402, h: 874, r: 3 },  // 16 Pro
  { w: 440, h: 956, r: 3 },  // 16 Pro Max
  { w: 744, h: 1133, r: 2 },   // iPad mini 6.ª gen. y A17 Pro
  { w: 768, h: 1024, r: 2 },   // iPad 9,7" (5.ª/6.ª gen.), Air 1/2, mini 4/5
  { w: 810, h: 1080, r: 2 },   // iPad 10,2" (7.ª/8.ª/9.ª gen.)
  { w: 820, h: 1180, r: 2 },   // iPad 10,9" (10.ª gen., A16), Air 4/5, Air 11"
  { w: 834, h: 1112, r: 2 },   // iPad Air 3, Pro 10,5"
  { w: 834, h: 1194, r: 2 },   // iPad Pro 11" (1.ª a 4.ª gen.)
  { w: 834, h: 1210, r: 2 },   // iPad Pro 11" (M4)
  { w: 1024, h: 1366, r: 2 },  // iPad Pro 12,9", Air 13"
  { w: 1032, h: 1376, r: 2 },  // iPad Pro 13" (M4)
];

/* Cada pantalla en vertical y, si es iPad (de 744 px de ancho en adelante), también tumbada. */
export const IMAGENES = PANTALLAS.flatMap((p) => p.w >= 744 ? [p, { ...p, tumbada: true }] : [p]);

// Píxeles reales del PNG: tumbada, el ancho es el lado largo.
function lados(p) { return p.tumbada ? [p.h * p.r, p.w * p.r] : [p.w * p.r, p.h * p.r]; }

export function nombre(p) { const [W, H] = lados(p); return "splash-" + W + "x" + H + ".png"; }

export function meta(p) {
  return '<link rel=apple-touch-startup-image href=splash-ios/' + nombre(p) + ' media="(device-width: ' + p.w +
    'px) and (device-height: ' + p.h + 'px) and (-webkit-device-pixel-ratio: ' + p.r + ') and (orientation: ' +
    (p.tumbada ? "landscape" : "portrait") + ')">';
}

function genera(p) {
  const [W, H] = lados(p);
  const png = new PNG({ width: W, height: H, colorType: 2, inputColorType: 2, inputHasAlpha: false });
  png.data = Buffer.alloc(W * H * 3);
  for (let i = 0; i < W * H; i++) { png.data[i * 3] = FONDO[0]; png.data[i * 3 + 1] = FONDO[1]; png.data[i * 3 + 2] = FONDO[2]; }
  return PNG.sync.write(png, { colorType: 2, inputColorType: 2, inputHasAlpha: false, deflateLevel: 9, deflateStrategy: 0 });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--metas")) { for (const p of IMAGENES) console.log(meta(p)); process.exit(0); }
  fs.mkdirSync(SALIDA, { recursive: true });
  let total = 0;
  for (const p of IMAGENES) {
    const buf = genera(p);
    fs.writeFileSync(path.join(SALIDA, nombre(p)), buf);
    total += buf.length;
    console.log(nombre(p), (buf.length / 1024).toFixed(1) + " KB");
  }
  console.log("total", (total / 1024).toFixed(1) + " KB");
}
