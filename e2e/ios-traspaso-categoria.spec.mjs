import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, FIXTURE_NOW, installFixtureClock } from "./fixtures.mjs";

test.use({ timezoneId: "Europe/Madrid" });

/* #937 punto 5 (08/12/2026): en el iPhone de su madre, cambiar a Traspaso la categoría de un
   movimiento del banco acababa SIEMPRE en «No se ha confirmado el cambio. Sincroniza los
   movimientos…». No era de Safari: pasa igual en Chromium. La fila de la nube guarda «otros» y la
   app la enseña con la categoría que deduce del comercio (`resolveCategory`); la confirmación
   comparaba la categoría CRUDA de la nube con la que se ve, así que nunca casaba y sincronizar no
   lo arreglaba. Corre en WebKit (`MC_IOS_TESTDIR=e2e … --config=playwright.ios.config.mjs`) y en Chromium. */
const id = "550e8400-e29b-41d4-a716-446655449370";
const fecha = new Date(FIXTURE_NOW).toISOString().slice(0, 10) + "T12:00:00+00:00";
const comercio = "MERCADONA SA";

test("una fila del banco con categoría deducida pasa a Traspaso sin error", async ({ page }) => {
  await installFixtureClock(page);
  await page.clock.install({ time: new Date(FIXTURE_NOW) });
  // Solo en la nube, como en un segundo móvil: la categoría que se ve sale de `resolveCategory`.
  await seedLoggedInDashboard(page, {
    __seedOnce: true, expenses: [],
    __cloudRows: { expenses: [{ id, fecha, comercio, importe: 270, cat: "otros", source: "ob:caixabank" }] },
    accounts: [{ id: "caixa", ent: "caixabank", name: "Cuenta ficticia", value: 5000, bankIban: "fixture", role: "diario" }],
    settings: { lang: "es", autoPrices: false, expenseBanks: ["caixabank"], budgetCycle: false },
  });
  await page.goto("/");
  await dismissNews(page);
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await page.locator(".v4-gastos-list-body button.v4-mov").filter({ hasText: comercio }).click();
  const sheet = page.getByTestId("exp", { exact: true });
  await expect(sheet.getByTestId("exp-cat-otros")).toHaveCount(0);
  await sheet.locator(".v4-ficha-cat-title .v4-ficha-todas").click();
  await page.getByTestId("expense-all-cat-traspaso").click();
  await page.locator(".askback .btn-primary").click();
  await expect(sheet.getByTestId("exp-cat-traspaso")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("No se ha confirmado el cambio", { exact: false })).toHaveCount(0);
  const nube = await page.evaluate(() => window.__e2eCloudRows.expenses.map((r) => r.cat));
  expect(nube).toEqual(["traspaso"]);
});
