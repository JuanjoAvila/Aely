import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* Red del préstamo familiar que se devuelve con «Lo descuento» (#937, 10/12/2026). El caso real ya
   funciona y no se programa nada: se transfieren 160 € al mes y 40 € de un recibo de telefonía que
   paga quien devuelve son la parte de la otra persona, así que la deuda baja 200 €, la cuota del mes
   sale pagada con la transferencia y esos 40 € no se cuentan como telefonía propia. Si algo de esto
   se rompe, la deuda se apaga tarde o la telefonía sale inflada sin que nadie lo vea. Cifras y
   nombres de prueba. */
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const cuenta = [{ id: "bank", ent: "sabadell", role: "fijos", value: 3000 }];
const prestamo = { id: "fam", name: "Préstamo familiar", monthly: 160, amort: 200, value: 6000, account: "sabadell", day: 20, asOf: 2026 * 12 + 8 };
const telefonia = { id: "tel", name: "Telefonía", amount: 30, bankAmount: 70, freq: "mes", day: 20, account: "sabadell",
  reparto: [{ id: "pe_fam", n: "Familia", via: "debt", debtId: "fam", amt: 40 }] };
const transferencia = { id: "tr160", date: "2026-10-20", amount: 160, merchant: "Transferencia familiar", obName: "Transferencia familiar",
  category: "deudas", source: "ob", ent: "sabadell", status: "BOOK", debtId: "fam" };
const cargoTel = { id: "tel70", date: "2026-10-20", amount: 70, merchant: "Telefonía", obName: "Telefonía",
  category: "telefono", source: "ob", ent: "sabadell", status: "BOOK", reciboId: "tel" };

async function abre(page, debts) {
  test.info().annotations.push({ type: "own-clock" });
  await page.clock.install({ time: new Date("2026-10-21T12:00:00+02:00") });
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, { __seedOnce: true, lastBackup: "2026-10-21", bankTx: [], flows: [], oneoffs: [], settings, accounts: cuenta,
    fixed: [telefonia], debts: debts || [prestamo], expenses: [transferencia, cargoTel] });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}

test("160 transferidos + 40 descontados: la cuota sale pagada, baja 200 y la telefonía es solo la propia", async ({ page }) => {
  await abre(page);
  const plan = await page.evaluate(() => {
    const s = mcLoadRaw(mcStateKey()), d = s.debts[0], pm = planChargesMonth(s, 10, 2026, 21), filas = pm.paidBills.concat(pm.pendingBills);
    const deuda = filas.find((r) => r.id === "debt_fam"), tel = filas.find((r) => r.id === "fixed_tel");
    return { paid: deuda.paid, amount: deuda.amount, bankAmt: deuda.bankAmt, desc: deuda.descuento && deuda.descuento.amt,
      from: deuda.descuento && deuda.descuento.from, tel: tel.amount, telBanco: tel.plannedBankAmount,
      baja: Math.round((debtBalanceAfter(d, 1) - debtBalanceAfter(d, 2)) * 100) / 100 };
  });
  // Cuota pagada con la transferencia de 160: del banco sale 160 y la deuda cuenta 200.
  expect(plan).toMatchObject({ paid: true, amount: 200, bankAmt: 160, desc: 40, from: ["Telefonía"], baja: 200 });
  // De los 70 de telefonía solo 30 son gasto propio: los 40 van a la deuda. Cada euro cuenta una vez.
  expect(plan).toMatchObject({ tel: 30, telBanco: 70 });
  expect(plan.tel + plan.amount).toBe(70 + 160);

  await page.locator('.botnav-tab[data-tour="plan"]').click();
  const recibos = page.locator('div[data-seg="recibos"]');
  await expect(recibos.locator(".v4-charge.v4-paid").filter({ hasText: "Préstamo familiar" })).toHaveCount(1);
  await expect(recibos.locator(".v4-charge:not(.v4-paid)").filter({ hasText: "Préstamo familiar" })).toHaveCount(0);
  await page.locator(".v4-seg-btn").filter({ hasText: "Deudas" }).click();
  await expect(page.locator('[data-debt-id="fam"]').getByTestId("debt-descuento")).toHaveText("pagas 160,00 € + 40,00 € de Telefonía");
});

test("con el saldo a 0 la deuda queda pagada y deja de pedir cuota", async ({ page }) => {
  // 200 pendientes y una cuota ya pasada: con 200 por cuota se salda (con 160 seguiría viva).
  await abre(page, [Object.assign({}, prestamo, { value: 200, asOf: 2026 * 12 + 8 })]);
  const r = await page.evaluate(() => {
    const d = mcLoadRaw(mcStateKey()).debts[0];
    return { saldo: debtBalance(d), viva: debtActive(d), con160: debtBalanceAfter(Object.assign({}, d, { amort: undefined }), 1) };
  });
  expect(r).toEqual({ saldo: 0, viva: false, con160: 40 });
});
