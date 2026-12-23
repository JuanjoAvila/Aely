import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* El recibo del 30 que el banco pasa el 2 es el de noviembre (#1162): Recibos daba diciembre por pagado y «¿Te
   llega?» dejaba de esperar su cargo. Un cargo, un recibo, y el saldo no se mueve. Datos inventados. */
const G = "GIMNASIO SINTETICO";
const cargo = (id, date, merchant = G, amount = 50) => ({ id, extId: "b-" + id, ent: "sabadell", date: date + "T12:00:00.000Z", amount, merchant, obName: merchant, source: "ob", status: "BOOK", category: "deporte" });

async function abre(page, hoy, mas) {
  test.info().annotations.push({ type: "own-clock" });
  await page.setViewportSize({ width: 412, height: 915 });
  await page.clock.install({ time: new Date(hoy + "T12:00:00+01:00") });
  await page.route("**/*", (x) => new URL(x.request().url()).hostname === "127.0.0.1" ? x.continue() : x.abort());
  await seedLoggedInDashboard(page, Object.assign({ __seedOnce: true, lastBackup: hoy, _dynBalAnchored: true,
    accounts: [{ id: "s", ent: "sabadell", name: "Cuenta Sintética", role: "fijos", value: 1500 }],
    fixed: [{ id: "gim", name: G, amount: 50, freq: "mes", day: 30, account: "sabadell", category: "deporte" }],
    debts: [], oneoffs: [], flows: [], bankTx: [], investments: [], assets: [],
    settings: { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] } }, mas));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}
async function recibos(page) {
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  const r = page.locator('.page-live .v4-screen > [data-seg="recibos"]');
  await expect(r.getByTestId("plan-llega")).toBeVisible();
  return r;
}

test("cobrado el 2: diciembre sigue pendiente, y «¿Te llega?» espera solo ese", async ({ page }) => {
  await abre(page, "2026-12-08", { expenses: [cargo("oct", "2026-10-30"), cargo("nov", "2026-12-02"), cargo("compra", "2026-12-03", "Compra de control", 20)] });
  const r = await recibos(page);
  await expect(r.getByTestId("plan-summary").locator(".pr6-big")).toHaveText("50,00 €");
  await expect(r.locator('.pr6-prow[data-recibo="fixed_gim"]')).toHaveCount(0);
  await r.getByTestId("plan-llega").click();
  const banco = page.getByTestId("llega-sheet").locator('[data-testid="llega-banco"][data-bank="sabadell"]');
  await expect(banco).toContainText("Recibos que faltan− 50,00 €");
  await expect(banco).not.toContainText("Recibos de noviembre");
  // Un cargo paga un mes: noviembre sí, diciembre no.
  expect(await page.evaluate(() => {
    const s = mcLoadRaw(mcStateKey()), f = s.fixed[0];
    return [fixedPaymentState(s, f, 2026, 11, 30).paid, fixedPaymentState(s, f, 2026, 12, 8).paid];
  })).toEqual([true, false]);
});

test("cobrado el 2: en Gastos va con los recibos y no suma", async ({ page }) => {
  await abre(page, "2026-12-08", { budget: 800, accounts: [{ id: "s", ent: "sabadell", name: "Cuenta Sintética", role: "ambos", spendFrom: true, value: 1500 }],
    expenses: [cargo("oct", "2026-10-30"), cargo("nov", "2026-12-02"), cargo("compra", "2026-12-03", "Compra de control", 20)] });
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  const fila = page.locator(".v4-gastos-list-body .v4-mov").filter({ hasText: "Recibo: " + G });
  await expect(fila).toHaveCount(2);
  await expect(fila.first()).toHaveClass(/v4-mov-skip/);
  expect(await page.evaluate(() => monthBudgetStats(mcLoadRaw(mcStateKey()), Date.now()).spent)).toBe(20);
});

test("día 2 sin cobrar: «¿Te llega?» sigue esperando el de noviembre", async ({ page }) => {
  await abre(page, "2026-12-02", { expenses: [cargo("oct", "2026-10-30")], obBalAt: { "Banco Sabadell": "2026-12-01T08:00:00.000Z" },
    accounts: [{ id: "s", ent: "sabadell", name: "Cuenta Sintética", role: "fijos", value: 1500, bankIban: "ES00SINT" }] });
  const r = await recibos(page);
  await r.getByTestId("plan-llega").click();
  const banco = page.getByTestId("llega-sheet").locator('[data-testid="llega-banco"][data-bank="sabadell"]');
  await expect(banco).toContainText("Tienes hoy1.500,00 €");
  await expect(banco).toContainText("Recibos que faltan− 50,00 €");
  await expect(banco).toContainText("Recibos de noviembre− 50,00 €");
  await expect(banco.getByTestId("llega-cifra")).toContainText("1.400,00 €");
});

test("el del día 1 cobrado el 30: diciembre, pagado con su fecha", async ({ page }) => {
  await abre(page, "2026-12-08", { fixed: [{ id: "gim", name: G, amount: 50, freq: "mes", day: 1, account: "sabadell", category: "deporte" }],
    expenses: [cargo("nov", "2026-11-01"), cargo("dic", "2026-11-30")] });
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  const r = page.locator('.page-live .v4-screen > [data-seg="recibos"]');
  await r.getByTestId("plan-paid").locator(".pr6-paid-h").click();
  await expect(r.locator('.pr6-prow[data-recibo="fixed_gim"] .sub')).toContainText(/30 nov/i);
  expect(await page.evaluate(() => { const s = mcLoadRaw(mcStateKey()); return fixedPaymentState(s, s.fixed[0], 2026, 11, 30).paid; })).toBe(true);
});
