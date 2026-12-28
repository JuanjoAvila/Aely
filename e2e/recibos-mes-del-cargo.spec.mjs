import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* El mes que acompaña al día es el del cargo, no el de la pantalla: el agua cobrada el 30/11 paga el
   recibo de diciembre y salía «30 dic» (22/12/2026). Se mira en «Ya pagados», en la ficha (cargo y
   candidata) y en «último cargo» de Tus recibos. Datos inventados. */
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const r = (id, name, amount, day, category) => ({ id, name, amount, freq: "mes", day, account: "sabadell", category });
const fixed = [
  r("agua", "AGUAS SINTETICAS", 40, 5, "agua"), r("luz", "LUZ SINTETICA", 50, 6, "luz"),
  r("gas", "GAS SINTETICO", 70, 3, "gas"), r("net", "INTERNET SINTETICO", 30, 2, "recibos"),
];
const cargo = (id, date, amount, merchant, category) => ({ id, extId: "b-" + id, ent: "sabadell", date: date + "T12:00:00.000Z", amount, merchant, obName: merchant, source: "ob", status: "BOOK", category });
const expenses = [
  cargo("agua", "2026-11-30", 40, "AGUAS SINTETICAS SA", "agua"),
  cargo("luz", "2026-11-30", 56, "LUZ SINTETICA SA", "luz"),
  // Sin el nombre del recibo: no lo paga solo, sale como candidata en su ficha.
  cargo("gas", "2026-11-30", 68, "ADEUDO RECIBO SEPA 0001", "gas"),
  cargo("net", "2026-12-02", 30, "INTERNET SINTETICO SA", "recibos"),
];

async function abre(page) {
  test.info().annotations.push({ type: "own-clock" });
  await page.setViewportSize({ width: 412, height: 915 });
  await page.clock.install({ time: new Date("2026-12-10T12:00:00+01:00") });
  await page.route("**/*", (x) => new URL(x.request().url()).hostname === "127.0.0.1" ? x.continue() : x.abort());
  await seedLoggedInDashboard(page, { __seedOnce: true, lastBackup: "2026-12-10",
    accounts: [{ id: "s", ent: "sabadell", role: "fijos", value: 1500 }],
    fixed, debts: [], oneoffs: [], flows: [], bankTx: [], expenses, settings });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  return page.locator('.page-live .v4-screen > [data-seg="recibos"]');
}
const ficha = (page) => page.locator('.v4-sheet[data-sheet="recibo"]');

test("«Ya pagados» y la ficha: cada cargo con su mes", async ({ page }) => {
  const recibos = await abre(page);
  const paid = recibos.getByTestId("plan-paid");
  await paid.locator(".pr6-paid-h").click();
  const agua = paid.locator('.pr6-prow[data-recibo="fixed_agua"]');
  await expect(agua.locator(".sub")).toContainText(/30 nov/i);
  await expect(paid.locator('.pr6-prow[data-recibo="fixed_net"] .sub')).toContainText(/2 dic/i);
  await agua.click();
  await expect(ficha(page).locator('[data-testid="recibo-cargo"] .pr6-cand-s')).toContainText(/30 nov/i);
});

test("la ficha del que no se paga solo: la candidata lleva el mes del cargo", async ({ page }) => {
  const recibos = await abre(page);
  await recibos.locator('[data-recibo="fixed_gas"]').first().click();
  await expect(ficha(page).locator('[data-testid="recibo-cargo-cand"] .pr6-cand-s')).toContainText(/30 nov/i);
});

test("«último cargo» de Tus recibos lleva el mes del cargo", async ({ page }) => {
  const recibos = await abre(page);
  await recibos.getByTestId("plan-todos").click();
  const luz = page.locator('[data-bills-manage] [data-bill-id="luz"]');
  await expect(luz).toContainText(/30 nov/i);
});
