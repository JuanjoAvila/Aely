import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* «Tu presupuesto del mes»: al REABRIR la hoja, el campo «Ahorro al mes» nacía con lo escrito la vez anterior y un
   efecto lo devolvía a lo suyo ya pintado: parpadeo. Debe nacer ya con su valor y no cambiar de golpe. Desde Metas
   (4.26.266) el ahorro es un solo campo: el `value` de un input no es atributo, así que se lee en cada frame. */
test.use({ viewport: { width: 375, height: 760 } });
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const estado = { __seedOnce: true, bankTx: [], flows: [], oneoffs: [], settings, budget: 1200, fixed: [], debts: [], goals: [], reservaLog: [],
  accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 2380, role: "diario", spendFrom: true }],
  expenses: [{ id: "n1", date: "2026-09-03T10:00:00.000Z", amount: -3000, category: "ingreso", merchant: "Nómina Empresa SL", ent: "sabadell", source: "manual" }],
  aportaciones: [{ id: "a1", name: "Fondo indexado", amount: 200, ent: "myinvestor" }] };

test("reabrir la hoja del presupuesto: el ahorro se pinta una sola vez y sin lo de antes", async ({ page }) => {
  await installFixtureClock(page);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, estado);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator(".v4-budget").first().click();
  const bs = page.locator(".v4-budget-sheet");
  await bs.getByTestId("budget-ahorro-campo").fill("150");
  await page.mouse.click(187, 12);
  await expect(bs).toHaveCount(0);
  // Cada valor que tiene el campo desde que nace, frame a frame.
  await page.evaluate(() => {
    window.__ahorro = [];
    const mira = () => {
      const c = document.querySelector('[data-testid="budget-ahorro-campo"]');
      if (c) window.__ahorro.push(c.value);
      if (window.__ahorro.length < 120) requestAnimationFrame(mira);
    };
    requestAnimationFrame(mira);
  });
  await page.locator(".v4-budget").first().click();
  await expect(bs.getByTestId("budget-ahorro-campo")).toBeVisible();
  await page.waitForTimeout(800);
  const log = await page.evaluate(() => window.__ahorro);
  expect(log.length).toBeGreaterThan(0);
  // Ni un frame con la cifra de la vez anterior (150): nace con 200.
  expect(log.filter((x) => /150/.test(x))).toEqual([]);
  await expect(bs.getByTestId("budget-ahorro-campo")).toHaveValue(/200/);
});
