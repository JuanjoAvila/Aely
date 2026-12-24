import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosRoot } from "../../../../e2e/fixtures.mjs";
/* PR 43 y 218 en la app de verdad (nube simulada). El «otro móvil» es un cambio directo en la nube.
   Montaje tomado de sin-red-al-volver.spec.mjs. */
const DUP = "00000000-0000-4000-8000-000000000901", MANO = "00000000-0000-4000-8000-000000000902";
const base = { date: "2026-09-25T12:00:00.000Z", category: "otros" };
const ESTADO = { budget: 1000, settings: { autoPrices: false, lang: "es", expenseBanks: ["bbva", "santander", "ing"] },
  accounts: [["tr", "bbva"], ["sb", "santander"], ["rv", "ing"]].map(([id, ent]) => ({ id, ent, name: "Cuenta " + id, value: 1000, role: "diario", spendFrom: id === "tr" })),
  debts: [{ id: "prestamo", name: "Prestamo", value: 3000, monthly: 200, months: 20, day: 5, account: "bbva" }],
  expenses: [{ ...base, id: DUP, merchant: "Cargo Ejemplo", amount: 230, source: "ob", ent: "bbva", possibleDup: true }, { ...base, id: MANO, merchant: "Apunte a mano", amount: 12, source: "manual", ent: "bbva" }],
  __seedOnce: true, __cloudPersist: true, _historyOwner: "e2e-user", goals: [], gemelos: [], bankTx: [], deleted: [], fixed: [], oneoffs: [], flows: [] };
async function abre(page) {
  await installFixtureClock(page); await seedLoggedInDashboard(page, structuredClone(ESTADO)); await page.goto("/");
  await page.locator(".botnav").waitFor(); await page.waitForFunction(() => !document.getElementById("mc-load")); await dismissNews(page);
  await page.evaluate(() => { window.__corte = false; for (const n of ["setExpenseBank", "setExpenseDup", "setExpenseDeuda", "pushState"]) { const o = cloud[n]; cloud[n] = function (...a) { return window.__corte ? Promise.reject(new Error("Failed to fetch")) : o.apply(cloud, a); }; } });
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect.poll(() => fuente(page, DUP)).toBe("ob:bbva#dup"); await expect.poll(() => fuente(page, MANO)).toBe("manual:bbva");
  await page.waitForTimeout(1000);
}
const fuente = (page, id) => page.evaluate((i) => (window.__e2eCloudRows.expenses.find((r) => r.id === i) || {}).source, id);
const otroMovil = (page, id, x) => page.evaluate(([i, v]) => { Object.assign(window.__e2eCloudRows.expenses.find((r) => r.id === i), v); }, [id, x]);
const ficha = (page, n) => gastosRoot(page).locator("button.v4-mov").filter({ hasText: n }).first().click();

test("control: «Son distintos» sin nadie más quita solo la marca", async ({ page }) => {
  await abre(page); await ficha(page, "Cargo Ejemplo"); await page.getByRole("button", { name: "Son distintos" }).click();
  await expect.poll(() => fuente(page, DUP)).toBe("ob:bbva");
});
test("con red: «Son distintos» en este móvil no borra la cuota que enlazó el otro", async ({ page }) => {
  await abre(page); await ficha(page, "Cargo Ejemplo");
  await otroMovil(page, DUP, { source: "ob:bbva~deuda.prestamo~mano", cat: "deudas" });
  await page.getByRole("button", { name: "Son distintos" }).click(); await page.waitForTimeout(2500);
  expect(await fuente(page, DUP)).toContain("~deuda.prestamo");
});
test("sin red: el banco elegido antes aquí no pisa el que el otro eligió después", async ({ page }) => {
  await abre(page); await page.evaluate(() => { window.__corte = true; });
  await ficha(page, "Apunte a mano"); await page.getByTestId("exp-bank").click();
  await page.getByRole("button", { name: "Santander", exact: true }).click();
  await expect.poll(() => page.evaluate((i) => (mcLoadRaw(mcStateKey()).expenses.find((e) => e.id === i) || {}).bancoPend, MANO)).toEqual({ ent: "santander" });
  await otroMovil(page, MANO, { source: "manual:ing" });
  await page.evaluate(() => { window.__corte = false; window.dispatchEvent(new Event("online")); document.dispatchEvent(new Event("visibilitychange")); });
  await page.waitForTimeout(4000);
  expect(await fuente(page, MANO)).toBe("manual:ing");
});
