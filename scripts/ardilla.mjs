#!/usr/bin/env node
/**
 * LA ARDILLA EN PEQUEÑO: la pantalla de carga web y el arranque nativo de Android, del mismo trazo.
 *
 * Las dos se ven una detrás de otra al abrir: si el dibujo, el tamaño o el sitio no son los mismos,
 * se nota un salto. Por eso salen de aquí las dos y ninguna se toca a mano:
 *   1. Lee el maestro (scripts/recursos/ardilla.svg), lo simplifica con curvas encadenadas en
 *      rejilla entera y lo escribe en el <svg> de `#mc-load` (src/shell.html). `I.logo` lo lee de ahí.
 *   2. Pinta ESE trazo, no el maestro, en los PNG del arranque (mipmap-*\/splash_icono.png).
 *
 * El lienzo de 288 dp es el que Android 12+ da al icono del arranque cuando no lleva fondo propio, y
 * lo centra en la pantalla. La marca web va 29 px por encima del centro (debajo está el nombre), así
 * que la subida va DENTRO del lienzo. Android recorta fuera de un círculo de 192 dp: cabe de sobra.
 *
 *   node scripts/ardilla.mjs             → escribe
 *   node scripts/ardilla.mjs --comprobar → no escribe nada; sale con 1 si algo no coincide
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";

const raiz = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const MAESTRO = "scripts/recursos/ardilla.svg", SHELL = "src/shell.html";
/* Rejilla de 220 de alto y 0,3 px de tolerancia a 94 px. El tope del encargo es 0,4, pero con esta
   rejilla afinar a 0,3 no cuesta letras (266 contra 248-289 de las demás probadas). */
export const REJILLA = 220, TOLERANCIA = 0.3, LADO = 94;
export const ALTO_DP = 56, SUBE_DP = 29, LIENZO_DP = 288;
export const DENSIDADES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
export const pngDe = (d) => `android/app/src/main/res/mipmap-${d}/splash_icono.png`;

/* ---------- 1. Leer trazos ---------- */
const CUANTOS = { M: 2, L: 2, C: 6, S: 4, A: 7, Z: 0 };
/** Trazo → subtrazos, cada uno una lista de [inicio, tirador, tirador, fin] (recta: sin tiradores). */
export function trozos(d) {
  const out = []; let x = 0, y = 0, x0 = 0, y0 = 0, px = 0, py = 0, sub = null;
  for (const [, c, resto] of d.matchAll(/([a-z])([^a-z]*)/gi)) {
    const C = c.toUpperCase(), rel = c !== C, k = CUANTOS[C], n = (resto.match(/-?\d*\.?\d+/g) || []).map(Number);
    if (k === undefined) throw new Error(`orden de trazo que no se sabe leer: ${c}`);
    let i = 0, orden = C;
    do {
      const a = n.slice(i, i + k), X = (v) => v + (rel ? x : 0), Y = (v) => v + (rel ? y : 0); i += k;
      if (orden === "Z") { if (Math.hypot(x - x0, y - y0) > 1e-9) sub.push([[x, y], null, null, [x0, y0]]); x = px = x0; y = py = y0; }
      else if (orden === "M") { x = x0 = px = X(a[0]); y = y0 = py = Y(a[1]); out.push(sub = []); orden = "L"; }
      else if (orden === "L") { const p = [X(a[0]), Y(a[1])]; sub.push([[x, y], null, null, p]); [x, y] = [px, py] = p; }
      else if (orden === "A") {
        const p = [X(a[5]), Y(a[6])], dx = p[0] - x, dy = p[1] - y, h = Math.hypot(dx, dy) / 2, r = Math.max(a[0], h);
        const m = Math.sqrt(r * r - h * h) * (a[4] ? 1 : -1) * (a[3] ? -1 : 1), cx = x + dx / 2 - dy / 2 / h * m, cy = y + dy / 2 + dx / 2 / h * m;
        const a0 = Math.atan2(y - cy, x - cx); let a1 = Math.atan2(p[1] - cy, p[0] - cx), antes = [x, y];
        if (a[4] && a1 < a0) a1 += 2 * Math.PI; else if (!a[4] && a1 > a0) a1 -= 2 * Math.PI;
        for (let j = 1; j <= 24; j++) { const g = a0 + (a1 - a0) * j / 24, q = j === 24 ? p : [cx + r * Math.cos(g), cy + r * Math.sin(g)]; sub.push([antes, null, null, q]); antes = q; }
        [x, y] = [px, py] = p;
      } else {
        const b = orden === "S" ? [2 * x - px, 2 * y - py] : [X(a[0]), Y(a[1])], q = orden === "S" ? a : a.slice(2), p = [X(q[2]), Y(q[3])];
        sub.push([[x, y], b, [X(q[0]), Y(q[1])], p]); px = X(q[0]); py = Y(q[1]); [x, y] = p;
      }
    } while (i < n.length);
  }
  return out;
}
/** Subtrazo → polígono cerrado y denso. */
export function puntos(sub, n = 30) {
  const o = [];
  for (const [a, b, c, d] of sub) {
    const l = b ? n : Math.max(1, Math.ceil(Math.hypot(d[0] - a[0], d[1] - a[1]) / 2));
    for (let i = 0; i < l; i++) {
      const t = i / l, s = 1 - t;
      o.push([0, 1].map((k) => b ? s * s * s * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t * t * t * d[k] : a[k] + (d[k] - a[k]) * t));
    }
  }
  return o;
}
/** Lo más que se aleja un punto de A del borde de B. En los dos sentidos: si no, no se ve lo que falta. */
export function lejos(A, B) {
  let mal = 0;
  for (const [x, y] of A) {
    let m = Infinity;
    for (let i = 0, j = B.length - 1; i < B.length; j = i++) {
      const [ax, ay] = B[j], dx = B[i][0] - ax, dy = B[i][1] - ay, l = dx * dx + dy * dy;
      const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0, ex = x - ax - t * dx, ey = y - ay - t * dy;
      m = Math.min(m, ex * ex + ey * ey);
    }
    mal = Math.max(mal, m);
  }
  return Math.sqrt(mal);
}
/** El maestro en unidades de la rejilla: [cuerpo, ojo, cola], el ancho de la caja y las esquinas del ojo. */
export function maestro(svg) {
  const crudos = [...svg.matchAll(/<path[^>]* d="([^"]+)"/g)].flatMap((m) => trozos(m[1])), subs = crudos.map((s) => puntos(s, 40));
  const todo = subs.flat(), xs = todo.map((p) => p[0]), ys = todo.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), k = REJILLA / (Math.max(...ys) - y0);
  const a = ([x, y]) => [(x - x0) * k, (y - y0) * k];
  // El ojo es arco (24 trozos), recta, arco y recta: sus esquinas son donde empieza cada uno.
  return { subs: subs.map((s) => s.map(a)), ancho: Math.round((Math.max(...xs) - x0) * k), esquinas: [0, 24, 25, 49].map((i) => a(crudos[1][i][0])) };
}

