import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosAbreGasto } from "./fixtures.mjs";

/* EL REDONDEO DEL BANCO, EN RECIBOS (feedback 1/12/2026). Hipoteca de 660,85 el día 1 cobrada en dos
   trozos: 195,00 el 30/11 y 465,90 el 1/12, cinco céntimos más de lo que faltaba. Antes el segundo
   trozo no se ataba, Recibos seguía «faltan 465,85» y en la ficha del cargo la hipoteca no salía en
   «Recibo». Los cargos se siembran SIN enlazar: los ata el motor de la app o él desde la ficha. */
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const accounts = [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 3000, role: "fijos" }];
const NOV = 2026 * 12 + 10;
const hipoteca = { id: "hp", name: "Hipoteca", value: 120000, monthly: 660.85, months: 300, day: 1, account: "sabadell", asOf: NOV - 6 };
const cargo = (id, date, amount, extra) => Object.assign({ id, date, amount, ent: "sabadell", source: "ob", status: "BOOK",
  merchant: "PRESTAMOS ADEUDO CUOTA N.807756", obName: "PRESTAMOS ADEUDO CUOTA N.807756", category: "otros" }, extra || {});
const novEntera = cargo("c-nov", "2026-11-01T10:00:00.000Z", 660.85, { category: "deudas", debtId: "hp" });
const trozo1 = cargo("t1", "2026-11-30T10:00:00.000Z", 195);

async function abre(page, expenses) {
  test.info().annotations.push({ type: "own-clock" });
  await page.clock.install({ time: new Date("2026-12-01T12:00:00+01:00") });
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, { __seedOnce: true, lastBackup: "2026-12-01", bankTx: [], debts: [hipoteca], flows: [], oneoffs: [], expenses, fixed: [], settings, accounts });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}
const recibos = (page) => page.locator('.page-live .v4-screen > [data-seg="recibos"]');

test("195 + 465,90 de 660,85: el motor ata el segundo trozo y la hipoteca queda pagada", async ({ page }) => {
  await abre(page, [novEntera, trozo1, cargo("t2", "2026-12-01T10:00:00.000Z", 465.90)]);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await expect(recibos(page).getByTestId("plan-paid").locator('[data-recibo="debt_hp"]')).toHaveCount(1);
  await expect(recibos(page).getByTestId("plan-due").locator('[data-recibo="debt_hp"]')).toHaveCount(0);
});

test("ficha del cargo de 465,90 → «Recibo» ofrece la hipoteca a medias → enlazada, Recibos la da por pagada", async ({ page }) => {
  // Sin número de préstamo ni alias el motor no lo ata: el camino es la ficha.
  const suelto = cargo("t2", "2026-12-01T10:00:00.000Z", 465.90, { merchant: "CARGO SINTETICO", obName: "CARGO SINTETICO" });
  await abre(page, [novEntera, trozo1, suelto]);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosAbreGasto(page, "CARGO SINTETICO");
  await page.getByTestId("exp-receipt").click();
  const chip = page.getByTestId("exp-receipt-debt-hp");
  await expect(chip).toContainText("Hipoteca");
  await expect(chip).toContainText("faltan 465,85 €");
  await chip.click();
  await page.locator(".v4-exp-sheet .v4-ficha-done").click();
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await expect(recibos(page).getByTestId("plan-paid").locator('[data-recibo="debt_hp"]')).toHaveCount(1);
  await expect(recibos(page).getByTestId("plan-due").locator('[data-recibo="debt_hp"]')).toHaveCount(0);
});

/* DEUDAS CUENTA LO COBRADO, COMO RECIBOS (cuadre de la 4.26.273). Con 195 de 660,85 cobrados, Deudas decía
   «0,00 pagados · faltan 660,85» y la fila pedía la cuota entera: leía solo «pagada sí/no». */
test("Deudas con 195 de 660,85: «195,00 pagados · faltan 465,85» y la fila dice lo que falta", async ({ page }) => {
  await abre(page, [novEntera, trozo1]);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator('.v4-seg-btn[data-seg="deudas"]').click();
  await expect(page.getByTestId("debts-pagados")).toHaveText(/195,00.*pagados · faltan 465,85/);
  await expect(page.getByTestId("debts-suma-pend")).toContainText("465,85");
  const fila = page.locator('[data-sec="pend"] [data-debt-id="hp"]');
  await expect(fila).toContainText("Pagado 195,00 € de 660,85 €");
  await expect(fila).toContainText("465,85");
});
