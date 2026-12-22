import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { PNG } from "pngjs";

/* Pantallas de arranque de la PWA en iPhone e iPad (2026-12-03). Safari no saca la pantalla de arranque
   del manifest: sin `apple-touch-startup-image` se veía blanco al abrir desde el icono. Comprueba
   que las metas están, que cada PNG responde 200 con las dimensiones que declara su `media`
   (iOS solo la usa si casa exacta), que es entero del color de
   `#mc-load` (la ardilla entra animada en la web: si ya saliera aquí, se apagaría y volvería a
   entrar) y que el SW no las precachea (no hacen falta sin conexión).
   Que iOS la ENSEÑE de verdad solo se ve en un iPhone real. */

const FONDO = [0x0b, 0x14, 0x0f];

// Píxeles que no son el fondo opaco.
function distintos(png) {
  const d = png.data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] !== FONDO[0] || d[i + 1] !== FONDO[1] || d[i + 2] !== FONDO[2] || d[i + 3] !== 255) n++;
  return n;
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
    expect(distintos(png), "píxeles fuera del color de fondo: " + l.href).toBe(0);
  }
  expect(tumbadas, "metas del iPad tumbado").toBeGreaterThanOrEqual(1);
  const sw = fs.readFileSync("public/sw.js", "utf8");
  const shell = sw.slice(sw.indexOf("const SHELL"), sw.indexOf("];", sw.indexOf("const SHELL")));
  expect(shell, "el SW no precachea las pantallas de arranque").not.toContain("splash-ios");
});
