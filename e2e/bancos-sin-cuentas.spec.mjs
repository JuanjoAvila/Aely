import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* Su captura del 1/12/2026: quitó en Cartera las cuentas de CaixaBank y Revolut y en Mis bancos
 * seguían como bancos activos con «—». La conexión con el banco sigue viva (bank_links), pero
 * sin cuentas en Cartera va aparte, con «Quitar conexión» (que pregunta antes). Y la tarjeta
 * «¿Cuadran tus recibos con el banco?» ya no está. */
const hace = (h) => new Date(Date.now() - h * 3600000).toISOString();
const en = (d) => new Date(Date.now() + d * 86400000).toISOString();
const LINKS = [
  { aspsp_name: "Revolut", aspsp_country: "ES", status: "active", valid_until: en(80), last_sync: hace(4), accounts: [{ uid: "rv-1", iban: "LT01" }, { uid: "rv-2", iban: "LT02" }] },
  { aspsp_name: "CaixaBank", aspsp_country: "ES", status: "active", valid_until: en(12), last_sync: hace(4), accounts: [{ uid: "cx-1", iban: "ES21" }] },
  { aspsp_name: "Banco de Sabadell", aspsp_country: "ES", status: "active", valid_until: en(10), last_sync: hace(4), accounts: [{ uid: "sb-1", iban: "ES08" }] },
];

test("Mis bancos: Caixa y Revolut sin cuentas en Cartera van aparte, y sin la tarjeta de conciliación", async ({ page }) => {
  await seedLoggedInDashboard(page, {
    __cloudRows: { bank_links: LINKS }, __cloudFns: { "bank-aspsps": { data: { ok: true, aspsps: [] }, error: null } },
    hasBankLink: true, obAccounts: [],
    accounts: [{ id: "a1", ent: "sabadell", name: "Nómina", value: 3626.11, cur: "EUR", bankIban: "ES08", bankUid: "sb-1" }],
    bankTx: [{ id: "tx1", ent: "sabadell", date: new Date().toISOString().slice(0, 8) + "05", amount: 50, merchant: "ENDESA" }],
    settings: { autoPrices: false, obHidden: [
      { key: "rv-1", iban: "LT01", ent: "revolut" }, { key: "rv-2", iban: "LT02", ent: "revolut" }, { key: "cx-1", iban: "ES21", ent: "caixabank" },
    ] },
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: { focus: null } })));
  const push = page.locator(".v4-banks-push");
  await expect(push).toHaveClass(/open/, { timeout: 10_000 });
  const activos = push.locator(".bk-list:not([data-bk-list]):not([data-bk-huerfano])");
  await expect(activos.locator('.bk-row[data-aspsp="Banco de Sabadell"]')).toHaveCount(1);
  await expect(activos.locator('.bk-row[data-aspsp="CaixaBank"], .bk-row[data-aspsp="Revolut"]')).toHaveCount(0);
  const huerf = push.locator("[data-bk-huerfano]");
  await expect(huerf.locator(".bk-row")).toHaveCount(2);
  await expect(push).toContainText("Sin cuentas en Cartera");
  await expect(push.locator("[data-bank-reconcile]")).toHaveCount(0);
  await expect(push).not.toContainText("¿Cuadran tus recibos con el banco?");
  if (process.env.MC_SHOT) { await page.waitForTimeout(800); await page.screenshot({ path: process.env.MC_SHOT, fullPage: true }); }
  // «Quitar conexión» pregunta antes (el mismo remove de la ficha): no se desconecta a ciegas.
  await huerf.locator('.bk-row[data-aspsp="CaixaBank"] [data-act="bk-quitar-conexion"]').click();
  await expect(page.getByText(/Quitar CaixaBank/).first()).toBeVisible({ timeout: 5_000 });
});

/* Su captura del 2/12/2026: Sabadell 3.626,11 € en Mis bancos y 753,67 € en Cartera. Mis bancos
 * sumaba la BASE del anclaje (saldo leído − neto del mes), no el saldo que pinta Cartera. Aquí el
 * neto del mes es un pago puntual de 2.872,44 € del día 1: los dos sitios tienen que decir 753,67. */
test("Mis bancos y Cartera dan el mismo saldo para la misma cuenta", async ({ page }) => {
  const hoy = new Date();
  await seedLoggedInDashboard(page, {
    __cloudRows: { bank_links: [LINKS[2]] }, __cloudFns: { "bank-aspsps": { data: { ok: true, aspsps: [] }, error: null } },
    hasBankLink: true, obAccounts: [],
    accounts: [{ id: "a1", ent: "sabadell", name: "Cuenta corriente", role: "fijos", value: 3626.11, cur: "EUR", bankIban: "ES08", bankUid: "sb-1",
      anclaReglas: { r: 240, v: 3626.11, t: null } }],
    // Base ya anclada por un sync: sin estas marcas el arranque toma `value` como el saldo de hoy.
    _dynBalAnchored: true, _netoUnaCuenta: true,
    oneoffs: [{ id: "o1", name: "Pago", amount: 2872.44, account: "sabadell", year: hoy.getFullYear(), month: hoy.getMonth() + 1, day: 1 }],
    settings: { autoPrices: false },
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  await expect(page.locator('button.v4-mov[data-account-id="a1"] .am').first()).toContainText("753,67");
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: { focus: null } })));
  const push = page.locator(".v4-banks-push");
  await expect(push).toHaveClass(/open/, { timeout: 10_000 });
  await expect(push.locator('.bk-row[data-aspsp="Banco de Sabadell"] .bk-am')).toContainText("753,67");
});
