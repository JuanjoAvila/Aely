import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, installFixtureClock, dismissNews } from "./fixtures.mjs";
test.use({ hasTouch: true, isMobile: true, deviceScaleFactor: 2, viewport: { width: 360, height: 800 }, timezoneId: "Europe/Madrid" });
const m = (n, d, a, x) => ({ id: `550e8400-e29b-41d4-a716-44664544990${n}`, date: `2026-11-${d}T10:00:00.000Z`, amount: a, ent: "sabadell", source: "manual", merchant: "Comercio inventado", ...x });
for (const [tam, w, h] of [["movil", 360, 800], ["ipadv", 834, 1194], ["ipadh", 1194, 834]]) for (const theme of tam === "movil" ? ["green", "light"] : ["light"]) for (const [caso, g] of [["llega", 910], ["nollega", 950]]) test(tam + theme + caso, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await installFixtureClock(page, Date.parse("2026-11-21T11:00:00Z"));
  await seedLoggedInDashboard(page, { budget: 900, accounts: [{ id: "c1", ent: "sabadell", name: "Cuenta sintética", role: "diario", spendFrom: true, value: 2380 }],
    expenses: [m(1, "03", -930, { category: "ingreso", merchant: "Nómina Empresa SL" }), m(2, "05", g, { category: "super" })], settings: { autoPrices: false, theme, lang: "es", expenseBanks: ["sabadell"] } });
  await page.goto("/"); await expect(page.locator(".botnav")).toBeVisible({ timeout: 30000 });
  await page.waitForFunction(() => !document.getElementById("mc-load")); await dismissNews(page);
  await page.waitForTimeout(2500);
  const s = page.locator(".page-live .v42-cycle-section"); await s.scrollIntoViewIfNeeded();
  const foto = (n) => page.screenshot({ path: `${process.env.SALIDA}/${tam}-${theme}-${caso}-${n}.png` });
  console.log(theme, await page.evaluate(() => document.documentElement.getAttribute("data-theme")));
  await foto("0-antes");
  await page.evaluate(() => { const o = Element.prototype.animate; window.__a = []; Element.prototype.animate = function (...x) { const a = o.apply(this, x); window.__a.push(a); return a; }; });
  await page.locator(".page-live .desp-franja .btn").tap();
  for (const t of [450, 800, 1100, 1500, 1900, 2200]) { await page.waitForFunction((t) => window.__a[0] && window.__a[0].currentTime >= t, t); await foto("t" + t); }
  await page.waitForTimeout(1500); await foto("9-despues");
});
