import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosRoot, gastosCifra } from "./fixtures.mjs";

/* UNA CIFRA DE GASTADO, LEÍDA DE LA PANTALLA (21/12/2026). En Mi ciclo Gastos pintaba 50 y el Plan 80 con los mismos
   apuntes, y la línea contaba la devolución como un ingreso. Compra de 100, devolución de 20, Bizum de 30, límite 800:
   gastado 80, «Han entrado 30» y quedan 750. El anillo de Inicio mide el margen
   (50 de 800 = 6 %, decisión del 26/10); lo que Inicio rotula «Gastado» es la tarjeta del mes cerrado. Cifras inventadas; la cuenta la cubre tests/gastado-paridad. */
test.use({ timezoneId: "Europe/Madrid" });

const fila = (id, d, amount, merchant, category) => ({ id, date: "2026-12-" + d + "T10:00:00.000Z", amount, merchant, category, ent: "sabadell", source: "manual" });
const estado = (budgetCycle, gTotalMode) => ({ __seedOnce: true, budget: 800, bankTx: [], flows: [], oneoffs: [], debts: [],
  // Un recibo: sin ninguno, el Plan no enseña la tarjeta con la «i» que abre el reparto.
  fixed: [{ id: "luz", name: "Luz inventada", amount: 40, day: 20, freq: "mes", account: "sabadell", category: "luz" }],
  goals: [], reservaLog: [], aportaciones: [],
  accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 2000, role: "diario", spendFrom: true }],
  expenses: [fila("n1", "02", -1500, "Nómina Empresa SL", "ingreso"), fila("c1", "04", 100, "Tienda inventada", "ropa"),
    fila("d1", "06", -20, "Tienda inventada devolución", "ropa"), fila("b1", "08", -30, "Bizum de Ana", "bizum")],
  settings: { autoPrices: false, theme: "green", lang: "es", simpleMode: false, budgetCycle, gTotalMode, expenseBanks: ["sabadell"] } });

async function abre(page, s, hoy = "2026-12-10T12:00:00Z") {
  await page.clock.install({ time: new Date(hoy) });
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, s);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}
const gastos = async (page, ciclo) => {
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosRoot(page)).toHaveAttribute("data-periodo", ciclo ? "cycle" : "months");
};

for (const ciclo of [true, false]) {
  test((ciclo ? "Mi ciclo" : "mes natural") + ": Gastos, Inicio y Plan dicen 80 gastados y quedan 750", async ({ page }) => {
    await abre(page, estado(ciclo, "split"));
    const card = page.locator(".v4-budget");
    await expect(card.locator(".v42-cycle-amount>.serif")).toHaveText(/^750(,00)?\s*€$/);
    await expect(card.locator(".v42-cycle-percent")).toHaveText("6%");
    await gastos(page, ciclo);
    await expect(gastosCifra(page)).toHaveText("80,00 €");
    await expect(gastosRoot(page)).toContainText(/Han entrado 30,00\s*€/);
    await expect(gastosRoot(page)).toContainText(/750\s*€ por debajo/);
    await expect(gastosRoot(page)).not.toContainText("a tu favor");
    await page.locator('.botnav-tab[data-tour="plan"]').click();
    await page.locator('.v4-seg-btn[data-seg="recibos"]').click();
    await page.getByTestId("plan-reparto-chip").click();
    await expect(page.getByTestId("plan-reparto-hoja").locator('.cas-row[data-k="gas"] .cas-am')).toContainText(/80,00/);
  });

  for (const modo of ["split", "net"]) {
    test((ciclo ? "Mi ciclo" : "mes natural") + ", modo " + modo + ": Inicio dice 80 gastados en el mes cerrado", async ({ page }) => {
      await abre(page, { ...estado(ciclo, modo), budgetByMonth: { "2026-12": 800 } }, "2027-01-02T12:00:00Z");
      const cerrado = page.locator("[data-tour='closed-month']");
      await expect(cerrado.locator(".num").first()).toHaveText(/^80\s*€$/);
      await expect(cerrado).toContainText(/Gastado este mes.*de 800\s*€ de presupuesto \(6%\)/);
    });
  }

  test((ciclo ? "Mi ciclo" : "mes natural") + " en Balance: la devolución no es un ingreso", async ({ page }) => {
    await abre(page, estado(ciclo, "net"));
    await gastos(page, ciclo);
    await expect(gastosRoot(page)).toContainText(ciclo ? /entran otros 30,00\s*€ − salen 80,00\s*€/ : /entran 1\.530,00\s*€ − salen 80,00\s*€/);
  });
}
