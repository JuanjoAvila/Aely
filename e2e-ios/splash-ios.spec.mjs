import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { PNG } from "pngjs";

/* Pantallas de arranque de la PWA en iPhone e iPad (2026-12-03). Safari no saca la pantalla de arranque
   del manifest: sin `apple-touch-startup-image` se veía blanco al abrir desde el icono. Comprueba
   que las metas están, que cada PNG responde 200 con las dimensiones que declara su `media`
   (iOS solo la usa si casa exacta), que dentro está la ardilla sin cuadrado alrededor y donde la
   pinta `#mc-load` (si no, salta al entrar la web), y que el SW no las precachea (no hacen falta sin conexión).
   Que iOS la ENSEÑE de verdad solo se ve en un iPhone real. */

const FONDO = [0x0b, 0x14, 0x0f];

// Qué hay dibujado sobre el fondo, en px CSS: caja, centro respecto al de la pantalla y blancos.
function dibujo(png, r) {
  const W = png.width, H = png.height, d = png.data;
  const distinto = (x, y, tol) => { const i = (y * W + x) * 4; return FONDO.some((f, n) => Math.abs(d[i + n] - f) > tol) || d[i + 3] !== 255; };
  let x0 = W, y0 = H, x1 = 0, y1 = 0, blancos = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!distinto(x, y, 0)) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
    if (d[(y * W + x) * 4] > 200) blancos++;
  }
  const esquina = (a, b, c, e) => [[a, b], [c, b], [a, e], [c, e]].every(([x, y]) => !distinto(x, y, 0));
  return {
    pantalla: esquina(0, 0, W - 1, H - 1), caja: x1 > x0 && esquina(x0, y0, x1 - 1, y1 - 1),
    alto: (y1 - y0) / r, cx: ((x0 + x1) - W) / 2 / r, cy: ((y0 + y1) - H) / 2 / r, blancos: blancos / ((x1 - x0) * (y1 - y0)),
  };
}

test("metas de arranque iOS y PNG con las dimensiones declaradas", async ({ page, request }) => {
  await page.goto("/");
  const titulo = await page.locator('meta[name="apple-mobile-web-app-title"]').getAttribute("content");
  expect(titulo).toBe("Fuvy");
  const links = await page.locator('link[rel="apple-touch-startup-image"]').evaluateAll((ls) =>
    ls.map((l) => ({ href: l.getAttribute("href"), media: l.getAttribute("media") })));
  expect(links.length, "metas apple-touch-startup-image").toBeGreaterThanOrEqual(6);
  // Tumbada (iPad, 3/12/2026), la `media` lleva los lados de la pantalla en vertical y el PNG va girado.
  let tumbadas = 0;
  for (const l of links) {
    const m = /device-width:\s*(\d+)px\).*device-height:\s*(\d+)px\).*-webkit-device-pixel-ratio:\s*(\d+)\).*orientation:\s*(portrait|landscape)/.exec(l.media);
    expect(m, "media legible: " + l.media).not.toBeNull();
    const res = await request.get("/" + l.href);
    expect(res.status(), l.href).toBe(200);
    const png = PNG.sync.read(await res.body());
    const w = Number(m[1]) * Number(m[3]), h = Number(m[2]) * Number(m[3]);
    if (m[4] === "landscape") tumbadas++;
    expect([png.width, png.height], l.href).toEqual(m[4] === "landscape" ? [h, w] : [w, h]);
    const dib = dibujo(png, Number(m[3]));
    expect(dib.pantalla, "esquinas de la pantalla del color de fondo: " + l.href).toBe(true);
    expect(dib.caja, "ardilla recortada, sin cuadrado: " + l.href).toBe(true);
    expect(Math.abs(dib.alto - 56), "alto de la ardilla " + dib.alto + ": " + l.href).toBeLessThanOrEqual(1);
    expect(Math.abs(dib.cx), "centrada a lo ancho " + dib.cx + ": " + l.href).toBeLessThanOrEqual(1);
    expect(Math.abs(dib.cy + 29), "29 px sobre el centro " + dib.cy + ": " + l.href).toBeLessThanOrEqual(1);
    expect(dib.blancos, "ardilla blanca: " + l.href).toBeGreaterThan(0.4);
    expect(dib.blancos, "silueta, no un bloque: " + l.href).toBeLessThan(0.85);
  }
  expect(tumbadas, "metas del iPad tumbado").toBeGreaterThanOrEqual(1);
  const sw = fs.readFileSync("public/sw.js", "utf8");
  const shell = sw.slice(sw.indexOf("const SHELL"), sw.indexOf("];", sw.indexOf("const SHELL")));
  expect(shell, "el SW no precachea las pantallas de arranque").not.toContain("splash-ios");
});
