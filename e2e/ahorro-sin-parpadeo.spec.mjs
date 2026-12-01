import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* «Tu presupuesto del mes»: la hoja no se desmonta al cerrarse, y al REABRIRLA la cifra nacía con lo tocado la vez
   anterior sin guardar y un efecto la devolvía a la guardada ya pintada: parpadeo. Debe nacer ya con la guardada. Lo
   vigilaba el campo «Ahorro al mes» (4.26.266); quitado el campo (30/11/2026), el mismo reinicio protege la cifra del
   presupuesto, que se lee en cada frame. */
test.use({ viewport: { width: 375, height: 760 } });
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const estado = { __seedOnce: true, bankTx: [], flows: [], oneoffs: [], settings, budget: 1200, fixed: [], debts: [], goals: [], reservaLog: [],
  accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 2380, role: "diario", spendFrom: true }],
  expenses: [{ id: "n1", date: "2026-09-03T10:00:00.000Z", amount: -3000, category: "ingreso", merchant: "Nómina Empresa SL", ent: "sabadell", source: "manual" }],
  aportaciones: [{ id: "a1", name: "Fondo indexado", amount: 200, ent: "myinvestor" }] };

test("reabrir la hoja del presupuesto: la cifra se pinta una sola vez y sin lo de antes", async ({ page }) => {
  await installFixtureClock(page);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, estado);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator(".v4-budget").first().click();
  const bs = page.locator(".v4-budget-sheet");
  const cifra = bs.locator(".v4-ob-stepper .num");
  // Tres «+» sin guardar: 1.350 €, y se cierra tocando fuera.
  for (let i = 0; i < 3; i++) await bs.getByRole("button", { name: "+", exact: true }).click();
  await expect(cifra).toHaveText("1.350 €");
  await page.mouse.click(187, 12);
  await expect(bs).toHaveCount(0);
  // Cada valor que tiene la cifra desde que nace, frame a frame.
  await page.evaluate(() => {
    window.__cifra = [];
    const mira = () => {
      const c = document.querySelector(".v4-budget-sheet .v4-ob-stepper .num");
      if (c) window.__cifra.push(c.textContent);
      if (window.__cifra.length < 120) requestAnimationFrame(mira);
    };
    requestAnimationFrame(mira);
  });
  await page.locator(".v4-budget").first().click();
  await expect(cifra).toBeVisible();
  await page.waitForTimeout(800);
  const log = await page.evaluate(() => window.__cifra);
  expect(log.length).toBeGreaterThan(0);
  // Ni un frame con la cifra de la vez anterior (1.350): nace con la guardada.
  expect(log.filter((x) => /1\.350/.test(x))).toEqual([]);
  await expect(cifra).toHaveText("1.200 €");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3") || "{}").budget)).toBe(1200);
});
