import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* «Tu presupuesto del mes»: al REABRIR la hoja, el bloque Ahorro nacía con lo de la vez anterior (desplegado, importes
   escritos) y un efecto lo plegaba ya pintado: parpadeo. Debe nacer ya en su estado final y no cambiar de golpe. */
test.use({ viewport: { width: 375, height: 760 } });
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const estado = { __seedOnce: true, bankTx: [], flows: [], oneoffs: [], settings, budget: 1200, fixed: [], debts: [], goals: [], reservaLog: [],
  accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 2380, role: "diario", spendFrom: true }],
  expenses: [{ id: "n1", date: "2026-09-03T10:00:00.000Z", amount: -3000, category: "ingreso", merchant: "Nómina Empresa SL", ent: "sabadell", source: "manual" }],
  aportaciones: [{ id: "a1", name: "Fondo indexado", amount: 200, ent: "myinvestor" }] };

test("reabrir la hoja del presupuesto: el Ahorro se pinta una sola vez, ya plegado y sin lo de antes", async ({ page }) => {
  await installFixtureClock(page);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, estado);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator(".v4-budget").first().click();
  const bs = page.locator(".v4-budget-sheet");
  await bs.getByTestId("budget-ahorro-toggle").click();
  await bs.getByRole("textbox", { name: "Otros" }).fill("150");
  await page.mouse.click(187, 12);
  await expect(bs).toHaveCount(0);
  // Todo lo que se ve del bloque Ahorro desde que nace: cada cambio de aria-expanded, de clase del pliegue o de cifra.
  await page.evaluate(() => {
    window.__ahorro = [];
    const lee = () => { const t = document.querySelector('[data-testid="budget-ahorro-toggle"]'); return t ? t.getAttribute("aria-expanded") + "|" + document.querySelector('[data-testid="budget-ahorro-val"]').textContent : null; };
    new MutationObserver((recs) => {
      for (const r of recs) {
        if (r.type === "attributes" && r.attributeName === "aria-expanded" && r.target.matches('[data-testid="budget-ahorro-toggle"]')) window.__ahorro.push("old:" + r.oldValue);
        if (r.type === "characterData" || r.type === "childList") { const v = lee(); if (v) window.__ahorro.push("now:" + v); }
      }
      const v = lee(); if (v) window.__ahorro.push("end:" + v);
    }).observe(document.body, { subtree: true, attributes: true, attributeOldValue: true, characterData: true, childList: true, attributeFilter: ["aria-expanded"] });
  });
  await page.locator(".v4-budget").first().click();
  await expect(bs.getByTestId("budget-ahorro-val")).toBeVisible();
  await page.waitForTimeout(800);
  const log = await page.evaluate(() => window.__ahorro);
  // Ni una sola vez desplegado, ni con la cifra de la vez anterior (150): nace plegado y con 200.
  expect(log.filter((x) => /true|150/.test(x))).toEqual([]);
  await expect(bs.getByTestId("budget-ahorro-val")).toContainText("200");
  await expect(bs.getByTestId("budget-ahorro-toggle")).toHaveAttribute("aria-expanded", "false");
});
