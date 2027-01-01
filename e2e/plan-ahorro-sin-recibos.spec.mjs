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

async function abreRecibosVacio(page, extra = {}, reloj) {
  await installFixtureClock(page, reloj);
  await page.route("**/*", (r) => (new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort()));
  await seedLoggedInDashboard(page, { ...estado, ...extra });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await expect(page.getByTestId("plan-onb")).toBeVisible();
}
const cifra = (page) => page.getByTestId("plan-summary").locator(".pr6-big");

test("sin recibos: «Tu sueldo» abre la cascada y Ahorro lleva a su hoja", async ({ page }) => {
  await abreRecibosVacio(page);
  await expect(page.getByTestId("plan-reparto-chip")).toBeVisible();
  await page.getByTestId("plan-reparto-chip").click();
  const hoja = page.getByTestId("plan-reparto-hoja");
  await expect(hoja).toBeVisible();
  await hoja.locator('.cas-row[data-k="ahomet"]').click();
  await page.getByTestId("plan-reparto-detalle").locator('.cas-row[data-k="aho"]').click();
  await expect(page.getByTestId("plan-reparto-detalle")).toBeVisible();
  await expect(page.getByTestId("plan-reparto-detalle")).toContainText("Fondo demo");
});

test("sin recibos: la tarjeta va encima de las pestañas, como con recibos", async ({ page }) => {
  await abreRecibosVacio(page);
  const y = (l) => l.evaluate((el) => el.getBoundingClientRect().top);
  expect(await y(page.getByTestId("plan-summary"))).toBeLessThan(await y(page.locator('.page-scroll-host .v4-seg-btn[data-seg="recibos"]')));
  await expect(cifra(page)).toHaveText(/^0,00\s€$/);
});
for (const [lang, titulo, boton] of [["en", /september/i, "Where your salary goes"], ["ca", /setembre/i, "On va la teva nòmina"]]) {
  test(`sin recibos: textos en ${lang}`, async ({ page }) => {
    await abreRecibosVacio(page, { settings: { ...settings, lang } });
    await expect(page.getByTestId("plan-summary").locator(".v4-micro")).toHaveText(titulo);
    await expect(page.getByTestId("plan-reparto-chip")).toHaveAttribute("aria-label", boton);
  });
}

test("en catalán, «a l'octubre»", async ({ page }) => {
  await abreRecibosVacio(page, { settings: { ...settings, lang: "ca" } }, Date.parse("2026-10-14T12:00:00Z"));
  await expect(page.getByTestId("plan-summary").locator(".v4-micro")).toHaveText("Queda per pagar a l'octubre");
});

test("sin recibos pero con cargos repetidos en el banco: «—», no un cero", async ({ page }) => {
  const cargo = (m) => ({ id: "sp" + m, merchant: "Spotify", date: `2026-0${m}-12`, amount: 10.99, ent: "sabadell", category: "otros", source: "ob", status: "BOOK" });
  await abreRecibosVacio(page, { expenses: [nomina, cargo(6), cargo(7), cargo(8), cargo(9)] });
  await expect(page.getByTestId("plan-onb")).toContainText("Sabadell");
  await expect(cifra(page)).toHaveText("—");
});

test("app recién estrenada: sin sueldo ni ahorro no hay tarjeta, solo la acción de empezar", async ({ page }) => {
  await abreRecibosVacio(page, { expenses: [], aportaciones: [] });
  await expect(page.getByTestId("plan-empezar")).toBeVisible();
  await expect(page.getByTestId("plan-summary")).toHaveCount(0);
});
