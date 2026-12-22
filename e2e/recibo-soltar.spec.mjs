import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosRoot, gastosCifra, gastosAbreGasto } from "./fixtures.mjs";

/* SOLTAR UN RECIBO QUE CASÓ SOLO (21/12/2026). El cargo que el Plan da por pagado no cuenta en Gastos;
   si la persona dice que no es ese recibo (o que es el otro del mismo nombre) tiene que aguantar la
   recarga y la vuelta a primer plano, y Gastos y la fila Gastos del Plan decir siempre lo mismo.
   Todo se lee del DOM. Datos inventados. */
test.use({ timezoneId: "Europe/Madrid" });

const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const accounts = [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 3000, role: "fijos" }];
const NOMBRE = "PISCINA SINTETICA";
const recibo = (id, name, amount) => ({ id, name, amount, freq: "mes", day: 7, account: "sabadell" });
const homonimos = [recibo("pa", NOMBRE, 25), recibo("pb", NOMBRE, 40)];
const suelto = { id: "n1", date: "2026-12-03T10:00:00.000Z", amount: 100, merchant: "Tienda inventada", category: "ropa", ent: "sabadell", source: "manual" };
const cargo = (nombre, amount) => ({ id: "c1", extId: "ref-c1", date: "2026-12-07T10:00:00.000Z", amount, ent: "sabadell", source: "ob", status: "BOOK",
  merchant: nombre, obName: nombre, category: "otros" });

async function lista(page) {
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}
async function abre(page, fixed, c) {
  test.info().annotations.push({ type: "own-clock" });
  await page.clock.install({ time: new Date("2026-12-08T12:00:00+01:00") });
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, { __seedOnce: true, lastBackup: "2026-12-08", budget: 800, settings, accounts, fixed, expenses: [c, suelto],
    bankTx: [{ id: c.extId, ent: "sabadell", date: "2026-12-07", amount: c.amount, merchant: c.merchant, status: "BOOK" }],
    debts: [], flows: [], oneoffs: [], goals: [], reservaLog: [], aportaciones: [] });
  await page.goto("/");
  await lista(page);
}
const aGastos = (page) => page.locator('.botnav-tab[data-tour="gastos"]').click();
async function aPlan(page) {
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator('.page-live .v4-seg-btn[data-seg="recibos"]').click();
}
const enPlan = (page, seccion, id) => page.locator('.page-live [data-testid="' + seccion + '"] [data-recibo="fixed_' + id + '"]');

/* La cifra de Gastos y la fila «Gastos» del reparto del Plan, las dos contra el mismo importe. */
async function cuadra(page, cifra) {
  await aGastos(page);
  await expect(gastosCifra(page)).toHaveText(cifra);
  await aPlan(page);
  await page.locator(".page-live").getByTestId("plan-reparto-chip").click();
  const hoja = page.getByTestId("plan-reparto-hoja");
  await expect(hoja.locator('.cas-row[data-k="gas"] .cas-am')).toContainText(cifra.replace(" €", ""));
  await page.keyboard.press("Escape");
  if (await hoja.count()) await page.goBack();
  await expect(hoja).toHaveCount(0);
}
async function fichaRecibo(page, accion) {
  await aGastos(page);
  await gastosAbreGasto(page, NOMBRE);
  await page.getByTestId("exp-receipt").click();
  await page.getByTestId(accion).click();
}
const cierraFicha = async (page) => {
  await page.locator(".v4-exp-sheet .v4-ficha-done").click();
  await expect(page.locator(".v4-exp-sheet")).toHaveCount(0);
};
async function primerPlano(page) {
  for (const estado of ["hidden", "visible"]) {
    await page.evaluate((v) => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => v });
      Object.defineProperty(document, "hidden", { configurable: true, get: () => v === "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
    }, estado);
    await page.clock.runFor(2000);
  }
}
async function recarga(page) {
  await page.clock.runFor(2000);
  await page.reload();
  await lista(page);
}

test("el cargo que casa solo no cuenta en Gastos, sale en Ya pagados y el Plan dice lo mismo", async ({ page }) => {
  await abre(page, homonimos, cargo(NOMBRE, 25));
  await cuadra(page, "100,00 €");
  await expect(enPlan(page, "plan-paid", "pa")).toHaveCount(1);
  await expect(enPlan(page, "plan-paid", "pb")).toHaveCount(0);
});

test("«No es este recibo»: el gasto cuenta por su importe, el recibo vuelve a Por pagar y aguanta", async ({ page }) => {
  await abre(page, homonimos, cargo(NOMBRE, 25));
  await fichaRecibo(page, "exp-receipt-auto-no");
  await expect(page.getByTestId("exp-receipt-current")).toHaveCount(0);
  await cierraFicha(page);
  const suelta = async () => {
    await cuadra(page, "125,00 €");
    await expect(enPlan(page, "plan-paid", "pa")).toHaveCount(0);
    await expect(enPlan(page, "plan-due", "pa")).toHaveCount(1);
  };
  await suelta();
  await recarga(page);
  await suelta();
  await primerPlano(page);
  await suelta();
});

test("pasarlo al otro homónimo: paga ese, el primero queda por pagar y el gasto sigue fuera", async ({ page }) => {
  await abre(page, homonimos, cargo(NOMBRE, 25));
  await fichaRecibo(page, "exp-receipt-pb");
  await expect(page.getByTestId("exp-recibo-marca")).toContainText("40,00 €");
  await cierraFicha(page);
  const enElOtro = async () => {
    await cuadra(page, "100,00 €");
    await expect(enPlan(page, "plan-paid", "pb")).toHaveCount(1);
    await expect(enPlan(page, "plan-paid", "pa")).toHaveCount(0);
    await expect(enPlan(page, "plan-due", "pa")).toHaveCount(1);
  };
  await enElOtro();
  await recarga(page);
  await enElOtro();
});

/* Casado por nombre = dentro del 2 % del banco; el Plan pregunta desde 0,50 € de diferencia. */
test("cobrado a otra cifra y casado por nombre: el Plan pregunta", async ({ page }) => {
  await abre(page, [recibo("gy", "GIMNASIO SINTETICO", 100)], cargo("GIMNASIO SINTETICO", 101.5));
  await cuadra(page, "100,00 €");
  await expect(page.locator('.page-live [data-testid="plan-review"] [data-recibo="fixed_gy"][data-review="diff"]')).toHaveCount(1);
});
