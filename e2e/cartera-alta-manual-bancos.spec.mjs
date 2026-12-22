/* «AL AÑADIR BANCO MANUAL NO SALEN TODOS» (#1128).
 *
 * El selector del alta manual solo tenía Abanca…Openbank: los bancos que ya tenía (CaixaBank y los
 * suyos) desaparecían sin decir nada, y bancos de aquí tan comunes como Ibercaja no existían. Parecía
 * que la lista estaba rota.
 *
 * Lo que ata: el banco que ya tiene sigue en la lista, en gris y diciendo por qué (una sola cuenta
 * por banco sigue siendo la regla), y salen los bancos que faltaban.
 */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

test.use({ viewport: { width: 390, height: 844 } });

test("el alta manual enseña todos los bancos y marca los que ya tiene", async ({ page }) => {
  await seedLoggedInDashboard(page, {
    accounts: [
      { id: "cx", ent: "caixabank", name: "CaixaBank", value: 900, role: "ambos", spendFrom: true },
      { id: "sa", ent: "santander", name: "Santander", value: 100, role: "fijos" },
    ],
    obAccounts: [{ key: "sb-1", ent: "sabadell", aspsp: "Banco de Sabadell", iban: "ES01", name: "Sabadell", value: 40, cur: "EUR" }],
    settings: { autoPrices: false, theme: "green", expenseBanks: [] },
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  const abrir = page.locator('[data-testid="account-add-manual"]:visible');
  await expect(abrir).toBeVisible();
  await abrir.click();
  const hoja = page.getByTestId("manual-account");
  const sel = hoja.getByRole("combobox");
  await expect(sel).toHaveValue("");

  for (const k of ["caixabank", "santander", "sabadell"]) {
    // `toBeDisabled` no mira el `disabled` de un <option>; la pseudoclase sí.
    const op = sel.locator('option[value="' + k + '"]:disabled');
    await expect(op).toHaveCount(1);
    await expect(op).toContainText(/ya la tienes|already added|ja la tens/i);
  }
  for (const k of ["ibercaja", "unicaja", "bbva", "ing", "kutxabank", "abanca", "revolut", "caja_rural", "laboral_kutxa", "cajasur", "deutsche_bank", "targobank"]) {
    await expect(sel.locator('option[value="' + k + '"]:not(:disabled)')).toHaveCount(1);
  }
  // Orden alfabético también con los que ya tiene: CaixaBank va entre BBVA y Cajamar, donde lo busca.
  const orden = await sel.locator("option[value]:not([value=''])").evaluateAll((os) => os.map((o) => o.value));
  expect(orden.indexOf("caixabank")).toBeGreaterThan(orden.indexOf("bbva"));
  expect(orden.indexOf("caixabank")).toBeLessThan(orden.indexOf("cajamar"));

  await sel.selectOption("ibercaja");
  await hoja.locator('input[inputmode="decimal"]').fill("250");
  await hoja.locator('[data-act="manual-save"]').click();
  await expect(hoja).toHaveCount(0);
  const ents = await page.evaluate(() => (JSON.parse(localStorage.getItem("micartera_v3")).accounts || []).map((a) => a.ent + ":" + a.value));
  expect(ents).toContain("ibercaja:250");
});
