import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, installFixtureClock, dismissNews } from "./fixtures.mjs";

/* Las dos caídas de la 4.26.272 con datos reales (QA del 1/12/2026), reproducidas con datos
   SINTÉTICOS. Ninguna depende de un importe raro: son formas de estado normales que una medida o
   una fecha no aguantaban, y la app entera caía a «Algo se ha torcido». */

test.beforeEach(async ({ page }) => { await installFixtureClock(page); });

const mov = (id, day, amount, category) => ({ id, date: day + "T10:00:00", amount, category, merchant: "Comercio " + id, source: "manual" });

/* Seis categorías usadas en los últimos 90 días (Apuntar puede pintar dos filas) y la letra
   «Pequeña» (`zoom` del body < 1). A 393×727 (Pixel 5) la hoja tenía a una fila 62 px de sobra y la
   fila medida sin deshacer el zoom daba 60: subía a dos, desbordaba por 3 px, bajaba a una… en un
   `useLayoutEffect` síncrono → React #185 al pulsar «+». */
function apuntarConDosFilas() {
  const exps = [];
  [["bares", 6], ["otros", 5], ["super", 4], ["recibos", 3], ["ia", 3], ["compras", 2]].forEach(([c, n]) => {
    for (let i = 0; i < n; i++) exps.push(mov(c + i, "2026-09-" + String(10 + i).padStart(2, "0"), 10, c));
  });
  return { expenses: exps, settings: { autoPrices: false, theme: "green", textSize: "small" } };
}

const sinCaida = async (page, errores) => {
  await expect(page.getByText(/Algo se ha torcido/)).toHaveCount(0);
  expect(errores.filter((e) => /#185|Maximum update depth|Invalid time value/.test(e))).toEqual([]);
};
const escucha = (page) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(String(e.message)));
  page.on("console", (m) => { if (m.type() === "error") errores.push(m.text()); });
  return errores;
};

test("Apuntar (+) con letra pequeña y seis categorías no entra en bucle", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 727 });
  const errores = escucha(page);
  await seedLoggedInDashboard(page, apuntarConDosFilas());
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator(".botnav-fab").click();
  const sheet = page.locator(".v4-sheet");
  await expect(sheet).toBeVisible();
  await page.waitForTimeout(900);
  await sinCaida(page, errores);
  // Las filas que se pintan son enteras y no desbordan la hoja.
  const n = await sheet.locator(".v4-ficha-cats .v4-ficha-cat").count();
  expect([3, 6]).toContain(n);
  await expect(page.locator(".botnav")).toBeVisible();
});

/* Una deuda saldada y archivada que conserva «Restar del presupuesto»: con el periodo «Todo» la
   ventana empieza en −Infinity y el motor del reparto intentaba sacar un mes de Madrid de ahí
   (`madridYmdParts(NaN)` → RangeError «Invalid time value»). */
test("Gastos → Filtros → Todo con una deuda archivada que restaba del presupuesto", async ({ page }) => {
  const errores = escucha(page);
  await seedLoggedInDashboard(page, {
    debts: [{ id: "d-vieja", name: "Préstamo viejo", emoji: "🏦", balance: 0, initial: 1200, monthly: 100, day: 5,
      restarPres: true, settledAt: "2026-08-05", archivedAt: "2026-08-10" }],
    expenses: [mov("g1", "2026-09-20", 12.5, "super"), mov("g2", "2026-07-02", 30, "bares")],
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await page.getByTestId("gastos-filtros").first().click();
  await page.locator('.v4-gastos-filter-sheet [data-periodo="all"]').click();
  await page.waitForTimeout(500);
  await sinCaida(page, errores);
});
