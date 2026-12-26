import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* EL RECIBO DEL DÍA 1 CON EL MÓVIL FUERA DE MADRID (24/12/2026). El banco cobra a las 00:15 de Madrid del 1/10; en Canarias y en
   Nueva York el móvil sigue en septiembre. Ya estaba atado a su recibo y aun así la fila no ganaba su marca, y la ardilla lo daba
   por atrasado. Aquí se abre la app de verdad a las 00:30 de Madrid, con cada reloj. Datos inventados. */
const ID = "00000000-0000-4000-8000-000000000001", CLAVE = "2026-09-30|650|OTRO COMERCIO", OCTUBRE = 2026 * 12 + 10;
const FILA = { id: ID, user_id: "e2e-user", fecha: "2026-10-01T00:15:00+02:00", comercio: "OTRO COMERCIO", importe: 650, cat: "vivienda", source: "ob:revolut", _e2ePullVisible: true };
const PRUEBA = { kind: "expense", key: "revolut|" + CLAVE, identity: '["revolut","2026-09-30",650,"OTRO COMERCIO"]', expenseId: ID, expenseKey: CLAVE, expenseLegacyKey: CLAVE,
  date: "2026-10-01", bank: "revolut", amount: 650, model: '["r","revolut",650,650]', modelVersion: 2, receiptId: "r", receiptName: "RECIBO EJEMPLO" };
const RECIBO = { id: "r", name: "RECIBO EJEMPLO", amount: 650, bankAmount: 650, freq: "mes", day: 1, account: "revolut", category: "vivienda", paymentProofs: { [OCTUBRE]: PRUEBA } };

test.use({ hasTouch: true, isMobile: true, viewport: { width: 412, height: 755 } });

for (const timezoneId of ["Europe/Madrid", "Atlantic/Canary", "America/New_York", "Asia/Tokyo"]) test.describe(timezoneId, () => {
  test.use({ timezoneId });

  test("la fila gana la marca de su recibo, la prueba no se toca y la ardilla no lo da por atrasado", async ({ page }) => {
    const errores = [];
    page.on("pageerror", (e) => errores.push(e.message));
    await installFixtureClock(page, Date.parse("2026-10-01T00:30:00+02:00"));
    await seedLoggedInDashboard(page, {
      budget: 1000, fixed: [RECIBO], expenses: [], __cloudRows: { expenses: [FILA] },
      settings: { autoPrices: false, theme: "green", lang: "es", globito: true, expenseBanks: ["revolut"] },
      accounts: [{ id: "rev", ent: "revolut", name: "Cuenta inventada", value: 5000, role: "ambos", spendFrom: true }],
    });
    await page.goto("/");
    await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
    await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
    await dismissNews(page);

    await expect.poll(() => page.evaluate((id) => (loadState().expenses.find((x) => x.id === id) || {}).reciboId, ID)).toBe("r");
    const queda = await page.evaluate(() => { const s = loadState(), f = planSyncDerived(s, { ...s, fixed: [] }).fixed[0]; return [f.paidYm, f.paidDay, f.paymentProofs]; });
    expect(queda.slice(0, 2), "la marca derivada, en el día 1 de octubre").toEqual([OCTUBRE, 1]);
    expect(queda[2], "la prueba de pago, intacta").toEqual({ [OCTUBRE]: PRUEBA });

    await page.locator(".page-live .ardilla").tap();
    const hoja = page.locator(".ch-hoja");
    await hoja.locator('[data-pregunta="semana"]').tap();
    await expect(hoja.locator(".ch-resp")).toHaveCount(1);
    await expect(hoja.locator(".ch-resp"), "la semana, desde el 1 de octubre").toContainText(await page.evaluate(() => tf("ch_s_lado", { a: 1, b: 7 })));
    await expect(hoja.locator(".ch-resp")).not.toContainText("ya debería haberse cobrado");
    expect(errores).toEqual([]);
  });
});
