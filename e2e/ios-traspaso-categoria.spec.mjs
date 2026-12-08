import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, FIXTURE_NOW, installFixtureClock } from "./fixtures.mjs";

test.use({ timezoneId: "Europe/Madrid" });

/* #937 punto 5 (08/12/2026): en el iPhone de su madre, cambiar a Traspaso la categoría de un
   movimiento del banco acababa en «No se ha confirmado el cambio. Sincroniza los movimientos…».
   Corre igual en WebKit (`MC_IOS_TESTDIR=e2e … --config=playwright.ios.config.mjs`) y en Chromium. */
const id = "550e8400-e29b-41d4-a716-446655449370";
const OWNER = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const fecha = new Date(FIXTURE_NOW).toISOString().slice(0, 19) + "+00:00";
const gasto = { id, date: new Date(fecha).toISOString(), merchant: "PAGO TRANSFERENCIAS", amount: 2700, category: "otros", source: "ob", ent: "caixabank" };

async function abre(page, { miembro = false } = {}) {
  await installFixtureClock(page);
  await page.clock.install({ time: new Date(FIXTURE_NOW) });
  const fila = { id, fecha, comercio: gasto.merchant, importe: 2700, cat: "otros", source: "ob:caixabank", ...(miembro ? { user_id: OWNER } : {}) };
  await seedLoggedInDashboard(page, {
    __seedOnce: true, expenses: [gasto], __cloudRows: { expenses: [fila] },
    ...(miembro ? { _historyOwner: OWNER, __cloudRpc: { datos_mi_dueno: OWNER } } : {}),
    accounts: [{ id: "caixa", ent: "caixabank", name: "Cuenta ficticia", value: 5000, bankIban: "fixture", role: "diario" }],
    settings: { lang: "es", autoPrices: false, expenseBanks: ["caixabank"], budgetCycle: false },
  });
  if (miembro) await page.addInitScript((o) => localStorage.setItem("mc_datos_dueno", JSON.stringify({ "e2e-user": o })), OWNER);
  await page.goto("/");
  await dismissNews(page);
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await page.locator(".v4-gastos-list-body button.v4-mov").filter({ hasText: gasto.merchant }).click();
  return page.getByTestId("exp", { exact: true });
}

async function aTraspaso(page, sheet) {
  await sheet.locator(".v4-ficha-cat-title .v4-ficha-todas").click();
  await page.getByTestId("expense-all-cat-traspaso").click();
  await page.locator(".askback .btn-primary").click();
}

for (const miembro of [false, true]) test(`cambiar la categoría a Traspaso se confirma${miembro ? " (cuenta compartida, segundo correo)" : ""}`, async ({ page }) => {
  const sheet = await abre(page, { miembro });
  await aTraspaso(page, sheet);
  await expect(sheet.getByTestId("exp-cat-traspaso")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("No se ha confirmado el cambio", { exact: false })).toHaveCount(0);
});
