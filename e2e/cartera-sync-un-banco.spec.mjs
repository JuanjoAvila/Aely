/* «TOCAR UN BANCO → SINCRONIZAR» LEE SOLO ESE BANCO (fallo 4 de la beta 4.26.277).
 *
 * En Cartera, la ficha de una cuenta tiene «Sincronizar ahora». Leía todos los bancos: más espera,
 * más lecturas PSD2 contra el cupo de cada banco y nada que ver con lo que se había tocado.
 * Ahora pide al servidor solo el suyo (`aspsps`), y la respuesta trae UN banco.
 *
 * Lo que este fichero ata:
 *  (a) la llamada a `bank-sync` lleva `aspsps` con SOLO ese banco;
 *  (b) lo guardado de los demás (extracto y cuentas) queda idéntico tras leer uno.
 * Con el cliente viejo fallan las dos: no había filtro, y una respuesta de un banco vaciaba el
 * extracto del resto.
 */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const bankTxOtros = [
  { ent: "revolut", id: "RV-1", date: "2026-11-28", amount: 12.5, merchant: "MERCADONA", note: "", card: true, status: "BOOK", acc: "ES22" },
  { ent: "caixabank", id: "CX-1", date: "2026-11-15", amount: 60, merchant: "ENDESA", note: "Recibo luz", card: false, status: "BOOK", acc: "ES33" },
];
const caixa = { key: "cx-1", ent: "caixabank", aspsp: "CaixaBank", iban: "ES33", name: "Cuenta corriente", value: 321.45, cur: "EUR" };

test.use({ viewport: { width: 375, height: 812 } });

test("★ la ficha de Sabadell sincroniza solo Sabadell y no toca lo de los demás", async ({ page }) => {
  await seedLoggedInDashboard(page, {
    accounts: [
      { id: "sb", ent: "sabadell", name: "Nómina", value: 198.56, role: "fijos", bankIban: "ES11" },
      { id: "rv", ent: "revolut", name: "Del día a día", value: 26.46, role: "diario", spendFrom: true, bankIban: "ES22" },
    ],
    obAccounts: [caixa], obLabels: {}, hasBankLink: true,
    bankTx: bankTxOtros,
    settings: { autoPrices: false, theme: "green", expenseBanks: ["revolut"] },
    __cloudRows: { bank_links: [
      { aspsp_name: "Banco Sabadell", aspsp_country: "ES", iban: "ES11", status: "active" },
      { aspsp_name: "Revolut", aspsp_country: "ES", iban: "ES22", status: "active" },
      { aspsp_name: "CaixaBank", aspsp_country: "ES", iban: "ES33", status: "active" },
    ] },
    __cloudFns: { "bank-sync": { data: { ok: true, links: [{
      aspsp: "Banco Sabadell", ok: true, accountPhases: 1,
      accounts: [{ uid: "sb1", iban: "ES11", ok: true, balanceOk: true, balances: [{ type: "ITAV", amount: "210.00", currency: "EUR" }],
        transactions: [{ ext_id: "SB-NEW", date: hoy(), amount: "4.20", merchant: "PANADERIA", status: "BOOK" }] }],
    }] }, error: null } },
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  await page.locator(".v4-card-list button.v4-mov").filter({ hasText: "Nómina" }).first().click();
  await page.evaluate(() => { window.__e2eInvokes = []; });
  await page.locator(".v4-account-action").filter({ hasText: /sincroniz|sync/i }).first().click();

  // (a) Una sola lectura y solo de Sabadell.
  await expect.poll(() => page.evaluate(() => (window.__e2eInvokes || []).filter((x) => x.name === "bank-sync").length), { timeout: 15_000 }).toBe(1);
  const body = await page.evaluate(() => window.__e2eInvokes.find((x) => x.name === "bank-sync").body);
  expect(body.aspsps).toEqual(["Banco Sabadell"]);

  // (b) Lo leído entra, y lo de los demás bancos sigue idéntico.
  const guardado = () => page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("micartera_v3") || "{}");
    return { tx: s.bankTx || [], ob: s.obAccounts || [] };
  });
  await expect.poll(async () => (await guardado()).tx.some((x) => x.id === "SB-NEW"), { timeout: 15_000 }).toBe(true);
  const g = await guardado();
  expect(g.tx.filter((x) => x.ent !== "sabadell")).toEqual(bankTxOtros);
  expect(g.ob).toEqual([caixa]);
});
