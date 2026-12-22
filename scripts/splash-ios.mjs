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
 * Qué hace: fondo `#0B140F` (el de `#mc-load`; el `background_color` del manifest es un punto más
 * azul y se notaría el cambio) con la ardilla a 56 px CSS de alto y 29 por encima del centro: el
 * tamaño y el sitio de la marca de `#mc-load` y del arranque nativo de iOS, para que no salte al
 * pintar la web (22/12/2026). La ardilla sale de `scripts/recursos/ardilla-1024-transparente.png`:
 * `public/icon-512.png` es opaco y dejaría un cuadrado, y fuera de `public/` no suma descarga.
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
const ARDILLA = path.join(raiz, "scripts", "recursos", "ardilla-1024-transparente.png");
const ALTO_CSS = 56, SUBE_CSS = 29;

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

// Caja de lo dibujado: el lienzo de 1024 trae margen, y desigual; los 56 px son de la ardilla.
function caja(ic) {
  let x0 = ic.width, y0 = ic.height, x1 = 0, y1 = 0;
  for (let y = 0; y < ic.height; y++) for (let x = 0; x < ic.width; x++) {
    if (ic.data[(y * ic.width + x) * 4 + 3] <= 8) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
  }
  return { x0, y0, x1, y1 };
}

/* Media de todos los píxeles del original que caen en el cuadro [xa, xb) x [ya, yb). Se reduce entre
   5 y 8 veces: el muestreo bilineal solo miraba cuatro y dejaba dientes en el borde. */
function media(ic, xa, ya, xb, yb) {
  const out = [0, 0, 0, 0], area = (xb - xa) * (yb - ya);
  for (let y = Math.max(0, Math.floor(ya)); y < Math.min(ic.height, yb); y++) {
    const py = Math.min(yb, y + 1) - Math.max(ya, y);
    for (let x = Math.max(0, Math.floor(xa)); x < Math.min(ic.width, xb); x++) {
      const i = (y * ic.width + x) * 4, w = py * (Math.min(xb, x + 1) - Math.max(xa, x)) / area;
      const a = ic.data[i + 3] / 255 * w;  // premultiplicado para que el borde no oscurezca
      out[0] += ic.data[i] * a; out[1] += ic.data[i + 1] * a; out[2] += ic.data[i + 2] * a; out[3] += a;
    }
  }
  return out;
}

function genera(ic, p) {
  const [W, H] = lados(p), c = caja(ic), k = (c.y1 - c.y0) / (ALTO_CSS * p.r);
  const png = new PNG({ width: W, height: H, colorType: 2, inputColorType: 2, inputHasAlpha: false });
  png.data = Buffer.alloc(W * H * 3);
  for (let i = 0; i < W * H; i++) { png.data[i * 3] = FONDO[0]; png.data[i * 3 + 1] = FONDO[1]; png.data[i * 3 + 2] = FONDO[2]; }
  const ancho = (c.x1 - c.x0) / k, alto = ALTO_CSS * p.r;
  const ox = (W - ancho) / 2, oy = H / 2 - SUBE_CSS * p.r - alto / 2;
  for (let y = Math.floor(oy); y < oy + alto; y++) for (let x = Math.floor(ox); x < ox + ancho; x++) {
    const xa = c.x0 + (x - ox) * k, ya = c.y0 + (y - oy) * k;
    const [r, g, b, a] = media(ic, xa, ya, xa + k, ya + k);
    const j = (y * W + x) * 3;
    png.data[j] = Math.round(r + FONDO[0] * (1 - a));
    png.data[j + 1] = Math.round(g + FONDO[1] * (1 - a));
    png.data[j + 2] = Math.round(b + FONDO[2] * (1 - a));
  }
  return PNG.sync.write(png, { colorType: 2, inputColorType: 2, inputHasAlpha: false, deflateLevel: 9, deflateStrategy: 0 });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--metas")) { for (const p of IMAGENES) console.log(meta(p)); process.exit(0); }
  const ic = PNG.sync.read(fs.readFileSync(ARDILLA));
  fs.mkdirSync(SALIDA, { recursive: true });
  let total = 0;
  for (const p of IMAGENES) {
    const buf = genera(ic, p);
    fs.writeFileSync(path.join(SALIDA, nombre(p)), buf);
    total += buf.length;
    console.log(nombre(p), (buf.length / 1024).toFixed(1) + " KB");
  }
  console.log("total", (total / 1024).toFixed(1) + " KB");
}
