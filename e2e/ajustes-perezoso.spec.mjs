import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* EL CAJÓN DE AJUSTES VA APARTE DEL INDEX (26/12/2026): src/lazy/ajustes.js → public/ajustes.js. Lo que hace cada fila ya lo
   cubren los specs de Ajustes. Aquí, lo que podía romper sacarlo: que abra con red y sin red tras la primera visita, que lo
   que se le pide por evento antes de llegar no se pierda, y que, si la pieza no está, lo diga, deje reintentar y no escriba nada. */
const cajon = (page) => page.locator(".settings-push.open");
const falta = (page) => page.getByTestId("ajustes-falta");
const enCache = (page) => page.evaluate(async () => {
  let n = 0;
  for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) if (r.url.endsWith("/ajustes.js")) n++;
  return n;
});
async function entra(page) {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await seedLoggedInDashboard(page, { __seedOnce: true });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await page.waitForFunction(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller), null, { timeout: 30_000 });
  await expect.poll(() => enCache(page), { timeout: 30_000 }).toBeGreaterThan(0);
  return errores;
}
async function vuelve(page) {
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}
const abre = (page) => page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
const estado = (page) => page.evaluate(() => localStorage.getItem("micartera_v3"));

test("con red: Ajustes abre, y su panel no va en el index", async ({ page }) => {
  const errores = await entra(page);
  const html = await page.evaluate(async () => (await fetch("./index.html")).text());
  expect(html.includes("function SettingsHoja(")).toBe(false);
  await abre(page);
  await expect(cajon(page).locator(".set-card").first()).toBeVisible({ timeout: 10_000 });
  await expect(falta(page)).toHaveCount(0);
  expect(await page.evaluate(() => typeof window.SettingsHoja)).toBe("function");
  expect(errores).toEqual([]);
});

test("sin red tras la primera visita: Ajustes abre igual", async ({ page, context }) => {
  const errores = await entra(page);
  await context.setOffline(true);
  await page.reload();
  await vuelve(page);
  await abre(page);
  await expect(cajon(page).locator(".set-card").first()).toBeVisible({ timeout: 10_000 });
  expect(errores).toEqual([]);
});

async function retiene(page) {
  await page.addInitScript(() => {
    const pon = Node.prototype.appendChild; let retenida = null;
    Node.prototype.appendChild = function (n) {
      if (n && n.tagName === "SCRIPT" && /ajustes\.js/.test(n.src) && !window.__suelto) { retenida = [this, n]; return n; }
      return pon.call(this, n);
    };
    window.__retenida = () => !!retenida;
    window.__suelta = () => { window.__suelto = true; pon.call(retenida[0], retenida[1]); };
  });
}

test("lo que se le pide antes de que llegue el trozo no se pierde", async ({ page }) => {
  // La etiqueta del trozo se retiene en la mano: así el aviso llega seguro antes que él, sin depender de la velocidad.
  await retiene(page);
  const errores = await entra(page);
  await abre(page);
  await page.waitForFunction(() => window.__retenida());
  expect(await page.evaluate(() => typeof window.SettingsHoja)).toBe("undefined");
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-history")));
  await page.evaluate(() => window.__suelta());
  await expect(cajon(page).locator(".set-card").first()).toBeVisible({ timeout: 10_000 });
  await expect(page.locator(".hist-import")).toBeVisible({ timeout: 10_000 });
  expect(errores).toEqual([]);
});

test("lo que se le pidió caduca si se cierra Ajustes antes de que llegue el trozo", async ({ page }) => {
  await retiene(page);
  const errores = await entra(page);
  await abre(page);
  await page.waitForFunction(() => window.__retenida());
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-history")));
  await page.locator(".settings-push .back").first().click();
  await expect(cajon(page)).toHaveCount(0);
  await page.evaluate(() => window.__suelta());
  await page.waitForFunction(() => typeof window.SettingsHoja === "function");
  await abre(page);
  await expect(cajon(page).locator(".set-card").first()).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(1000);
  await expect(page.locator(".hist-import")).toHaveCount(0);
  expect(errores).toEqual([]);
});

test("con el trozo cortado: Ajustes lo dice, deja reintentar, no escribe nada y abre al volver la red", async ({ page, context }) => {
  await page.addInitScript(() => window.addEventListener("online", (e) => e.stopImmediatePropagation(), true));
  const errores = await entra(page);
  await page.evaluate(async () => { for (const k of await caches.keys()) await (await caches.open(k)).delete("./ajustes.js"); });
  expect(await enCache(page)).toBe(0);
  await context.setOffline(true);
  await page.reload();
  await vuelve(page);
  const antes = await estado(page);
  await abre(page);
  await expect(cajon(page)).toBeVisible({ timeout: 10_000 });
  const f = falta(page);
  await expect(f).toBeVisible({ timeout: 15_000 });
  await expect(f).toContainText("Tus datos siguen guardados");
  const boton = f.getByRole("button", { name: "Reintentar" });
  await expect(boton).toBeVisible();
  await expect(cajon(page).locator(".set-card")).toHaveCount(0);
  await boton.click();
  await expect(boton).toBeEnabled({ timeout: 15_000 });
  await expect(f).toBeVisible();
  expect(await estado(page), "nada escrito").toBe(antes);
  await context.setOffline(false);
  await boton.click();
  await expect(cajon(page).locator(".set-card").first()).toBeVisible({ timeout: 15_000 });
  await expect(falta(page)).toHaveCount(0);
  expect(errores.filter((m) => !/Unexpected token/.test(m))).toEqual([]);
});
