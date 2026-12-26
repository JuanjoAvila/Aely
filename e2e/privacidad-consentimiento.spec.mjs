import fs from "node:fs";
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

/* EL AVISO DE ERRORES, CON EL FICHERO DE VERDAD (24/12/2026). Se recorta a lo que la app usa, y un recorte de más
   no da ningún error: dejarían de llegar los avisos y nadie se enteraría. El DSN de mentira apunta a la propia
   página porque su CSP no deja conectar con otros sitios; el sobre se corta en la ruta y nada sale a la red. */
test("Sentry recortado: pesa poco y sigue mandando los errores, los capturados y los globales", async ({ page }) => {
  const kb = fs.statSync(new URL("../public/vendor/sentry.bundle.min.js", import.meta.url)).size / 1024;
  await arranca(page);
  const sobres = [];
  await page.route("**/api/1/envelope/**", (route) => {
    // Sentry manda además sobres de sesión; aquí solo cuentan los de error.
    const [, tipo, cuerpo] = route.request().postData().split("\n");
    if (JSON.parse(tipo).type === "event") sobres.push(JSON.parse(cuerpo));
    return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  const valores = () => sobres.map((s) => s.exception.values[0].type).sort();

  // El primero espera en la cola y es el que hace bajar el fichero.
  await page.evaluate(() => { CONFIG.SENTRY_DSN = location.origin.replace("://", "://e2e@") + "/1"; mcCaptureError(new TypeError("en cola")); });
  await expect.poll(valores).toEqual(["TypeError"]);
  // Ya cargado: uno a mano, uno suelto y una promesa sin recoger, que Sentry caza por su cuenta.
  await page.evaluate(() => { mcCaptureError(new RangeError("a mano")); });
  await expect.poll(valores).toEqual(["RangeError", "TypeError"]);
  await page.evaluate(() => { setTimeout(() => { throw new ReferenceError("suelto"); }, 0); });
  await expect.poll(valores).toEqual(["RangeError", "ReferenceError", "TypeError"]);
  await page.evaluate(() => { Promise.reject(new SyntaxError("promesa")); });
  await expect.poll(valores).toEqual(["RangeError", "ReferenceError", "SyntaxError", "TypeError"]);
  for (const s of sobres) expect(s.release).toMatch(/^mi-cartera@/);

  // Con el interruptor apagado, tampoco los que caza Sentry sin pasar por la app.
  await page.evaluate(() => { localStorage.setItem("aely_telemetria_off", "1"); setTimeout(() => { throw new EvalError("apagado"); }, 0); });
  await page.waitForTimeout(1500);
  expect(sobres).toHaveLength(4);

  // Entero eran 343 KB en cada actualización; lo que se usa ronda los 70.
  expect(kb).toBeLessThan(100);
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
