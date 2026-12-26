import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosCifra, gastosEstado, gastosRoot } from "./fixtures.mjs";

/* Una comisión que el banco de los recibos cobra y devuelve: el cobro no cuenta como gasto en Mi
   ciclo, así que la devolución no puede dar margen (26/12/2026: el día decía 37 € a favor). */
const AHORA = new Date("2026-12-26T10:00:00Z");
const fila = (id, ent, date, amount, merchant, category) => ({ id, ent, date, amount, merchant, obName: merchant, category, source: "ob:" + ent + "#acc" + ent, status: "BOOK" });
const NOMINA = fila("nom", "sabadell", "2026-11-30T11:00:00.000Z", -3000, "NOMINA EMPRESA EJEMPLO SL", "ingreso");
const CENA = fila("cena", "trade_republic", "2026-12-24T13:00:00.000Z", 8, "Cena Ejemplo", "restaurantes");
const COBRO = fila("com", "sabadell", "2026-12-24T11:00:00.000Z", 45, "Intereses Y/o Comisiones Cuenta", "comisiones");
const VUELTA = fila("bon", "sabadell", "2026-12-24T11:00:00.000Z", -45, "Bonific. Comision Mant. Cuenta", "ingreso");

async function abre(page, expenses) {
  await page.clock.install({ time: AHORA });
  await seedLoggedInDashboard(page, {
    budget: 500, expenses,
    settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["trade_republic"], budgetCycle: true, gTotalMode: "net" },
    accounts: [
      { id: "tr", ent: "trade_republic", name: "Efectivo", value: 900, role: "diario", spendFrom: true },
      { id: "sab", ent: "sabadell", name: "Sabadell", value: 5000, role: "fijos" },
    ],
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosCifra(page)).toBeVisible();
}

for (const [nombre, extra] of [["sin comisión", []], ["con la comisión cobrada y devuelta", [COBRO, VUELTA]]]) {
  test("Mi ciclo, " + nombre + ": gastado 8 € y quedan 492", async ({ page }) => {
    await abre(page, [NOMINA, CENA, ...extra]);
    await expect(gastosRoot(page)).toHaveAttribute("data-periodo", "cycle");
    await expect(gastosCifra(page)).toHaveText("8,00 €");
    await expect(gastosEstado(page)).toContainText("492 € por debajo");
    // El total del día 24 dice lo mismo que la cabecera: lo de la cena.
    await expect(gastosRoot(page).locator('[data-gx-secc="movs"] [data-testid="gastos-dia-total"]').first()).toContainText("8,00");
  });
}