/* ---------- 2. Simplificar ---------- */
/* Cada nudo es un punto y UN tirador que vale para los dos lados: la curva no hace esquinas y el
   trazo se escribe con `s`, cuatro números por tramo en vez de seis. Los nudos se mueven de uno en
   uno por la rejilla entera contra un mapa de distancias al borde del maestro. */
export function simplifica(P, tope) {
  const F = 5, R = 16, xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), x0 = Math.floor(Math.min(...xs)) - 6, y0 = Math.floor(Math.min(...ys)) - 6;
  const W = Math.ceil((Math.max(...xs) + 6 - x0) * F), H = Math.ceil((Math.max(...ys) + 6 - y0) * F), D = new Float32Array(W * H).fill(R / F);
  const S = [0];
  for (let i = 0; i < P.length; i++) {
    const A = P[i], B = P[(i + 1) % P.length], largo = Math.hypot(B[0] - A[0], B[1] - A[1]), L = Math.max(1, Math.ceil(largo * F)); S.push(S[i] + largo);
    for (let k = 0; k < L; k++) {
      const X = (A[0] + (B[0] - A[0]) * k / L - x0) * F, Y = (A[1] + (B[1] - A[1]) * k / L - y0) * F;
      for (let v = Math.max(0, Math.ceil(Y - R)); v <= Math.min(H - 1, Y + R); v++) for (let u = Math.max(0, Math.ceil(X - R)); u <= Math.min(W - 1, X + R); u++) {
        const q = Math.hypot(u - X, v - Y) / F; if (q < D[v * W + u]) D[v * W + u] = q;
      }
    }
  }
  const dist = (x, y) => {
    const X = (x - x0) * F, Y = (y - y0) * F, u = Math.floor(X), v = Math.floor(Y), a = X - u, b = Y - v, z = v * W + u;
    return u < 0 || v < 0 || u >= W - 1 || v >= H - 1 ? R / F : (D[z] * (1 - a) + D[z + 1] * a) * (1 - b) + (D[z + W] * (1 - a) + D[z + W + 1] * a) * b;
  };
  const T = S[P.length], en = (s) => { s = (s % T + T) % T; let a = 0, b = P.length; while (b - a > 1) { const m = (a + b) >> 1; if (S[m] <= s) a = m; else b = m; } return P[a]; };
  const nudo = (s, h) => { const p = en(s), a = en(s - 1.5), b = en(s + 1.5), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { s, v: [p[0], p[1], (b[0] - a[0]) / l * h, (b[1] - a[1]) / l * h].map(Math.round) }; };
  const tramo = (A, B) => {
    let c = 0, m = 0;
    for (let i = 0; i < 14; i++) {
      const t = (i + .5) / 14, s = 1 - t, w1 = 3 * s * s * t, w2 = 3 * s * t * t, a = s * s * s + w1, b = t * t * t + w2;
      const q = dist(a * A.v[0] + w1 * A.v[2] + b * B.v[0] - w2 * B.v[2], a * A.v[1] + w1 * A.v[3] + b * B.v[1] - w2 * B.v[3]);
      m = Math.max(m, q); c += q * q * .02 + (q > tope ? (q - tope) ** 2 * 30 + .5 : 0);
    }
    return [c, m];
  };
  const PASOS = [[0], [1], [2], [3], [0, 1], [2, 3], [0, 2], [1, 3]];
  const asienta = (K, quien) => {
    let vivos = new Set(quien || K.keys());
    for (let vuelta = 0; vuelta < 60 && vivos.size; vuelta++) {
      const luego = new Set();
      for (const i of vivos) {
        const n = K.length, A = K[(i + n - 1) % n], B = K[i], C = K[(i + 1) % n]; let mejor = tramo(A, B)[0] + tramo(B, C)[0], hubo = false;
        for (const [a, b] of PASOS) for (const da of [-1, 1, -2, 2]) for (const db of b === undefined ? [0] : [-1, 1]) {
          const antes = B.v.slice(); B.v[a] += da; if (b !== undefined) B.v[b] += db;
          const q = tramo(A, B)[0] + tramo(B, C)[0]; if (q < mejor - 1e-9) { mejor = q; hubo = true; } else B.v = antes;
        }
        if (hubo) [i, (i + 1) % n, (i + n - 1) % n].forEach((q) => luego.add(q));
      }
      vivos = luego;
    }
    return K;
  };
  const peor = (K) => K.map((A, i) => [tramo(A, K[(i + 1) % K.length])[1], i]).sort((a, b) => b[0] - a[0])[0];
  const copia = (K) => K.map((k) => ({ s: k.s, v: k.v.slice() })), estira = (k, f) => { k.v[2] = Math.round(k.v[2] * f); k.v[3] = Math.round(k.v[3] * f); };
  let K = asienta(Array.from({ length: 10 }, (_, i) => nudo(T * i / 10, T / 30)));
  for (let g = 0; g < 80 && peor(K)[0] > tope; g++) { // un nudo más donde peor va
    const w = peor(K)[1], n = K.length, ds = ((K[(w + 1) % n].s - K[w].s) % T + T) % T || T; K = copia(K); K.splice(w + 1, 0, nudo(K[w].s + ds / 2, ds / 6));
    estira(K[w], .75); estira(K[(w + 2) % K.length], .75); asienta(K);
  }
  for (let hubo = true; hubo;) { // fuera los que sobren
    let mejor = null;
    for (let i = 0; i < K.length; i++) {
      const Q = copia(K); Q.splice(i, 1); const n = Q.length, a = (i + n - 1) % n, b = i % n; estira(Q[a], 1.35); estira(Q[b], 1.35);
      asienta(Q, [a, b, (a + n - 1) % n, (b + 1) % n]); if (peor(Q)[0] <= tope && (!mejor || escribe(Q).length < escribe(mejor).length)) mejor = Q;
    }
    if ((hubo = !!mejor)) K = mejor;
  }
  for (let hubo = true; hubo;) { // y a igual dibujo, menos letras
    hubo = false;
    for (const k of K) for (let a = 0; a < 4; a++) for (const da of [-1, 1, -2, 2]) { const l = escribe(K).length, v = k.v[a]; k.v[a] += da; if (escribe(K).length < l && peor(K)[0] <= tope) hubo = true; else k.v[a] = v; }
  }
  return K;
}
const junta = (n) => n.map(Math.round).reduce((s, v, i) => s + (i && v >= 0 ? " " : "") + v, "");
/** Nudos → trazo cerrado. Da igual por cuál se empiece: se elige el que menos letras gasta. */
export function escribe(K) {
  return K.map((_, r) => {
    const Q = [...K.slice(r), ...K.slice(0, r)]; let [px, py] = Q[0].v, s = "M" + junta([px, py]);
    for (let i = 1; i <= Q.length; i++) {
      const [a, b, ha, hb] = Q[i % Q.length].v, q = [a - ha - px, b - hb - py, a - px, b - py];
      s += i === 1 ? "c" + junta([Q[0].v[2], Q[0].v[3], ...q]) : (i === 2 ? "s" : q[0] < 0 ? "" : " ") + junta(q); px = a; py = b;
    }
    return s + "z";
  }).sort((a, b) => a.length - b.length)[0];
}
/* El ojo son dos arcos y dos rectas: se redondea tal cual. Gira al revés que el cuerpo, y eso es lo
   que lo deja hueco sin tener que poner `fill-rule`. */
