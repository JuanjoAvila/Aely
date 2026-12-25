import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, FIXTURE_NOW, installFixtureClock, gastosAbreGasto } from "./fixtures.mjs";

test.beforeEach(async ({ page }) => { await installFixtureClock(page); });

/* DIS-11 (15/11/2026): la ficha Modificar tenía dos mandos para lo mismo, el Gasto/Ingreso de
   arriba y la fila «Es un ingreso, no un gasto». Se queda el de arriba. TOCA DINERO (el signo del
   importe), así que lo que se guarda tiene que ser IDÉNTICO al de la fila vieja: el objeto
   esperado de abajo se sacó en la base fee8bfdab pulsando la fila, y salía igual por el mando. */

const hoy = new Date(FIXTURE_NOW);
const iso = (d) => new Date(hoy.getFullYear(), hoy.getMonth(), d, 12).toISOString();
const accounts = [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 6300, role: "diario", spendFrom: true }];
const settings = { autoPrices: false, theme: "green", expenseBanks: ["trade_republic"] };
const otro = { id: "e3", date: iso(hoy.getDate()), amount: 30, merchant: "Mercadona", category: "super", source: "macrodroid", ent: "trade_republic" };
const manual = { id: "e4", date: iso(hoy.getDate()), amount: 12.5, merchant: "Panadería", category: "super", source: "manual", ent: "trade_republic" };
// Lo que dejaba la fila vieja en la base fee8bfdab (volcado real del localStorage).
const ESPERADO_INGRESO = { id: "e4", date: manual.date, amount: -12.5, merchant: "Panadería", category: "ingreso", source: "manual", ent: "trade_republic", noCard: true };

const gastos = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3_exp") || "null") || JSON.parse(localStorage.getItem("micartera_v3")).expenses);

async function abreFicha(page) {
  await seedLoggedInDashboard(page, { accounts, settings, expenses: [otro, manual], budget: 1000 });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosAbreGasto(page, "Panadería");
  const sheet = page.locator(".v4-exp-sheet");
  await expect(sheet).toBeVisible();
  return sheet;
}

test("★ Gasto/Ingreso de arriba guarda lo mismo que la fila vieja, y la fila ya no está", async ({ page }) => {
  const sheet = await abreFicha(page);
  await expect(sheet.locator(".v4-ficha-ajuste").filter({ hasText: /ingreso/i })).toHaveCount(0);
  const seg = sheet.locator(".v4-ficha-seg .v4-seg-btn");
  await seg.nth(1).click();
  await expect(seg.nth(1)).toHaveClass(/\bon\b/);
  await sheet.locator(".v4-ficha-done").click();
  await expect(sheet).toHaveCount(0);
  // Desde la 4.26.365 consta además la hora de la corrección, que decide entre dos móviles.
  await expect.poll(async () => (await gastos(page)).find((e) => e.id === "e4")).toEqual({ ...ESPERADO_INGRESO, corregidoAt: expect.any(Number) });
  // Ninguna otra cifra guardada se mueve.
  expect((await gastos(page)).find((e) => e.id === "e3")).toEqual(otro);
});

test("★ volver a Gasto restaura el signo y la categoría, como hacía la fila", async ({ page }) => {
  const sheet = await abreFicha(page);
  const seg = sheet.locator(".v4-ficha-seg .v4-seg-btn");
  await seg.nth(1).click();
  await expect.poll(async () => (await gastos(page)).find((e) => e.id === "e4").amount).toBe(-12.5);
  await seg.nth(0).click();
  await expect.poll(async () => (await gastos(page)).find((e) => e.id === "e4").amount).toBe(12.5);
  const e4 = (await gastos(page)).find((e) => e.id === "e4");
  // Mismo saveEdit({income:false}) que la fila: categoría automática y noCard se conserva.
  expect(e4.category).not.toBe("ingreso");
  expect(e4.noCard).toBe(true);
  expect((await gastos(page)).find((e) => e.id === "e3")).toEqual(otro);
});

/* Lo que el banco trae como ingreso también se cambia (22/12/2026): su ficha no pintaba ninguna categoría
   y no había forma de decir «esto no cuenta». Importe, sentido y fila siguen siendo los del banco. */
test("★ un ingreso del banco se abre y se le cambia la categoría, y se puede volver atrás", async ({ page }) => {
  const delBanco = { id: "00000000-0000-4000-8000-000000000051", date: iso(hoy.getDate()), amount: -7.31, merchant: "Movimiento", obName: "Movimiento", category: "ingreso", source: "ob", ent: "trade_republic", status: "BOOK" };
  await seedLoggedInDashboard(page, { accounts, settings, expenses: [otro, delBanco], budget: 1000 });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosAbreGasto(page, "Movimiento");
  const sheet = page.locator(".v4-exp-sheet");
  await expect(sheet).toBeVisible();
  await expect(sheet.getByTestId("exp-cat-ingreso")).toBeVisible();
  const fila = async () => (await gastos(page)).find((e) => e.id === delBanco.id);
  await sheet.getByTestId("exp-cat-inversion").click();
  await expect.poll(async () => (await fila()).category).toBe("inversion");
  expect((await fila()).amount).toBe(-7.31);
  // Las demás, por «Todas ›», igual que en un gasto.
  await sheet.getByTestId("exp-cat-more").click();
  await page.getByTestId("expense-all-cat-traspaso").click();
  await expect.poll(async () => (await fila()).category).toBe("traspaso");
  await sheet.getByTestId("exp-cat-ingreso").click();
  await expect.poll(async () => (await fila()).category).toBe("ingreso");
  // El sentido sigue siendo del banco: el mando de arriba no lo cambia.
  await sheet.locator(".v4-ficha-seg .v4-seg-btn").nth(0).click();
  expect((await fila()).amount).toBe(-7.31);
  expect((await gastos(page)).find((e) => e.id === "e3")).toEqual(otro);
});
