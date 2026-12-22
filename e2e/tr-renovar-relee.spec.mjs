import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard } from "./fixtures.mjs";

/* Renovar Trade Republic desde el aviso de caducidad (beta 4.26.277, 2/12/2026): conectaba bien pero
   pintaba un saldo que no era el suyo, y con «Sincronizar» salía el real al momento. El saldo de TR
   lo manda el puente nativo, y la vuelta del banco solo leía el banco. Ahora la vuelta relee también
   el puente de TR (y solo ese: ni MyInvestor ni IBKR dependen de la vuelta del banco). */
const SYNC_TR = { data: { ok: true, links: [{ aspsp: "Trade Republic", ok: true, accounts: [{ uid: "t1", ok: true, balances: [{ type: "ITAV", amount: "7000.00" }] }] }] }, error: null };

function puente() {
  window.__trSync = 0;
  window.Capacitor = {
    isNativePlatform: () => false,
    Plugins: {
      TradeRepublic: {
        status: async () => ({ connected: true }),
        sync: async () => { window.__trSync++; return { ok: true, cash: 8800, positions: [{ isin: "IE00E2E", name: "Fondo e2e", shares: 1, value: 100, cost: 90 }] }; },
      },
    },
  };
}

test("volver de renovar TR relee el puente: el saldo de la cuenta es el de TR, no el de la lectura del banco", async ({ page }) => {
  await page.addInitScript(puente);
  await page.addInitScript(() => {
    if (sessionStorage.getItem("_e2eMarca")) return;
    sessionStorage.setItem("_e2eMarca", "1");
    localStorage.setItem("mc_bk_pend", JSON.stringify({ u: "e2e-user", t: Date.now() }));
  });
  await seedLoggedInDashboard(page, {
    hasBankLink: true,
    __cloudRows: { bank_links: [{ id: "l1", aspsp_name: "Trade Republic", status: "active" }] },
    __cloudFns: { "bank-sync": SYNC_TR },
    settings: { autoPrices: false, theme: "green", brokersOn: ["trade_republic"] },
    accounts: [{ id: "tr", ent: "trade_republic", name: "Trade Republic", value: 7000 }],
    lastTrSync: Date.now() - 3600000,   // el puente manda porque leyó hace poco: solo entonces se relee
    investments: [{ id: "i1", ent: "trade_republic", name: "Fondo e2e", isin: "IE00E2E", shares: 1, value: 90, cost: 90, cur: "EUR" }],
  });
  await page.goto("/?bank=ok");
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await expect.poll(() => page.evaluate(() => (window.__e2eInvokes || []).filter((i) => i.name === "bank-sync").length)).toBe(1);
  await expect.poll(() => page.evaluate(() => window.__trSync)).toBe(1);
  const tr = () => page.evaluate(() => (JSON.parse(localStorage.getItem("micartera_v3") || "{}").accounts || []).find((a) => a.ent === "trade_republic"));
  await expect.poll(async () => (await tr()).value).toBe(8800);
  // Ni MyInvestor ni los brókers por conexión se leen por volver de un banco.
  expect(await page.evaluate(() => (window.__e2eInvokes || []).filter((i) => /myinvestor|broker-sync/.test(i.name)).length)).toBe(0);
});
