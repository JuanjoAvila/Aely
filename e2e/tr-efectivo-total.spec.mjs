import { test, expect } from "@playwright/test";
import { FIXTURE_NOW, seedLoggedInDashboard, installFixtureClock, dismissNews } from "./fixtures.mjs";

/* EL EFECTIVO DE TRADE REPUBLIC EN EL TOTAL (22/12/2026). Tocar su baldosa en Conectar bastaba para tirar el
   saldo de Open Banking, aunque el bróker no hubiera leído nunca (en iPhone y en la web no puede): contaba 0. Y
   si el bróker sí leía, el saldo del banco se quedaba al lado y sumaba dos veces. La regla y sus mutantes van
   en `tests/tr-open-banking.test.mjs`; aquí, lo que se ve al sincronizar. Todos los importes son inventados. */
const DIA = 86400000;
const SB = { id: "sb", ent: "sabadell", name: "Cuenta sintética", value: 500 };
const OB = [{ key: "t1", ent: "trade_republic", aspsp: "Trade Republic", name: "Cuenta sintética", value: 1000, cur: "EUR" }];
const LEE = (saldo) => ({ aspsp: "Trade Republic", ok: true, accountPhases: 1, transactions: [], count: 0,
  accounts: [{ uid: "t1", ok: true, balanceOk: true, balances: [{ type: "ITAV", amount: String(saldo), currency: "EUR" }], transactions: [], count: 0 }] });
const CADUCADO = { aspsp: "Trade Republic", ok: false, skipped: true, expired: true, balances: [], accounts: [] };
// La cuenta que dejó el bróker con 700 € hace `dias`; la app guarda la hora de su lectura en número.
const leidoHace = (dias) => ({ obAccounts: [], lastTrSync: FIXTURE_NOW - dias * DIA,
  accounts: [SB, { id: "tr", ent: "trade_republic", name: "Trade Republic", value: 700, saldoLeidoAt: new Date(FIXTURE_NOW - dias * DIA).toISOString() }] });

const total = (page) => page.locator(".page-live").getByTestId("inicio-net-current").locator(".v4-hero-amt");
const pestana = (page, id) => page.locator(`.botnav-tab[data-tour="${id}"]`);

async function abre(page, enlace, estado) {
  await page.route("**/*", (r) => (["127.0.0.1", "localhost"].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort()));
  await installFixtureClock(page);
  await seedLoggedInDashboard(page, {
    hasBankLink: true, accounts: [SB], obAccounts: OB,
    settings: { autoPrices: false, theme: "green", lang: "es", brokersOn: ["trade_republic"] },
    __cloudRows: { bank_links: [{ aspsp_name: "Trade Republic", status: enlace.ok ? "active" : "expired" }] },
    __cloudFns: { "bank-sync": { data: { ok: true, links: [enlace] }, error: null } },
    ...estado,
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}
// Pulsa «Sincronizar bancos» en Cartera y devuelve las filas del resultado; la Liquidez, la que se ve detrás.
async function sincroniza(page, liquidez) {
  await pestana(page, "cartera").click();
  await page.getByRole("button", { name: "Sincronizar bancos", exact: true }).click();
  const hoja = page.locator(".sync-report");
  await expect(hoja).toBeVisible();
  const filas = (await hoja.locator(".sync-report-row").allInnerTexts()).map((x) => x.replace(/\s+/g, " ").trim());
  await hoja.getByRole("button", { name: "Cerrar", exact: true }).click();
  await expect(hoja).toHaveCount(0);
  await expect(page.locator(".v4-legend-btn").first()).toHaveText(new RegExp("Liquidez " + liquidez));
  return filas;
}
async function enInicio(page, dicho) {
  await pestana(page, "inicio").click();
  await expect(total(page)).toHaveText(dicho);
}

for (const [donde, puente] of [["iPhone o web, sin el puente del bróker", false], ["Android con Trade Republic sin conectar", true]]) {
  test(`${donde}: tocar su baldosa no quita su efectivo del total`, async ({ page }) => {
    if (puente) await page.addInitScript(() => { window.MiCarteraTR = { status: async () => ({ connected: false }), sync: async () => ({ ok: false, softFail: true }) }; });
    await abre(page, LEE(1000), { settings: { autoPrices: false, theme: "green", lang: "es", brokersOn: [] } });
    await expect(total(page)).toHaveText("1.500,00 €");
    // La baldosa de verdad: en Conexiones, Conectar → Trade Republic, y atrás sin conectar nada.
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: { focus: null } })));
    const push = page.locator(".v4-banks-push");
    await expect(push).toHaveClass(/open/);
    await push.locator('[data-act="bk-conectar"]').click();
    await page.locator('.bk-pick [data-bk-tile="trade_republic"]').click();
    await expect(page.locator('.bk-ficha[data-bk-ficha="trade_republic"]')).toBeVisible();
    await expect(push.locator('.bk-row[data-broker="trade_republic"]')).toHaveCount(1);
    await page.goBack();
    await expect(page.locator(".bk-ficha")).toHaveCount(0);
    await page.goBack();
    await expect(push).toHaveCount(0);
    // Antes, 500: la fila decía «su saldo llega con el bróker» y no llegaba nunca.
    for (let vez = 0; vez < 2; vez++) expect(await sincroniza(page, "1.500 €")).toEqual(["✓ Trade Republic al día · 1.000,00 €"]);
    await enInicio(page, "1.500,00 €");
  });
}

