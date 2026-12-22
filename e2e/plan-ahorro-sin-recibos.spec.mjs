import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* Plan › Recibos sin nada apuntado: la «i» de «A dónde va tu sueldo» abre la cascada y desde Ahorro su hoja (22/12/2026).
   Cifras inventadas; reloj 26/09/2026. */
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const accounts = [{ id: "sb", ent: "sabadell", name: "Cuenta demo", value: 1200, role: "diario", spendFrom: true }];
const nomina = { id: "n1", date: "2026-09-03T10:00:00.000Z", amount: -2500, category: "ingreso", merchant: "Nómina SL sintética", ent: "sabadell", source: "manual" };
const estado = {
  __seedOnce: true,
  bankTx: [],
  flows: [],
  oneoffs: [],
  fixed: [],
  debts: [],
  goals: [],
  aportaciones: [{ id: "a1", name: "Fondo demo", amount: 150, ent: "myinvestor" }],
  settings,
  accounts,
  budget: 1100,
  expenses: [nomina],
  reservaLog: [],
};

async function abreRecibosVacio(page) {
  await installFixtureClock(page);
  await page.route("**/*", (r) => (new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort()));
  await seedLoggedInDashboard(page, estado);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await expect(page.getByTestId("plan-onb")).toBeVisible();
  await expect(page.getByTestId("plan-summary")).toBeVisible();
}

test("sin recibos: «Tu sueldo» abre la cascada y Ahorro lleva a su hoja", async ({ page }) => {
  await abreRecibosVacio(page);
  await expect(page.getByTestId("plan-reparto-chip")).toBeVisible();
  await page.getByTestId("plan-reparto-chip").click();
  const hoja = page.getByTestId("plan-reparto-hoja");
  await expect(hoja).toBeVisible();
  await hoja.locator('.cas-row[data-k="aho"]').click();
  await expect(page.getByTestId("plan-reparto-detalle")).toBeVisible();
  await expect(page.getByTestId("plan-reparto-detalle")).toContainText("Fondo demo");
});