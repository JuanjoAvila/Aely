import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* Fallo real 08/12/2026: la deuda dice día 2 y el banco la cobra el 9 dos meses seguidos. La ficha
   de la deuda propone «El banco cobra el día 9: ¿cambiar?» y el botón cambia el día. Datos inventados. */

const coche = { id: "coche", ent: "familia", name: "Coche sintético", value: 5000, original: 8000, monthly: 134.97, day: 2, asOf: 2026 * 12 + 8, account: "caixabank" };
const cargo = (id, date) => ({ id, date: date + "T10:00:00.000Z", amount: 134.97, category: "deudas", merchant: "Banco del coche", obName: "Banco del coche", ent: "caixabank", source: "ob", debtId: "coche" });

async function abreFicha(page, expenses) {
  await installFixtureClock(page, Date.parse("2026-12-08T12:00:00+01:00"));
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, {
    __seedOnce: true, bankTx: [], flows: [], oneoffs: [],
    settings: { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["caixabank"] },
    accounts: [{ id: "cx", ent: "caixabank", name: "Cuenta sintética", value: 2000, role: "diario", spendFrom: true }],
    budget: 1200, expenses, fixed: [], debts: [coche], goals: [], aportaciones: [], reservaLog: [],
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator('.v4-seg-btn[data-seg="deudas"]').click();
  await page.locator('[data-debt-id="coche"]').click();
  const ficha = page.getByTestId("plan-deuda-ficha");
  await expect(ficha).toBeVisible();
  return ficha;
}

test("dos meses cobrando el 9: propone cambiar el día y lo cambia", async ({ page }) => {
  const ficha = await abreFicha(page, [cargo("oct", "2026-10-09"), cargo("nov", "2026-11-09")]);
  const aviso = ficha.getByTestId("debt-dia-banco");
  await expect(aviso).toContainText("El banco cobra el día 9");
  await aviso.locator('[data-act="ficha-dia-banco"]').click();
  await expect(aviso).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => {
    for (const k of Object.keys(localStorage)) { try { const s = JSON.parse(localStorage.getItem(k)); const d = s && Array.isArray(s.debts) && s.debts.find((x) => x.id === "coche"); if (d) return d.day; } catch (e) {} }
    return null;
  })).toBe(9);
});

test("con un solo mes cobrando el 9 no propone nada", async ({ page }) => {
  const ficha = await abreFicha(page, [cargo("nov", "2026-11-09")]);
  await expect(ficha.getByTestId("ficha-saldo")).toBeVisible();
  await expect(ficha.getByTestId("debt-dia-banco")).toHaveCount(0);
});
