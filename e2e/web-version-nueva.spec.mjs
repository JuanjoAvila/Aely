import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

/* La web abierta en el PC se quedaba en la versión vieja (orden 82, 23/12/2026): el navegador solo
   busca un `sw.js` nuevo al cargar, y una ventana abierta semanas no vuelve a cargar. Aquí se publica
   OTRA versión con la página ya abierta y se vuelve a ella pasada la media hora. Servidor propio
   porque `page.route` no intercepta el script del service worker. */
const NUEVA = "9.99.999-web-abierta";
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json",
  ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

async function servidor() {
  const raiz = path.resolve("public"), s = { nueva: false, sinRed: false, pedidasSw: 0 };
  const srv = http.createServer((req, res) => {
    let ruta = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (ruta.endsWith("/")) ruta += "index.html";
    if (ruta === "/sw.js") s.pedidasSw++;
    if (s.sinRed) { req.socket.destroy(); return; }
    const f = path.join(raiz, ruta);
    if (!f.startsWith(raiz) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
    let cuerpo = fs.readFileSync(f);
    if (ruta === "/sw.js" && s.nueva) cuerpo = cuerpo.toString("utf8").replace(/const VERSION = "[^"]+";/, `const VERSION = "${NUEVA}";`);
    res.writeHead(200, { "content-type": TIPOS[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(cuerpo);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  s.url = `http://127.0.0.1:${srv.address().port}/`;
  s.cierra = () => { srv.closeAllConnections(); return new Promise((ok) => srv.close(ok)); };
  return s;
}

async function abre(page, url) {
  await seedLoggedInDashboard(page, { __seedOnce: true, settings: { lang: "es", autoPrices: false } });
  await page.goto(url);
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await expect(page.locator(".botnav")).toBeVisible();
  await expect.poll(() => page.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration();
    return !!(r && r.active && r.active.state === "activated" && navigator.serviceWorker.controller);
  }), { timeout: 20_000 }).toBe(true);
  await page.evaluate(() => { window.__mismaSesion = 1; });
}

// Volver a la ventana `min` minutos después: se adelanta el reloj y se avisa como al cambiar de ventana.
const vuelve = (page, min) => page.evaluate((ms) => {
  const real = Date.now.bind(Date); Date.now = () => real() + ms;
  document.dispatchEvent(new Event("visibilitychange"));
}, min * 60_000);

test("versión publicada con la página abierta: sale la pastilla y solo recarga al tocarla", async ({ page }) => {
  test.setTimeout(90_000);
  const s = await servidor();
  try {
    await abre(page, s.url);
    const pastilla = page.locator(".update-pill");
    s.nueva = true;
    const antes = s.pedidasSw;
    await vuelve(page, 5);
    await page.waitForTimeout(1500);
    expect(s.pedidasSw, "a los 5 min no se vuelve a preguntar").toBe(antes);
    await expect(pastilla).toHaveCount(0);

    await vuelve(page, 31);
    await expect(pastilla).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => window.__mismaSesion), "se ha recargado sola").toBe(1);

    await pastilla.click();
    await page.waitForFunction(() => !window.__mismaSesion, null, { timeout: 15_000 });
    await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
    expect(await page.evaluate(() => caches.keys())).toContain("micartera-" + NUEVA);
    await expect(page.locator(".botnav")).toBeVisible();
    await expect(pastilla).toHaveCount(0);
  } finally { await page.close(); await s.cierra(); }
});

// La portada sale siempre del paquete guardado: si esa versión no arranca, recargar a secas la repetiría.
test("no arranca y hay otra versión esperando: el «Recargar» de emergencia la deja entrar", async ({ page }) => {
  test.setTimeout(90_000);
  const s = await servidor();
  try {
    await abre(page, s.url);
    s.nueva = true;
    // Por la puerta de verdad, volver al rato: en la primera visita un `update()` a pelo baja la nueva sin avisar, a propósito.
    await vuelve(page, 31);
    await expect(page.locator(".update-pill")).toBeVisible({ timeout: 20_000 });
    // La que manda deja de arrancar: se queda la pantalla de carga con su botón.
    await page.addInitScript(() => { if (!sessionStorage.rota) { sessionStorage.rota = 1; Object.defineProperty(window, "React", { get() { throw new Error("rota"); }, set() {} }); } });
    await page.reload();
    const boton = page.locator("#mcl-retry");
    await expect(boton).toBeVisible({ timeout: 30_000 });
    await boton.click();
    // Solo las de la app: aquí la portada es «dev» y el worker 9.99.999, y al no casar `mcVersionEntera` abre «mc-antes» (vacía).
    await expect.poll(() => page.evaluate(() => caches.keys()).then((ks) => ks.filter((k) => k.startsWith("micartera-"))).catch(() => []), { timeout: 20_000 }).toEqual(["micartera-" + NUEVA]);
    await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  } finally { await page.close(); await s.cierra(); }
});

test("sin red al volver: ni error ni pastilla, y al recuperarla se entera", async ({ page }) => {
  test.setTimeout(90_000);
  const errores = []; page.on("pageerror", (e) => errores.push(String(e)));
  const s = await servidor();
  try {
    await abre(page, s.url);
    const pastilla = page.locator(".update-pill"), antes = s.pedidasSw;
    s.nueva = true; s.sinRed = true;
    await vuelve(page, 31);
    await expect.poll(() => s.pedidasSw, { timeout: 10_000 }).toBeGreaterThan(antes);
    await page.waitForTimeout(1500);
    await expect(pastilla).toHaveCount(0);
    await expect(page.locator(".botnav")).toBeVisible();
    expect(errores).toEqual([]);
    expect(await page.evaluate(() => window.__mismaSesion)).toBe(1);

    s.sinRed = false;
    await vuelve(page, 0);
    await expect(pastilla).toBeVisible({ timeout: 20_000 });
  } finally { await page.close(); await s.cierra(); }
});
