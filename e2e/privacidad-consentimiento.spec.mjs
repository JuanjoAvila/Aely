import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* LO QUE LA POLÍTICA DE PRIVACIDAD PROMETE, COMPROBADO EN LA APP (#826 filas 15 y 19).
   1. Telemetría: «puedes oponerte apagando "Enviar diagnóstico y uso" en Ajustes». Si el
      interruptor no corta los envíos a app_events ni a Sentry, la página miente.
   2. OpenAI: el nombre del comercio solo viaja a la Edge `categorize` con consentimiento expreso,
      y hoy la app no la usa. Si alguien vuelve a enchufarla sin pedir permiso, esto se pone rojo. */

const tx = (page, key) => page.evaluate((k) => t(k), key);
const exacto = (s) => new RegExp("^\\s*" + s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*$");
const filaDe = (page, label) => page.locator("button.set-row").filter({ has: page.locator(".sr-lb", { hasText: exacto(label) }) }).first();

async function arranca(page) {
  await seedLoggedInDashboard(page);
  // app_events simulada: cada insert se apunta en window.__telRows (mismo enganche que logs-privacidad).
  await page.addInitScript(() => {
    window.__telRows = [];
    const original = Object.getOwnPropertyDescriptor(window, "supabase");
    Object.defineProperty(window, "supabase", { configurable: true, get: original.get, set(lib) {
      original.set(lib); const sb = original.get(); if (!sb) return;
      const create = sb.createClient; sb.createClient = function () {
        const db = create(); const from = db.from;
        db.from = function (table) { const chain = from(table); if (table === "app_events") {
          chain.insert = async (rows) => { (Array.isArray(rows) ? rows : [rows]).forEach((r) => window.__telRows.push(r)); return { error: null }; };
        } return chain; };
        return db;
      };
    } });
  });
  await page.route("https://**", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}

async function filaTelemetria(page) {
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
  await expect(page.locator(".set-card").first()).toBeVisible({ timeout: 10_000 });
  const f = filaDe(page, await tx(page, "st_telemetry"));
  const aMano = () => f.evaluate((el) => !el.closest(".collapsible:not(.open)")).catch(() => false);
  if (!(await f.count() && await aMano())) {
    await filaDe(page, await tx(page, "st_account")).click();
    await expect.poll(aMano).toBe(true);
  }
  return f;
}

test("apagar «Enviar diagnóstico y uso» corta app_events, también tras recargar", async ({ page }) => {
  await arranca(page);
  const fila = await filaTelemetria(page);
  await fila.click();
  expect(await page.evaluate(() => localStorage.getItem("aely_telemetria_off"))).toBe("1");

  await page.evaluate(async () => {
    window.__telRows.length = 0;
    await cloud.logEvent("error", "prueba telemetria apagada");
    await cloud.logUso(USO_OK[0]);
    window.__sesionOk = await cloud.logSesion("tr_keepalive", [{ t: Date.now(), ev: "tick" }]);
  });
  expect(await page.evaluate(() => window.__telRows.length)).toBe(0);
  // Apagada cuenta como enviada: la cola del keepalive no se queda reintentando para siempre.
  expect(await page.evaluate(() => window.__sesionOk)).toBe(true);

  // Es un ajuste del dispositivo: sobrevive a cerrar y abrir la app.
  await page.reload();
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.evaluate(async () => { window.__telRows.length = 0; await cloud.logEvent("error", "prueba tras recargar"); });
  expect(await page.evaluate(() => window.__telRows.length)).toBe(0);

  // Encenderla de nuevo vuelve a enviar.
  await dismissNews(page);
  const otra = await filaTelemetria(page);
  await otra.click();
  expect(await page.evaluate(() => localStorage.getItem("aely_telemetria_off"))).toBeNull();
  await page.evaluate(async () => { window.__telRows.length = 0; await cloud.logEvent("error", "prueba telemetria encendida"); });
  expect(await page.evaluate(() => window.__telRows.length)).toBe(1);
});

test("con «Enviar diagnóstico y uso» apagado, un error no despierta Sentry", async ({ page }) => {
  await arranca(page);
  // El DSN lo inyecta CI; aquí se simula para que el único freno sea el interruptor.
  await page.route("**/vendor/sentry.bundle.min.js", (route) => route.abort());
  await page.evaluate(() => { CONFIG.SENTRY_DSN = "https://e2e@o0.ingest.invalid/1"; _mcSentryQueue.length = 0; });
  const fila = await filaTelemetria(page);
  await fila.click();
  expect(await page.evaluate(() => localStorage.getItem("aely_telemetria_off"))).toBe("1");
  await page.evaluate(() => mcCaptureError(new Error("prueba sentry apagada")));
  expect(await page.evaluate(() => _mcSentryQueue.length)).toBe(0);
  expect(await page.evaluate(() => !!document.querySelector("script[data-mc-sentry]"))).toBe(false);

  await fila.click();
  await page.evaluate(() => mcCaptureError(new Error("prueba sentry encendida")));
  expect(await page.evaluate(() => _mcSentryQueue.length)).toBe(1);
  expect(await page.evaluate(() => !!document.querySelector("script[data-mc-sentry]"))).toBe(true);
});

test("apuntar un comercio desconocido no manda nada a categorize (OpenAI) sin consentimiento", async ({ page }) => {
  const red = [];
  page.on("request", (r) => { if (/\/functions\/v1\/categorize/.test(r.url())) red.push(r.url()); });
  await arranca(page);
  await page.locator(".botnav-fab").click();
  const sheet = page.locator(".v4-exp-sheet");
  await sheet.locator(".v4-exp-name").fill("Tienda Zqxwv Desconocida");
  await sheet.locator(".v4-exp-name").press("Enter");
  await page.waitForTimeout(1500);
  const invocadas = await page.evaluate(() => (window.__e2eInvokes || []).map((i) => i.name));
  expect(invocadas).not.toContain("categorize");
  expect(red).toEqual([]);
});
