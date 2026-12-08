import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* AJUSTES → ATAJO DE IPHONE (aely-ios, 03/12). En la PWA no hay puente nativo, así que el grupo de
   Notificaciones no se pinta y la URL de `ingest` (con la clave del usuario) no se podía sacar de
   ningún sitio: sin ella no hay Atajo de iOS que apunte las compras de Apple Pay
   (docs/ios/ATAJOS.md). Aquí se comprueba que, SIN Capacitor, la fila sale y copia la URL de
   siempre (`mcIngestUrl`), y que con el puente nativo no aparece (Android ya la configura solo).
   Desde el 08/12 solo en iPhone/iPad: en el Chrome de Android salía «Atajo de iPhone» sin iPhone. */

const UA_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

async function abrir(page, { nativo, filas, ios = true }) {
  await seedLoggedInDashboard(page, { settings: { autoPrices: false, theme: "dark" },
    __cloudRows: { ingest_tokens: filas } });
  await page.addInitScript(({ nativo, ios }) => {
    window.__copiado = [];
    try {
      Object.defineProperty(navigator, "clipboard", { configurable: true,
        value: { writeText: async (s) => { window.__copiado.push(String(s)); } } });
    } catch (e) {}
    if (nativo) window.Capacitor = { isNativePlatform: () => false, Plugins: {
      MiCartera: new Proxy({ addListener: async () => ({ remove() {} }) },
        { get: (t, k) => t[k] || (() => Promise.resolve({})) }) } };
    if (ios) Object.defineProperty(navigator, "userAgent", { configurable: true, get: () => ios });
  }, { nativo, ios: ios ? UA_IPHONE : false });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
  await expect(page.locator("button.set-row").first()).toBeVisible({ timeout: 10_000 });
  return page.locator("button.set-row").filter({ has: page.locator(".sr-lb", { hasText: /^Atajo de iPhone$/ }) });
}

test("en la PWA, Ajustes enseña el Atajo de iPhone y copia la URL de ingest", async ({ page }) => {
  const cab = await abrir(page, { nativo: false, filas: [{ token: "tok-e2e-123" }] });
  await expect(cab).toHaveCount(1);
  await cab.click();
  const copiar = page.locator('button.set-row[data-ios="url"]');
  await expect(copiar).toBeVisible();
  await copiar.click();
  await expect.poll(() => page.evaluate(() => window.__copiado.slice())).toHaveLength(1);
  const url = (await page.evaluate(() => window.__copiado[0]));
  expect(url).toMatch(/\/functions\/v1\/ingest\?token=tok-e2e-123$/);
});

test("sin clave en la nube, la crea, la guarda y copia esa misma", async ({ page }) => {
  const cab = await abrir(page, { nativo: false, filas: [] });
  await cab.click();
  await page.locator('button.set-row[data-ios="url"]').click();
  await expect.poll(() => page.evaluate(() => window.__copiado.length)).toBe(1);
  const r = await page.evaluate(() => ({ url: window.__copiado[0], filas: (window.__e2eCloudRows.ingest_tokens || []).map((x) => x.token) }));
  expect(r.filas).toHaveLength(1);
  expect(r.url.endsWith("/functions/v1/ingest?token=" + encodeURIComponent(r.filas[0]))).toBe(true);
});

test("en el Chrome de Android (sin puente y sin iOS) la fila no sale", async ({ page }) => {
  const cab = await abrir(page, { nativo: false, filas: [{ token: "tok-e2e-123" }], ios: false });
  await expect(page.locator("button.set-row").first()).toBeVisible();
  await expect(cab).toHaveCount(0);
});

test("con el puente nativo (Android) la fila no sale", async ({ page }) => {
  const cab = await abrir(page, { nativo: true, filas: [] });
  await expect(cab).toHaveCount(0);
});
