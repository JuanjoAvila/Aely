import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosAbreGasto } from "./fixtures.mjs";

/* DOS RECIBOS CON EL MISMO NOMBRE (#937, 8/12/2026). La piscina tiene dos recibos que el banco
   escribe igual; el cargo de 25 € del 7/12 lo dio por pagado el extracto al de 25 € y la ficha
   del cargo no lo decía: en «Recibo» solo salía una cuota de deuda («Coche · faltan…») y no había
   forma de pasarlo al otro. Ahora la ficha enseña el recibo que paga el cargo, ofrece el otro
   (distinguido por importe) y «No es este recibo». Los cargos se siembran SIN enlazar. */
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const accounts = [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 3000, role: "fijos" }];
const NOMBRE = "PISCINA SINTETICA";
const fixed = [
  { id: "pa", name: NOMBRE, amount: 25, freq: "mes", day: 7, account: "sabadell" },
  { id: "pb", name: NOMBRE, amount: 40, freq: "mes", day: 7, account: "sabadell" },
];
const DEC = 2026 * 12 + 12;
const coche = { id: "co", name: "Coche", value: 3000, monthly: 134.97, months: 30, day: 9, account: "sabadell", asOf: DEC - 6 };
const cargo = { id: "c1", extId: "ref-pis", date: "2026-12-07T10:00:00.000Z", amount: 25, ent: "sabadell", source: "ob", status: "BOOK",
  merchant: NOMBRE, obName: NOMBRE, category: "otros" };
const bankTx = [{ id: "ref-pis", ent: "sabadell", date: "2026-12-07", amount: 25, merchant: NOMBRE, status: "BOOK" }];

async function abre(page) {
  test.info().annotations.push({ type: "own-clock" });
  await page.clock.install({ time: new Date("2026-12-08T12:00:00+01:00") });
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, { __seedOnce: true, lastBackup: "2026-12-08", bankTx, debts: [coche], flows: [], oneoffs: [], expenses: [cargo], fixed, settings, accounts });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}
const recibos = (page) => page.locator('.page-live .v4-screen > [data-seg="recibos"]');

test("cargo pagando un recibo homónimo: la ficha lo enseña, ofrece el otro y el cambio llega a Plan", async ({ page }) => {
  await abre(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosAbreGasto(page, NOMBRE);
  await page.getByTestId("exp-receipt").click();
  await expect(page.getByTestId("exp-receipt-current")).toContainText("25,00 €");
  await expect(page.getByTestId("exp-receipt-auto-no")).toHaveCount(1);
  // Ya paga un recibo: la cuota del coche no se ofrece (era lo único que salía).
  await expect(page.getByTestId("exp-receipt-debt-co")).toHaveCount(0);
  const otro = page.getByTestId("exp-receipt-pb");
  await expect(otro).toContainText("40,00 €");
  await otro.click();
  // Enlazado al otro: el aviso dice cuál con su importe, que el nombre solo no lo distingue.
  await expect(page.getByTestId("exp-recibo-marca")).toContainText("40,00 €");
  await expect(page.getByTestId("exp-receipt-unlink")).toHaveCount(1);
  await page.locator(".v4-exp-sheet .v4-ficha-done").click();
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await expect(recibos(page).getByTestId("plan-paid").locator('[data-recibo="fixed_pb"]')).toHaveCount(1);
  await expect(recibos(page).getByTestId("plan-paid").locator('[data-recibo="fixed_pa"]')).toHaveCount(0);
});

test("«No es este recibo» desde la ficha suelta el cargo y el recibo vuelve a pendiente", async ({ page }) => {
  await abre(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosAbreGasto(page, NOMBRE);
  await page.getByTestId("exp-receipt").click();
  await page.getByTestId("exp-receipt-auto-no").click();
  await expect(page.getByTestId("exp-receipt-current")).toHaveCount(0);
  // Suelto, vuelve a ofrecer los dos homónimos, cada uno con su importe.
  await expect(page.getByTestId("exp-receipt-pa")).toContainText("25,00 €");
  await expect(page.getByTestId("exp-receipt-pb")).toContainText("40,00 €");
  await page.locator(".v4-exp-sheet .v4-ficha-done").click();
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await expect(recibos(page).getByTestId("plan-paid").locator('[data-recibo="fixed_pa"]')).toHaveCount(0);
});