/* Su captura del 24/12 con la 355: el banco tardó y no dio el saldo, el bróker sí, y salía «al día» y el aviso rojo a la vez. */
const SIN_SALDO = { ...LEE(0), accounts: [{ uid: "t1", ok: true, balanceOk: false, balanceError: "timeout", balances: [], transactions: [], count: 0 }] };
const ROJO = "! Trade Republic: no se ha podido actualizar algún saldo. Se conserva el anterior.";
for (const [que, lee, filas, liquidez] of [
  ["el bróker lo lee: sin aviso rojo, y se ve el recién leído", { ok: true, cash: 900, positions: [] }, ["✓ 📈 Trade Republic al día", "✓ Trade Republic al día · su saldo llega con el bróker"], "1.400 €"],
  ["el bróker tampoco: el aviso se queda", { ok: true, positions: [] }, [ROJO], "1.200 €"],
]) test(`el banco no da el saldo de Trade Republic y ${que}`, async ({ page }) => {
  await page.addInitScript((r) => { window.MiCarteraTR = { status: async () => ({ connected: true }), sync: async () => r }; }, lee);
  await abre(page, SIN_SALDO, leidoHace(1));
  const salen = await sincroniza(page, liquidez);
  for (const f of filas) expect(salen).toContain(f);
  expect(salen.includes(ROJO)).toBe(filas.includes(ROJO));
});

test("el bróker lee el mismo efectivo con el permiso del banco caducado: cuenta una vez", async ({ page }) => {
  await page.addInitScript(() => { window.MiCarteraTR = { status: async () => ({ connected: true }), sync: async () => ({ ok: true, cash: 1000, positions: [] }) }; });
  await abre(page, CADUCADO);
  await expect(total(page)).toHaveText("1.500,00 €");
  // Antes, 2.500: la cuenta del bróker y la del banco a la vez, hasta renovar el permiso.
  for (let vez = 0; vez < 2; vez++) await sincroniza(page, "1.500 €");
  await enInicio(page, "1.500,00 €");
});

test("el bróker leyó hace 12 días: manda su saldo, y el resultado dice de cuándo es", async ({ page }) => {
  await abre(page, LEE(1000), leidoHace(12));
  expect(await sincroniza(page, "1.200 €")).toEqual(["✓ Trade Republic: saldo del bróker, leído hace 12 días"]);
  await enInicio(page, "1.200,00 €");
});

test("el bróker no lee desde hace 60 días: el saldo vuelve a ser el del banco", async ({ page }) => {
  await abre(page, LEE(400), leidoHace(60));
  await expect(total(page)).toHaveText("1.200,00 €");
  expect(await sincroniza(page, "900 €")).toEqual(["✓ Trade Republic al día · 400,00 €"]);
  await enInicio(page, "900,00 €");
});

// El bróker puede contestar con las posiciones y sin el efectivo: eso no es una lectura de su saldo.
const sinEfectivo = (page) => page.addInitScript(() => { window.MiCarteraTR = { status: async () => ({ connected: true }), sync: async () => ({ ok: true, positions: [] }) }; });

test("el bróker lee sin efectivo: el saldo lo da el banco", async ({ page }) => {
  await sinEfectivo(page);
  await abre(page, LEE(1000), { obAccounts: [] });
  await expect(total(page)).toHaveText("500,00 €");
  // Antes, la segunda vez mandaba el bróker y el saldo nuevo del banco se tiraba.
  for (let vez = 0; vez < 2; vez++) expect(await sincroniza(page, "1.500 €")).toContain("✓ Trade Republic al día · 1.000,00 €");
  await enInicio(page, "1.500,00 €");
});

test("ni el bróker ni el banco dan el efectivo: se dice qué falta, no se cuenta 0", async ({ page }) => {
  await sinEfectivo(page);
  await abre(page, CADUCADO, { obAccounts: [] });
  await sincroniza(page, "500 €");
  await enInicio(page, "500,00 €");
  await expect(page.locator(".page-live").getByTestId("inicio-net-current")).toContainText("Falta el saldo de Trade Republic");
});

test("solo hay Trade Republic y nadie ha dado su efectivo: «—», no 0", async ({ page }) => {
  await sinEfectivo(page);
  await abre(page, CADUCADO, { accounts: [], obAccounts: [], lastTrSync: FIXTURE_NOW - DIA, lastTrCash: 0 });
  await enInicio(page, "—");
  await expect(page.locator(".page-live").getByTestId("inicio-net-current")).toContainText("Falta el saldo de Trade Republic");
});
