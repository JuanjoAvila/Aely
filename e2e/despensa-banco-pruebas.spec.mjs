import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, installFixtureClock, dismissNews } from "./fixtures.mjs";

/* La despensa solo sale con el límite agotado. Para poder enseñarla cualquier día, en el banco de pruebas basta con bajar el límite:
   aquí se comprueba el camino entero y que la cartera real no cambia (22/12/2026). Cifras inventadas. */
test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 800 }, timezoneId: "Europe/Madrid" });
const mov = (n, dia, amount, extra) => ({ id: `550e8400-e29b-41d4-a716-4466554499${n}`, date: `2026-11-${dia}T10:00:00.000Z`, amount, ent: "sabadell", source: "manual", merchant: "Comercio inventado", ...extra });

test("En el banco de pruebas, bajar el límite enseña la despensa y la cartera real no cambia", async ({ page }) => {
  await installFixtureClock(page, Date.parse("2026-11-21T11:00:00Z"));
  await seedLoggedInDashboard(page, { __seedOnce: true, __cloudRows: { profiles: [{ is_admin: true }] }, budget: 900,
    accounts: [{ id: "c1", ent: "sabadell", name: "Cuenta sintética", role: "diario", spendFrom: true, value: 2380 }],
    expenses: [mov(11, "03", -930, { category: "ingreso", merchant: "Nómina Empresa SL" }), mov(12, "05", 500, { category: "super" })],
    settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["sabadell"] } });
  await page.addInitScript(() => localStorage.setItem("_mcAdminProfile", JSON.stringify({ uid: "e2e-user", isAdmin: true })));
  const lista = async () => {
    await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
    await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
    await dismissNews(page);
  };
  const real = () => page.evaluate(() => { const s = mcLoadRaw("micartera_v3"); return { limite: s.budget, gastos: s.expenses.length, asientos: (s.reservaLog || []).length }; });
  await page.goto("/"); await lista();
  const antes = await real();
  const franja = page.locator(".page-live").getByTestId("despensa-franja");
  await expect(franja).toHaveCount(0);

  await page.locator(".v4-avatar").click();
  await page.getByRole("button", { name: "Ir a Ajustes", exact: true }).click();
  await page.getByRole("button", { name: /Banco de pruebas/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Entrar a probar", exact: true }).click();
  await page.waitForFunction(() => typeof mcSandbox === "function" && mcSandbox(), null, { timeout: 30_000 });
  await lista();

  await page.locator(".page-live .v4-card.desp:not([data-despensa])").click();
  const hoja = page.locator(".v4-budget-sheet");
  for (let i = 0; i < 8; i++) await hoja.getByRole("button", { name: "−", exact: true }).click();
  await hoja.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(franja.locator(".desp-t")).toHaveText(/^Te he guardado 430\s€$/, { timeout: 15_000 });
  await franja.locator(".btn").tap();
  await expect(page.getByTestId("despensa-deshacer")).toContainText(/^430\s€ más para gastar/, { timeout: 8000 });
  const tarjeta = page.locator(".page-live .v4-card.desp:not([data-despensa])");
  await expect(tarjeta.locator(".serif")).toHaveText(/^430\s€$/);
  await expect(tarjeta.getByTestId("inicio-despensa")).toHaveText("Con lo de la despensa");
  expect(await page.evaluate(() => mcStateKey())).toBe("micartera_sandbox");
  expect(await real()).toEqual(antes);
});
