import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* i307 (20/12/2026): «Compartir cartera» y el conversor de monedas salen del index a
   public/compartir-datos.js y public/conversor.js (puerta común `PuertaTrozo`, 15-import-hoja).
   Lo que eso puede romper no es la hoja en sí (la cubren `e2e-ios/compartir-datos` y
   `divisas-sin-cambio`), sino abrirla POR PRIMERA VEZ sin red, y que si el fichero no llega la
   app avise y siga en vez de caerse. */

async function abrirAjustes(page) {
  await seedLoggedInDashboard(page, { settings: { lang: "es", autoPrices: false } });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
  await expect(page.locator(".set-card").first()).toBeVisible({ timeout: 10_000 });
}
const enCache = (page, f) => page.evaluate(async (f) => {
  let n = 0;
  for (const k of await caches.keys()) { const c = await caches.open(k); for (const r of await c.keys()) if (r.url.endsWith("/" + f)) n++; }
  return n;
}, f);
async function esperaPrecache(page) {
  await page.waitForFunction(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller), null, { timeout: 30_000 });
  for (const f of ["compartir-datos.js", "conversor.js"]) await expect.poll(() => enCache(page, f), { timeout: 30_000 }).toBeGreaterThan(0);
}
const filaCompartir = async (page) => {
  const fila = page.locator(".set-row", { hasText: "Compartir cartera" }).first();
  await fila.scrollIntoViewIfNeeded();
  return fila;
};
async function abrirConversor(page) {
  const ajustes = page.locator(".settings-push.open");
  await ajustes.locator("button.set-row").filter({ hasText: /Dinero/ }).first().click();
  await ajustes.locator("button.set-row").filter({ hasText: /Conversor/ }).first().click();
}

test("el index ya no trae las dos hojas; sin red desde antes, se abren igual desde Ajustes", async ({ page, context }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await abrirAjustes(page);
  await esperaPrecache(page);
  expect(await page.evaluate(() => [typeof CompartirDatosHoja, typeof CurConverterHoja]), "no se cargan hasta abrirlas").toEqual(["undefined", "undefined"]);
  await context.setOffline(true);

  await (await filaCompartir(page)).click();
  await expect(page.locator('[data-sheet="compartir-datos"]')).toBeVisible({ timeout: 10_000 });
  await page.keyboard.press("Escape");
  await page.evaluate(() => history.back());
  await expect(page.locator('[data-sheet="compartir-datos"]')).toHaveCount(0, { timeout: 10_000 });

  await abrirConversor(page);
  await expect(page.getByRole("button", { name: "€ EUR", exact: true }).first()).toBeVisible({ timeout: 10_000 });
  await expect(page.locator("span.num").first()).toBeVisible();
  expect(errores).toEqual([]);
});

/* Sin copia en caché y sin red, sw.js contesta con index.html: el <script> «carga» pero no trae la
   hoja. Es lo que deja un precacheo a medias. */
test("sin red y sin el fichero en caché: avisa, la app sigue, y con red abre sin cargarlo dos veces", async ({ page, context }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await abrirAjustes(page);
  await esperaPrecache(page);
  await page.evaluate(async () => { for (const k of await caches.keys()) await (await caches.open(k)).delete("./compartir-datos.js"); });
  expect(await enCache(page, "compartir-datos.js")).toBe(0);
  await context.setOffline(true);
  const fila = await filaCompartir(page);
  await fila.click();
  await expect(page.locator(".toast")).toHaveText(await page.evaluate(() => t("err_offline")));
  await expect(page.locator(".set-card").first()).toBeVisible();
  await expect(page.locator('[data-sheet="compartir-datos"]')).toHaveCount(0);
  await context.setOffline(false);
  await fila.click();
  await expect(page.locator('[data-sheet="compartir-datos"]')).toBeVisible({ timeout: 10_000 });
  expect(await page.locator('script[src="compartir-datos.js"]').count()).toBe(1);
  expect(errores.filter((m) => /already been declared|CompartirDatos/.test(m))).toEqual([]);
});
