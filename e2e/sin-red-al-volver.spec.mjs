import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosRoot } from "./fixtures.mjs";

/* LO HECHO SIN RED LLEGA A LA NUBE AL VOLVER (14/12/2026). El apunte y la meta se reintentaban; la cuota de
   una deuda, el banco de un apunte a mano y el borrado se intentaban una vez y se perdían, también al
   reabrir. Se corta en la puerta de `cloud`, como un POST que no sale. */
const ID = { cuota: "00000000-0000-4000-8000-000000000801", mano: "00000000-0000-4000-8000-000000000802", cafe: "00000000-0000-4000-8000-000000000803" };
const fila = (id, merchant, amount, extra) => ({ id, date: "2026-09-25T12:00:00.000Z", amount, category: "otros", merchant, source: "ob", ent: "trade_republic", ...extra });
const ESTADO = {
  budget: 1000, settings: { autoPrices: false, lang: "es", expenseBanks: ["trade_republic"] },
  accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "diario", spendFrom: true }, { id: "sb", ent: "sabadell", name: "Cuenta", value: 500, role: "diario", spendFrom: true }],
  debts: [{ id: "coche", name: "Coche", value: 3000, monthly: 200, months: 20, day: 5, account: "tr" }],
  expenses: [fila(ID.cuota, "Cargo Ejemplo", 150), fila(ID.mano, "Apunte a mano", 12, { source: "manual" }), fila(ID.cafe, "Cafe Ejemplo", 3)],
  __seedOnce: true, __cloudPersist: true, _historyOwner: "e2e-user",
  goals: [], gemelos: [], bankTx: [], deleted: [], fixed: [], oneoffs: [], flows: [] };
const PUERTAS = { cuota: "setExpenseDeuda", banco: "setExpenseBank", borrado: "deleteExpense" };

async function entra(page) {
  await page.locator(".botnav").waitFor();
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.evaluate((puertas) => {
    window.__corte = false; window.__subidas = [];
    puertas.concat("addExpense", "addExpensesBatch", "pushState").forEach((n) => {
      const o = cloud[n];
      cloud[n] = function (x, ...a) {
        if (window.__corte) return Promise.reject(new Error("Failed to fetch"));
        window.__subidas.push(n);
        return o.call(cloud, x, ...a);
      };
    });
  }, Object.values(PUERTAS));
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await page.waitForTimeout(1200);
}
async function abre(page) {
  await installFixtureClock(page);
  await seedLoggedInDashboard(page, structuredClone(ESTADO));
  await page.goto("/");
  await entra(page);
}
const corta = (page, v) => page.evaluate((x) => { window.__corte = x; }, v);
const vuelve = (page) => page.evaluate(() => { window.__corte = false; window.dispatchEvent(new Event("online")); document.dispatchEvent(new Event("visibilitychange")); });
const nube = (page) => page.evaluate(() => Object.fromEntries(window.__e2eCloudRows.expenses.map((r) => [r.id, r.cat + " " + r.source])));
const local = (page) => page.evaluate(() => { const s = mcLoadRaw(mcStateKey()); return { cola: (s.borradosPend || []).length, ids: s.expenses.map((e) => e.id).sort(), pend: s.expenses.filter((e) => e.cuotaPend || e.bancoPend).length }; });
const abreFicha = (page, n) => gastosRoot(page).locator("button.v4-mov").filter({ hasText: n }).first().click();
const HAZ = {
  async cuota(page) { await abreFicha(page, "Cargo Ejemplo"); await page.getByTestId("exp-debt").click(); await page.getByTestId("exp-cuota-de").getByRole("button", { name: /Coche/ }).click(); },
  async banco(page) { await abreFicha(page, "Apunte a mano"); await page.getByTestId("exp-bank").click(); await page.getByTestId("exp-bank-list").locator("button").filter({ has: page.locator('[alt*="Sabadell"],[title*="Sabadell"]') }).or(page.getByTestId("exp-bank-list").getByRole("button", { name: /Sabadell/ })).first().click(); },
  async borrado(page) { await abreFicha(page, "Cafe Ejemplo"); await page.locator(".v4-ficha-del").click(); await page.locator(".askback .btn-primary").click(); },
};
const LLEGA = {
  cuota: (n) => /^deudas .*~deuda\.coche/.test(n[ID.cuota] || ""),
  banco: (n) => /manual:sabadell/.test(n[ID.mano] || ""),
  borrado: (n) => !(ID.cafe in n),
};

for (const que of Object.keys(HAZ)) {
  test("sin red, " + que + ": al volver la conexión llega a la nube una sola vez", async ({ page }) => {
    await abre(page);
    await corta(page, true);
    await HAZ[que](page);
    await page.waitForTimeout(800);
    expect(LLEGA[que](await nube(page)), "sin red no ha podido llegar").toBe(false);
    await vuelve(page);
    await expect.poll(async () => LLEGA[que](await nube(page)), { timeout: 8000 }).toBe(true);
    await expect.poll(async () => { const l = await local(page); return l.cola + l.pend; }, { timeout: 8000 }).toBe(0);
    await vuelve(page);
    await page.waitForTimeout(1500);
    expect((await page.evaluate(() => window.__subidas)).filter((n) => n === PUERTAS[que])).toHaveLength(1);
    expect((await nube(page))[ID.cafe] === undefined).toBe(que === "borrado");
  });

  test("sin red, " + que + ": si se cierra la app, llega al reabrirla con conexión", async ({ page }) => {
    await abre(page);
    await corta(page, true);
    await HAZ[que](page);
    await page.waitForTimeout(1500);
    await page.reload();
    await page.locator(".botnav").waitFor();
    await expect.poll(async () => LLEGA[que](await nube(page)), { timeout: 12000 }).toBe(true);
    await expect.poll(async () => { const l = await local(page); return l.cola + l.pend; }, { timeout: 8000 }).toBe(0);
  });
}

test("sin red, borrar y deshacer: al volver no se borra ni se duplica", async ({ page }) => {
  await abre(page);
  await corta(page, true);
  await HAZ.borrado(page);
  await page.getByRole("button", { name: "Deshacer" }).click();
  await page.waitForTimeout(800);
  expect((await local(page)).cola).toBe(0);
  await vuelve(page);
  await page.waitForTimeout(2500);
  expect(Object.keys(await nube(page)).sort()).toEqual(Object.values(ID).sort());
  expect((await local(page)).ids).toEqual(Object.values(ID).sort());
});

test("la cola de borrados no viaja en el estado de la nube", async ({ page }) => {
  await abre(page);
  await page.evaluate(() => { const o = cloud.deleteExpense; cloud.deleteExpense = () => Promise.reject(new Error("Failed to fetch")); window.__o = o; });
  await HAZ.borrado(page);
  await expect.poll(async () => (await local(page)).cola).toBe(1);
  await page.waitForTimeout(3000);
  expect(await page.evaluate(() => JSON.stringify(window.__e2eCloudRows.app_state || []).includes("borradosPend"))).toBe(false);
});
