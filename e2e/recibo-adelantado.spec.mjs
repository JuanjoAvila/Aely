import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* AGUA QUE COBRA ANTES Y OTRA CIFRA (#937 punto 4, 8/12/2026). Recibo bimensual previsto en
   diciembre por 122,02 € que el banco cobró el 30/11 por 112,67 €: salía «No ha llegado» con el
   cargo ya en el saldo. Con el nombre del emisor queda pagado solo; sin él se pregunta en «Para
   revisar» y «Ya llegó: es este cargo» lo pasa a Ya pagados (con Deshacer). Datos sintéticos. */
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const accounts = [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 3000, role: "fijos" }];
const fixed = [{ id: "ag", name: "AGUAS SINTETICAS", amount: 122.02, freq: "bimestral", months: [2, 4, 6, 8, 10, 12], day: 5, account: "sabadell", category: "agua" }];
const cargo = (merchant) => ({ id: "c1", extId: "ref-ag", date: "2026-11-30T10:00:00.000Z", amount: 112.67, ent: "sabadell", source: "ob", status: "BOOK", merchant, obName: merchant, category: "agua" });

async function abreRecibos(page, merchant) {
  test.info().annotations.push({ type: "own-clock" });
  await page.clock.install({ time: new Date("2026-12-08T12:00:00+01:00") });
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, { __seedOnce: true, lastBackup: "2026-12-08", bankTx: [], debts: [], flows: [], oneoffs: [], expenses: [cargo(merchant)], fixed, settings, accounts });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  return page.locator('.page-live .v4-screen > [data-seg="recibos"]');
}

test("con el nombre del emisor, el cargo del 30/11 paga el recibo de diciembre", async ({ page }) => {
  const recibos = await abreRecibos(page, "AGUAS SINTETICAS SA");
  // Pagado: fuera de Por pagar. Como cobró otra cifra, se pregunta si el precio cambia (lo de siempre).
  await expect(recibos.getByTestId("plan-due").locator('[data-recibo="fixed_ag"]')).toHaveCount(0);
  const fila = recibos.getByTestId("plan-review").locator('[data-recibo="fixed_ag"]');
  await expect(fila).toHaveAttribute("data-review", "diff");
  await expect(fila).toContainText("112,67 €");
});

test("sin el nombre, se pregunta y «Ya llegó: es este cargo» lo pasa a Ya pagados (con Deshacer)", async ({ page }) => {
  const recibos = await abreRecibos(page, "ADEUDO RECIBO SEPA 0001");
  const fila = recibos.getByTestId("plan-review").locator('[data-recibo="fixed_ag"]');
  await expect(fila).toHaveAttribute("data-review", "cand");
  await fila.click();
  const ficha = page.locator('[data-sheet="recibo"]');
  await expect(ficha.locator('[data-act="es-este"]')).toHaveCount(0);
  const ya = ficha.locator('[data-act="ya-llego"]');
  await expect(ya).toHaveText("Ya llegó: es este cargo");
  await ya.click();
  const deshacer = page.getByTestId("plan-deshacer");
  await expect(deshacer).toBeVisible();
  await expect(recibos.getByTestId("plan-paid").locator('[data-recibo="fixed_ag"]')).toHaveCount(1);
  await expect(recibos.getByTestId("plan-review")).toHaveCount(0);
  await deshacer.locator("button").click();
  await expect(recibos.getByTestId("plan-review").locator('[data-recibo="fixed_ag"]')).toHaveAttribute("data-review", "cand");
});
