import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* EL COBRO DE LA NOCHE DEL DÍA 1 (24/12/2026). Baja de la nube con su hora en UTC: el del 1/10 a las 00:15 en España llega
   como «2026-09-30T22:15Z», y Plan › Recibos lo ponía en septiembre, con octubre otra vez por pagar.
   Aquí la fila entra por la bajada de verdad (`expenseFromRow`), con el móvil en Madrid y en Canarias. Datos inventados. */
const FILAS = ["2026-07-01T10:00:00Z", "2026-08-01T10:00:00Z", "2026-09-01T10:00:00Z", "2026-10-01T00:15:00+02:00"].map((fecha, i) => ({
  id: "00000000-0000-4000-8000-00000000000" + (i + 1), fecha, importe: 10, comercio: "Música Ejemplo", cat: "suscripciones", source: "ob:trade_republic",
}));
const RECIBO = { id: "mus", name: "Música Ejemplo", amount: 10, freq: "mes", day: 1, account: "trade_republic", category: "suscripciones" };

async function abre(page, fixed) {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await installFixtureClock(page, Date.parse("2026-10-02T10:00:00Z"));
  await seedLoggedInDashboard(page, {
    budget: 1000, fixed, expenses: [], __cloudRows: { expenses: FILAS },
    settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["trade_republic"] },
    accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "ambos", spendFrom: true }],
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await expect.poll(() => page.evaluate(() => (loadState().expenses || []).length)).toBe(FILAS.length);
  return errores;
}

for (const timezoneId of ["Europe/Madrid", "Atlantic/Canary"]) test.describe(timezoneId, () => {
  test.use({ timezoneId });

  test("Plan: el recibo del día 1 sale en Ya pagados y no se vuelve a pedir", async ({ page }) => {
    const errores = await abre(page, [RECIBO]);
    await page.locator('.botnav-tab[data-tour="plan"]').click();
    const enPlan = (secc) => page.locator('.page-live [data-testid="' + secc + '"] [data-recibo="fixed_mus"]');
    await expect(enPlan("plan-paid")).toHaveCount(1);
    await expect(enPlan("plan-due")).toHaveCount(0);
    expect(await page.evaluate(() => planChargesMonth(loadState(), 10, 2026, 2).pendingBills.length)).toBe(0);
    expect(errores).toEqual([]);
  });
});
