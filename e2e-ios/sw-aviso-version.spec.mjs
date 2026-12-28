import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, estadoHeredado } from "../e2e/fixtures.mjs";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

/* Aviso «Nueva versión» del service worker (2026-12-03).
   Fallo medido en WebKit (motor de Safari): en la PRIMERA visita, sin SW previo, salía la pill
   «Nueva versión · toca para actualizar» en 5 de 6 arranques, y al tocarla no pasaba nada.
   Causa: 12-boot.js miraba `navigator.serviceWorker.controller` DENTRO de `statechange`; en WebKit
   el evento `installed` llega cuando el SW ya ha hecho `clients.claim()`, así que la primera
   instalación parecía una actualización. Y el botón mandaba `skipWaiting` a un worker ya activo:
   sin `controllerchange`, sin recarga.
   Caso 1: primera visita limpia (contexto nuevo cada vez) x6 -> nunca hay pill.
   Caso 2: versión nueva DE VERDAD (sw.js con otra VERSION en la segunda visita) -> sale la pill y
   al tocarla la página se recarga con el SW nuevo. Solo datos sintéticos. */

const HOY = "2026-10-14";

async function siembra(page) {
  const b = estadoHeredado(HOY);
  await seedLoggedInDashboard(page, { __seedOnce: true, ...b, obAccounts: b.obAccounts.map((o) => ({ ...o, key: o.id })),
    settings: { lang: "es", autoPrices: false, theme: "green" } });
}

async function arranca(page, url = "/") {
  await page.goto(url);
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
}

// Espera a que el SW esté activo Y controlando la página (lo que dispara el fallo en WebKit).
async function esperaSwControla(page) {
  await expect.poll(() => page.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration();
    return !!(r && r.active && r.active.state === "activated" && navigator.serviceWorker.controller);
  }), { timeout: 20_000 }).toBe(true);
}

test.describe("SW · aviso de versión", () => {
  test("primera visita limpia: sin pill «Nueva versión» (6 arranques)", async ({ browser }) => {
    test.setTimeout(180_000);
    const conPill = [];
    for (let i = 0; i < 6; i++) {
      const ctx = await browser.newContext({ ...test.info().project.use });
      const page = await ctx.newPage();
      await siembra(page);
      await arranca(page);
      await esperaSwControla(page);
      await page.waitForTimeout(1500); // margen para que llegue un `statechange` tardío
      if (await page.locator(".update-pill").count()) conPill.push(i + 1);
      await ctx.close();
    }
    expect(conPill, "arranques con pill falsa: " + conPill.join(",")).toEqual([]);
  });

  /* Servidor propio para este caso: `page.route` no intercepta el script del SW en Chromium (y en
     WebKit no es fiable), así que un http mínimo sirve `public/` y, cuando toca, un `sw.js` con
     otra VERSION. Cierra al acabar. */
  test("versión nueva de verdad: sale la pill y al tocarla recarga con el SW nuevo", async ({ page }) => {
    test.setTimeout(90_000);
    const NUEVA = "9.99.999-ios-prueba";
    const RAIZ = path.resolve("public");
    const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json",
      ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".css": "text/css", ".webmanifest": "application/manifest+json" };
    let servirNueva = false;
    const srv = http.createServer((req, res) => {
      let ruta = decodeURIComponent(new URL(req.url, "http://x").pathname);
      if (ruta.endsWith("/")) ruta += "index.html";
      const f = path.join(RAIZ, ruta);
      if (!f.startsWith(RAIZ) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
      let cuerpo = fs.readFileSync(f);
      if (ruta === "/sw.js" && servirNueva) cuerpo = cuerpo.toString("utf8").replace(/const VERSION = "[^"]+";/, 'const VERSION = "' + NUEVA + '";');
      res.writeHead(200, { "content-type": TIPOS[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" });
      res.end(cuerpo);
    });
    await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
    const BASE = "http://127.0.0.1:" + srv.address().port + "/";
    try {
      await siembra(page);
      await arranca(page, BASE);
      await esperaSwControla(page);
      await page.waitForTimeout(800);
      await expect(page.locator(".update-pill")).toHaveCount(0);

      // Segunda visita: el servidor ya tiene otra versión del SW.
      servirNueva = true;
      await page.reload();
      await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
      await dismissNews(page);
      // El navegador comprueba el SW al navegar; por si tarda, lo forzamos.
      await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); if (r) await r.update().catch(() => {}); });
      const pill = page.locator(".update-pill").first();
      await expect(pill).toBeVisible({ timeout: 20_000 });

      await page.evaluate(() => { window.__antesDeActualizar = 1; });
      await pill.click();
      await page.waitForFunction(() => !window.__antesDeActualizar, null, { timeout: 15_000 }); // ha recargado
      await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
      const cachés = await page.evaluate(() => caches.keys());
      expect(cachés, "caché del SW nuevo").toContain("micartera-" + NUEVA);
      await expect(page.locator(".update-pill")).toHaveCount(0);
    } finally {
      await page.close().catch(() => {});
      await new Promise((ok) => srv.close(ok));
    }
  });
});
