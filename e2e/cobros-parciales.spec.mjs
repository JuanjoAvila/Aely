import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* LA CUOTA COBRADA A TROZOS, EN RECIBOS (relevo de cobros parciales, 30/11/2026). Préstamo de 660 € el
   día 1; el banco cobra 195 € el 30/11 con el número de préstamo en el concepto. El 3/12 Recibos tiene
   que decir «Pagado 195 de 660 · faltan 465» con la cuota pendiente por 465 (antes el trozo quedaba en
   «Otros» y la cuota salía pagada por la fecha). Llegan los 465 → la cuota pasa a «Ya pagados». El trozo
   se siembra SIN enlazar: lo ata el motor de la app, como con un cargo real. Datos inventados. */
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const accounts = [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 3000, role: "fijos" }];
const NOV = 2026 * 12 + 10;
const prestamo = { id: "pc", name: "Préstamo coche", value: 20000, monthly: 660, months: 36, day: 1, account: "sabadell", asOf: NOV - 6 };
const cargo = (id, date, amount, extra) => Object.assign({ id, date, amount, ent: "sabadell", source: "ob", status: "BOOK",
  merchant: "PRESTAMOS ADEUDO CUOTA N.807756", obName: "PRESTAMOS ADEUDO CUOTA N.807756", category: "otros" }, extra || {});
const novEntera = cargo("c-nov", "2026-11-01T10:00:00.000Z", 660, { category: "deudas", debtId: "pc" });
const trozo1 = cargo("t1", "2026-11-30T10:00:00.000Z", 195);
const trozo2 = cargo("t2", "2026-12-02T10:00:00.000Z", 465);

async function abreRecibos(page, expenses) {
  test.info().annotations.push({ type: "own-clock" });
  await page.clock.install({ time: new Date("2026-12-03T12:00:00+01:00") });
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, { __seedOnce: true, lastBackup: "2026-12-03", bankTx: [], debts: [prestamo], flows: [], oneoffs: [], expenses, fixed: [], settings, accounts });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  return page.locator('.page-live .v4-screen > [data-seg="recibos"]');
}

test("195 de 660: la cuota sigue pendiente por 465 y dice cuánto falta", async ({ page }) => {
  const recibos = await abreRecibos(page, [novEntera, trozo1]);
  const fila = recibos.getByTestId("plan-due").locator('[data-recibo="debt_pc"]');
  await expect(fila).toHaveCount(1);
  await expect(fila).toContainText("Pagado 195,00 € de 660,00 €");
  await expect(fila).toContainText("faltan 465,00 €");
  await expect(fila.locator(".am")).toHaveText("465,00 €");
  // Sin trozo atado no habría «Pagado 195»: el texto ya prueba que el motor de la app lo enlazó.
  await expect(recibos.getByTestId("plan-paid").locator('[data-recibo="debt_pc"]')).toHaveCount(0);
});

test("llega el resto (465): la cuota pasa a «Ya pagados»", async ({ page }) => {
  const recibos = await abreRecibos(page, [novEntera, trozo1, trozo2]);
  await expect(recibos.getByTestId("plan-paid").locator('[data-recibo="debt_pc"]')).toHaveCount(1);
  await expect(recibos.getByTestId("plan-due").locator('[data-recibo="debt_pc"]')).toHaveCount(0);
});

/* INICIO CUADRA CON RECIBOS Y PLAN (1/12/2026). Inicio daba la cuota por pagada en cuanto pasaba el día 1
   aunque solo hubieran entrado 195: desaparecía de «Próximos» mientras Recibos decía «faltan 465». Con el
   mismo dato, las tres pantallas dicen la misma cifra pendiente. */
test("195 de 660: Inicio, Recibos y la cifra de Plan dicen los mismos 465 pendientes", async ({ page }) => {
  test.info().annotations.push({ type: "own-clock" });
  await page.clock.install({ time: new Date("2026-12-03T12:00:00+01:00") });
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, { __seedOnce: true, lastBackup: "2026-12-03", bankTx: [], debts: [prestamo], flows: [], oneoffs: [], expenses: [novEntera, trozo1], fixed: [], settings, accounts });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  const inicio = page.locator('.page-live [data-testid="inicio-upcoming"] [data-inicio-recibo="debt_pc"]');
  await expect(inicio).toHaveCount(1);
  await expect(inicio.locator(".am")).toHaveText("465,00 €");
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  const recibos = page.locator('.page-live .v4-screen > [data-seg="recibos"]');
  await expect(recibos.getByTestId("plan-due").locator('[data-recibo="debt_pc"] .am')).toHaveText("465,00 €");
  await expect(recibos.getByTestId("plan-summary").locator(".pr6-big")).toHaveText("465,00 €");
});
