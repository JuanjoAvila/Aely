import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { seedLoggedInDashboard } from "./fixtures.mjs";

/* recorte-lang (12/12): LANG.es salió del index a public/i18n/es.json, como en/ca. El riesgo
   es el arranque: si es.json no llega, TODO t() sale como clave cruda («d_networth»), porque es
   es el respaldo de los tres idiomas. Esto vigila que (1) en línea no se escape ninguna clave
   (cazaría un t() evaluado al cargar el módulo, antes del diccionario), (2) tras la primera
   carga el SW lo sirve sin red, en es y en en, y (3) sin red y sin caché se monta igual. */
const ES = JSON.parse(fs.readFileSync(new URL("../public/i18n/es.json", import.meta.url), "utf8"));
const EN = JSON.parse(fs.readFileSync(new URL("../public/i18n/en.json", import.meta.url), "utf8"));

async function clavesCrudas(page) {
  const texto = await page.locator("body").innerText();
  const palabras = texto.match(/\b[a-z0-9]+(?:_[a-z0-9]+)+\b/g) || [];
  return [...new Set(palabras.filter((p) => Object.prototype.hasOwnProperty.call(ES, p)))];
}

async function esperaSWConDiccionarios(page) {
  /* Con expect.poll y NO con page.waitForFunction: este espera a que el predicado devuelva algo
     truthy y una función async devuelve SIEMPRE una Promise, así que pasaba al instante con el SW
     aún instalándose (sin controller, caché a medias). Recargar sin red ahí es una carrera: en
     local casi siempre la gana, en CI cargado la perdió dos veces seguidas (run 50402282027). */
  await expect.poll(() => page.evaluate(async () => {
    if (!navigator.serviceWorker || !navigator.serviceWorker.controller) return false;
    const keys = await caches.keys();
    for (const k of keys) {
      const c = await caches.open(k);
      if ((await c.match("./")) && (await c.match("./i18n/es.json")) && (await c.match("./i18n/en.json"))) return true;
    }
    return false;
  }), { timeout: 30_000 }).toBe(true);
}

test("en línea: es llega antes del primer pintado y no se escapa ninguna clave", async ({ page }) => {
  await seedLoggedInDashboard(page);
  await page.goto("/");
  await expect(page.locator('[data-tour="hero"]')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".botnav")).toContainText(ES.tab_dash);
  expect(await clavesCrudas(page)).toEqual([]);
});

for (const lang of ["es", "en"]) {
  test(`sin red tras la primera carga: arranca en ${lang} desde la caché del SW`, async ({ page, context }) => {
    await seedLoggedInDashboard(page, lang === "es" ? {} : { settings: { autoPrices: false, theme: "green", lang } });
    await page.goto("/");
    await expect(page.locator('[data-tour="hero"]')).toBeVisible({ timeout: 15_000 });
    await esperaSWConDiccionarios(page);
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('[data-tour="hero"]')).toBeVisible({ timeout: 15_000 });
    const dict = lang === "es" ? ES : EN;
    await expect(page.locator(".botnav")).toContainText(dict.tab_dash);
    expect(await clavesCrudas(page)).toEqual([]);
    await context.setOffline(false);
  });
}

test.describe("sin service worker", () => {
  test.use({ serviceWorkers: "block" });
  test("si es.json no llega, la app se monta igual (nada de pantalla en blanco)", async ({ page }) => {
    await page.route("**/i18n/*.json", (r) => r.abort());
    await seedLoggedInDashboard(page);
    await page.goto("/");
    await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  });
});