export function ojo(svg) {
  const [a, b, c, d] = maestro(svg).esquinas.map((p) => p.map(Math.round)), r = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2);
  return `M${junta(a)}a${r} ${r} 0 0 1 ${junta([b[0] - a[0], b[1] - a[1]])}l${junta([c[0] - b[0], c[1] - b[1]])}a${r} ${r} 0 0 1 ${junta([d[0] - c[0], d[1] - c[1]])}z`;
}

/* ---------- 3. Pintar ---------- */
/** Cobertura (0-1) de un trazo en un lienzo de w×h, con el relleno por defecto del navegador (nonzero). */
export function cobertura(d, w, h, k, ox, oy, sub = 8) {
  const C = new Float32Array(w * h), aristas = [];
  for (const s of trozos(d)) { const P = puntos(s).map(([x, y]) => [x * k + ox, y * k + oy]); P.forEach((p, i) => aristas.push([p, P[(i + 1) % P.length]])); }
  for (let f = 0; f < h * sub; f++) {
    const y = (f + .5) / sub, cruces = [];
    for (const [[ax, ay], [bx, by]] of aristas) if (ay <= y !== by <= y) cruces.push([ax + (bx - ax) * (y - ay) / (by - ay), by > ay ? 1 : -1]);
    cruces.sort((a, b) => a[0] - b[0]);
    for (let i = 0, g = 0; i < cruces.length - 1; i++) {
      g += cruces[i][1]; if (!g) continue;
      const a = cruces[i][0], b = cruces[i + 1][0], z = Math.floor(f / sub) * w;
      for (let x = Math.max(0, Math.floor(a)); x < Math.min(w, b); x++) C[z + x] += Math.max(0, Math.min(b, x + 1) - Math.max(a, x)) / sub;
    }
  }
  return C;
}
/** El arranque nativo de una densidad: blanco sobre transparente. */
export function arranque(d, ancho, dens) {
  const lado = LIENZO_DP * dens, k = ALTO_DP * dens / REJILLA, C = cobertura(d, lado, lado, k, (lado - ancho * k) / 2, lado / 2 - (SUBE_DP + ALTO_DP / 2) * dens);
  const png = new PNG({ width: lado, height: lado }); for (let i = 0; i < C.length; i++) { png.data.fill(255, i * 4, i * 4 + 3); png.data[i * 4 + 3] = Math.round(Math.min(1, C[i]) * 255); }
  return png;
}
/** Lo que hay hoy en `#mc-load`: el trazo y el ancho de su caja. */
export function delHtml(html) {
  const m = html.match(/<div class="mcl-mark"[^>]*><svg viewBox="0 0 (\d+) (\d+)"[^>]*><path d="([^"]+)"\/><\/svg>/);
  return m && { ancho: +m[1], alto: +m[2], d: m[3] };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mira = process.argv.includes("--comprobar"), en = (f) => path.join(raiz, f), svg = fs.readFileSync(en(MAESTRO), "utf8"), { subs, ancho } = maestro(svg);
  const tope = TOLERANCIA / LADO * REJILLA * .93, d = escribe(simplifica(subs[0], tope)) + ojo(svg) + escribe(simplifica(subs[2], tope));
  const html = fs.readFileSync(en(SHELL), "utf8"), nuevo = html.replace(/(<div class="mcl-mark"[^>]*>)<svg[\s\S]*?<\/svg>/, (_, a) => `${a}<svg viewBox="0 0 ${ancho} ${REJILLA}" fill="currentColor"><path d="${d}"/></svg>`);
  let mal = 0; const dice = (f, igual) => { if (!igual) mal++; console.log(`${igual ? "igual " : mira ? "MAL   " : "escrito"} ${f}`); };
  dice(SHELL, nuevo === html); if (!mira && nuevo !== html) fs.writeFileSync(en(SHELL), nuevo);
  for (const [n, dens] of Object.entries(DENSIDADES)) {
    const png = arranque(d, ancho, dens), f = en(pngDe(n)), hay = fs.existsSync(f) && PNG.sync.read(fs.readFileSync(f)), igual = !!hay && hay.width === png.width && hay.data.equals(png.data);
    dice(pngDe(n), igual); if (!mira && !igual) fs.writeFileSync(f, PNG.sync.write(png));
  }
  console.log(`${d.length} letras, caja ${ancho}x${REJILLA}`); if (mira && mal) process.exit(1);
}
