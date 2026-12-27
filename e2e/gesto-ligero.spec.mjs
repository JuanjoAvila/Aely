import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, GASTO_VIEJO } from "./fixtures.mjs";

/* CAMBIAR DE PESTAÑA NO REHACE LO QUE NO SE VE (24/12/2026). Con cada cambio, y con cada barra que se esconde, App volvía a
   pintar Ajustes entero estando cerrado y a sumar el mes para el widget: varios ms por gesto, en su móvil, a 8,3 por
   fotograma. Se cuenta cuántas veces se llama a cada uno, y que Ajustes, al abrirse, sigue enseñando lo último. */
test("cambiar de pestaña no repinta Ajustes cerrado ni vuelve a sumar el mes, y al abrirlo está al día", async ({ page }) => {
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, { __seedOnce: true, expenses: [GASTO_VIEJO] });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible();
  await dismissNews(page);
  // Ajustes se monta solo, en reposo: hasta entonces no hay nada que repintar.
  await page.waitForFunction(() => !document.getElementById("mc-load") && document.querySelector(".aj-cajon").childElementCount > 1, null, { timeout: 20_000 });
  await page.waitForTimeout(3000);
  await page.evaluate(() => {
    const n = window.__veces = { SettingsPanel: 0, monthBudgetStats: 0 };
    Object.keys(n).forEach((k) => { const f = window[k]; window[k] = function () { n[k]++; return f.apply(this, arguments); }; });
  });
  // La cifra del mes se rehace una vez por minuto: se miran tres cambios y vale el que menos.
  const menos = { SettingsPanel: 99, monthBudgetStats: 99 };
  for (const tab of ["cartera", "inicio", "cartera"]) {
    await page.evaluate(() => { for (const k in window.__veces) window.__veces[k] = 0; });
    await page.locator(`.botnav-tab[data-tour="${tab}"]`).click();
    await expect(page.locator(`.botnav-tab.active[data-tour="${tab}"]`)).toBeVisible();
    await page.waitForTimeout(700);
    const v = await page.evaluate(() => window.__veces);
    for (const k in menos) menos[k] = Math.min(menos[k], v[k]);
  }
  expect(menos).toEqual({ SettingsPanel: 0, monthBudgetStats: 0 });
  await page.locator('.botnav-tab[data-tour="inicio"]').click();
  await page.evaluate(() => { window.__veces.SettingsPanel = 0; window.dispatchEvent(new CustomEvent("mc-open-settings")); });
  await expect(page.locator(".settings-push.open")).toBeVisible();
  expect(await page.evaluate(() => window.__veces.SettingsPanel)).toBeGreaterThan(0);
});
