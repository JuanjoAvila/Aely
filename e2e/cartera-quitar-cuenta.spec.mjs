/* «QUITAR ESTA CUENTA» EN CUALQUIER CUENTA CONECTADA (30/11/2026).
 *
 * En su móvil (4.26.269) el botón solo salía en Sabadell, la cuenta con rol. Las extra de Open
 * Banking (Caixa, una Revolut conjunta sin rol) enseñaban el aviso «el saldo lo trae el banco» y no
 * había forma de sacarlas. Y aunque se sacaran, `applyBankBalances` rehace `obAccounts` en cada sync:
 * sin una marca, la cuenta volvía sola.
 *
 * Lo que ata: la ficha de una extra (también caducada) ofrece quitarla y pide reconectar; quitarla la
 * saca de Cartera, NO toca sus movimientos (igual que en Sabadell) y deja la marca para el sync.
 */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

test.use({ viewport: { width: 375, height: 812 } });

const hace = (n) => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(12, 0, 0, 0); return d.toISOString(); };

test("una Revolut conjunta caducada, sin rol, se puede quitar y sus movimientos se quedan", async ({ page }) => {
  await seedLoggedInDashboard(page, {
    accounts: [{ id: "sb", ent: "sabadell", name: "Nómina", value: 900, role: "fijos", bankIban: "ES00" }],
    obAccounts: [{ key: "rv-joint", ent: "revolut", aspsp: "Revolut", iban: "LT01", name: "JUAN & GISELA", value: 40, cur: "EUR",
      stale: true, staleKind: "expired" }],
    expenses: [{ id: "x1", date: hace(3), merchant: "Bizum conjunta", amount: -100, category: "ingreso", source: "ob", ent: "revolut", obAcc: "LT01" }],
    obLabels: {}, hasBankLink: true,
    settings: { autoPrices: false, theme: "green", expenseBanks: [] },
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  const fila = page.locator('button.v4-mov[data-ob-key="rv-joint"]');
  await expect(fila).toBeVisible();
  await fila.click();
  const ficha = page.locator(".v4-sheet");
  await expect(ficha).toBeVisible();

  // Caducada: la ficha lo dice y el botón pide volver a dar permiso, no un sync que no la arregla.
  await expect(ficha.locator(".v4-account-stale")).toBeVisible();
  await expect(ficha.getByRole("button", { name: /Reconectar|Reconnect|Reconnectar/i })).toBeVisible();

  const quitar = ficha.locator(".v4-ficha-quitar");
  await expect(quitar).toBeVisible();
  await expect(quitar).toContainText(/Quitar esta cuenta|Remove this account|Treure aquest compte/i);
  await quitar.click();
  await ficha.locator(".v4-ficha-quitar").filter({ hasText: /Sí, quitar|Yes, remove|Sí, treu/i }).click();

  await expect(fila).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("micartera_v3") || "{}");
    const exp = JSON.parse(localStorage.getItem("micartera_v3_exp") || "null") || s.expenses || [];
    return {
      ob: (s.obAccounts || []).length,
      oculta: ((s.settings || {}).obHidden || []).some((h) => h.key === "rv-joint" && h.iban === "LT01"),
      movs: exp.filter((e) => e.id === "x1").length,
      sabadell: (s.accounts || []).filter((a) => a.id === "sb").length,
    };
  })).toEqual({ ob: 0, oculta: true, movs: 1, sabadell: 1 });
});
