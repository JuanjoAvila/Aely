import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosRoot } from "./fixtures.mjs";

/* MARCAR A MANO NO COMPRA EL FONDO DEL PLAN (23/12/2026). Elegir Inversión en la ficha de una compra de otra acción
   sumaba su importe al fondo del plan de ahorro, y quitarla después de leer Trade Republic restaba dos veces. Se toca la
   ficha de Gastos y se mira la cifra pintada en Cartera → Tus inversiones. Reloj de las fixtures: 26/9/2026. */

test.beforeEach(async ({ page }) => { await installFixtureClock(page); });
test.use({ viewport: { width: 412, height: 915 }, hasTouch: true });

const ISIN = "IE00BK5BQT80";
const fila = (id, dia, amount, extra = {}) => ({ id, date: "2026-09-" + dia + "T12:00:00.000Z", amount, merchant: "Movimiento", obName: "Movimiento", category: "otros", source: "ob", status: "BOOK", ent: "trade_republic", ...extra });
const OTRA = "00000000-0000-4000-8000-000000000011", PLAN = "00000000-0000-4000-8000-000000000012";

async function abre(page, expenses, fondo = {}) {
  await seedLoggedInDashboard(page, {
    _fixMovInvasion2: true, budget: 1000,
    settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["trade_republic"] },
    accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 900, role: "diario", spendFrom: true, rewardInv: "f1", monthlyInvest: 150 }],
    investments: [{ id: "f1", ent: "trade_republic", name: "FTSE All-World", ticker: "VWCE", isin: ISIN, cur: "EUR", shares: 10, value: 1000, cost: 800, ...fondo }],
    expenses: [...expenses, fila("00000000-0000-4000-8000-000000000003", "25", 3.2, { merchant: "Panaderia Ejemplo", obName: "Panaderia Ejemplo", category: "super" })],
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}
const aTab = (page, id) => page.locator('.botnav-tab[data-tour="' + id + '"]').click();

// La ficha de la fila (en la lista o dentro de su grupo gris) y su categoría, como lo hace él.
async function marca(page, id, cat) {
  await aTab(page, "gastos");
  const ficha = page.locator(".v4-exp-sheet"), f = gastosRoot(page).locator(`[data-expense-id="${id}"], [data-gris-id="${id}"]`).first();
  await expect(f).toBeAttached();
  if (await f.evaluate((el) => el.classList.contains("gx-gris-it"))) {
    const h = gastosRoot(page).locator(".gx-gris").filter({ has: page.locator(`[data-gris-id="${id}"]`) }).locator(".gx-gris-h");
    if ((await h.getAttribute("aria-expanded")) !== "true") await h.click();
    await expect(h).toHaveAttribute("aria-expanded", "true");
  }
  await f.click();
  await expect(ficha).toBeVisible();
  await ficha.locator('[data-testid$="-cat-more"], [data-testid$="-cat-elegida"]').first().click();
  await page.locator(`.v4-ficha-cat-sheet [data-testid="expense-all-cat-${cat}"]`).click();
  await expect(page.locator(".v4-ficha-cat-sheet")).toHaveCount(0);
  await ficha.getByRole("button", { name: /Listo/ }).click();
  await expect(ficha).toHaveCount(0);
  await expect.poll(() => page.evaluate((id) => loadState().expenses.find((e) => e.id === id).category, id)).toBe(cat);
}
// Lo que se lee en Cartera → Tus inversiones, y al volver, Cartera.
async function fondo(page, { part, valor, puesto }, actualiza) {
  await aTab(page, "cartera");
  await page.getByText(/^Ver todo/).last().click();
  const p = page.locator("[data-inv-screen]");
  await expect(p).toBeVisible();
  if (actualiza) { await p.locator('[data-act="inv-refresh"]').click(); await expect.poll(() => page.evaluate(() => window.__trSync)).toBe(actualiza); }
  await expect(p).toContainText("Pusiste " + puesto);
  if (!(await p.getByText("FTSE All-World").count())) await p.getByText("Trade Republic").first().click();
  await expect(p).toContainText("VWCE · " + part + " participaciones");
  await expect(p).toContainText(valor);
  await p.locator('[data-act="back"]').first().click();
  await expect(p).toHaveCount(0);
}
const IGUAL = { part: "10", valor: "1.000,00 €", puesto: "800,00 €" };
const CON_PLAN = { part: "11.5", valor: "1.150,00 €", puesto: "950,00 €" };

test("★ 50 € de otra acción marcados como Inversión no suman nada al fondo del plan, ni al quitarlos ni al volver", async ({ page }) => {
  await abre(page, [fila(OTRA, "20", 50)]);
  await fondo(page, IGUAL);
  await marca(page, OTRA, "inversion");
  await expect(gastosRoot(page).locator('.gx-gris[data-gris="inversion"]')).toHaveCount(1);
  await fondo(page, IGUAL);
  await marca(page, OTRA, "otros");
  await fondo(page, IGUAL);
  await marca(page, OTRA, "inversion");
  await fondo(page, IGUAL);
});

test("★ el aporte del plan marcado a mano sí suma, se devuelve al quitarlo y vuelve a sumar una sola vez", async ({ page }) => {
  await abre(page, [fila(PLAN, "02", 150)]);
  await marca(page, PLAN, "inversion");
  await fondo(page, CON_PLAN);
  await marca(page, PLAN, "otros");
  await fondo(page, IGUAL);
  await marca(page, PLAN, "inversion");
  await fondo(page, CON_PLAN);
});

test("★ si Trade Republic se leyó entre medias, quitar el aporte no resta de lo que dijo el bróker", async ({ page }) => {
  await page.addInitScript((isin) => {
    window.__trSync = 0;
    window.Capacitor = { isNativePlatform: () => false, Plugins: { TradeRepublic: { status: async () => ({ connected: true }),
      sync: async () => { window.__trSync++; return { ok: true, cash: 750, positions: [{ isin, name: "FTSE All-World", shares: 11.5, value: 1150, cost: 950 }] }; } } } };
  }, ISIN);
  await abre(page, [fila(PLAN, "02", 150)]);
  await marca(page, PLAN, "inversion");
  await fondo(page, CON_PLAN, 1);
  await marca(page, PLAN, "otros");
  await fondo(page, CON_PLAN);
  await marca(page, PLAN, "inversion");
  await fondo(page, CON_PLAN);
});
