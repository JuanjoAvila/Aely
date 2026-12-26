import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, FIXTURE_NOW, installFixtureClock, padTeclea } from "./fixtures.mjs";

/* El teclado contaba enteros y decimales juntos y un saldo de seis cifras perdía el último céntimo sin avisar
   (26/12/2026): escribir 176.328,11 guardaba 176.328,10. Importes inventados. A 360 de ancho cabe el máximo. */
test.use({ viewport: { width: 360, height: 780 }, hasTouch: true });
test.beforeEach(async ({ page }) => { await installFixtureClock(page); });

const now = new Date(FIXTURE_NOW), mes = now.getUTCFullYear() * 12 + now.getUTCMonth();
const deuda = { id: "h", name: "Hipoteca inventada", value: 150000, original: 200000, monthly: 700, asOf: mes, day: 1, apr: 3, account: "sabadell" };

async function abre(page, extra) {
  await seedLoggedInDashboard(page, { __seedOnce: true, debts: [deuda], expenses: [], ...extra });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}
// Ni se sale de la pantalla ni se corta dentro de su caja, y va en una línea. En Apuntar la letra encoge con una
// transición de 0,3 s: se espera a que asiente y se mira el tamaño final.
async function cabe(loc) {
  await expect(async () => {
    const m = await loc.evaluate((n) => { const r = document.createRange(); r.selectNodeContents(n); const c = r.getBoundingClientRect(), s = getComputedStyle(n);
      return { quieto: n.getAnimations().length === 0, izq: c.left, der: c.right, alto: c.height, linea: parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.5, corta: n.scrollWidth - n.clientWidth, ancho: innerWidth, letra: s.fontSize }; });
    const d = JSON.stringify(m);
    expect(m.quieto, d).toBe(true);
    expect(m.izq, d).toBeGreaterThanOrEqual(0);
    expect(m.der, d).toBeLessThanOrEqual(m.ancho);
    expect(m.corta, d).toBeLessThanOrEqual(1);
    expect(m.alto, d).toBeLessThan(m.linea * 1.6);
  }).toPass({ timeout: 5_000 });
}
async function editar(page) {
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator(".v4-seg-btn").filter({ hasText: /Deudas/ }).click();
  await page.locator('[data-debt-id="h"]').click();
  await page.locator('[data-act="ficha-editar"]').click();
  const hoja = page.getByRole("dialog", { name: "Editar deuda", exact: true });
  await expect(hoja).toBeVisible();
  return hoja;
}

test("el saldo de una hipoteca se escribe con sus céntimos y se guarda igual", async ({ page }) => {
  await abre(page);
  const hoja = await editar(page), saldo = hoja.locator('[data-debt-field="balance"]');
  await saldo.click();
  await padTeclea(hoja, "176328,11");
  await expect(saldo).toHaveText("176.328,11 €");
  await cabe(saldo);
  await hoja.getByRole("button", { name: "Guardar cambios", exact: true }).click();
  await expect(hoja).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3")).debts[0].value)).toBe(176328.11);
});
for (const talla of ["normal", "huge"]) for (const [teclas, texto] of [["1234567,89", "1.234.567,89 €"], ["176328,11", "176.328,11 €"]]) test("cabe a 360: deuda, " + texto + ", " + talla, async ({ page }) => {
  await abre(page, { settings: { autoPrices: false, lang: "es", expenseBanks: ["sabadell"], textSize: talla } });
  const hoja = await editar(page), saldo = hoja.locator('[data-debt-field="balance"]');
  await saldo.click();
  await padTeclea(hoja, teclas);
  await expect(saldo).toHaveText(texto);
  await cabe(saldo);
});
for (const talla of ["normal", "huge"]) test("el importe más largo cabe a 360: Apuntar, " + talla, async ({ page }) => {
  await abre(page, { settings: { autoPrices: false, lang: "es", expenseBanks: ["sabadell"], textSize: talla } });
  await page.locator(".botnav-fab").click();
  const hoja = page.locator(".v4-sheet");
  await expect(hoja).toBeVisible();
  await page.waitForTimeout(450);
  await padTeclea(hoja, "1234567,89");
  const imp = hoja.locator(".v4-apuntar-amt");
  await expect(imp).toContainText("1234567,89");
  await cabe(imp);
});
