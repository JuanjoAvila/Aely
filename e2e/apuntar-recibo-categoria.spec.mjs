import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, padTeclea, gastosCifra } from "./fixtures.mjs";

/* Apuntar un recibo SUYO por la hoja, como una persona, sin tocar la categoría (23/12/2026): quedaba «Súper» y contaba en
   Recibos y otra vez en Gastos. Las pruebas de antes daban la categoría ya puesta y no lo vieron. Datos inventados. */
test.use({ viewport: { width: 393, height: 851 }, timezoneId: "Europe/Madrid" });
test.beforeEach(async ({ page }) => { await installFixtureClock(page); });

const recibo = (name, category, mas) => ({ id: "r-" + name, name, amount: 50, day: 26, freq: "mes", account: "sabadell", ...(category ? { category } : {}), ...mas });

async function abre(page, fixed, { accounts, expenseBanks = ["sabadell"], mas } = {}) {
  await seedLoggedInDashboard(page, {
    accounts: accounts || [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 2000, role: "diario", spendFrom: true }],
    settings: { autoPrices: false, theme: "green", lang: "es", currency: "EUR", budgetCycle: false, expenseBanks },
    expenses: [{ id: "g1", date: "2026-09-25T10:00:00.000Z", amount: 60, merchant: "Super Ejemplo", category: "super", ent: "sabadell", source: "ob", extId: "g1" }],
    fixed, budget: 1200, bankTx: [], debts: [], goals: [], oneoffs: [], flows: [], ...mas,
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}
async function hojaApuntar(page) {
  await page.locator(".botnav-fab").click();
  const hoja = page.locator(".v4-exp-sheet");
  await expect(hoja).toBeVisible();
  await page.waitForTimeout(450);
  return hoja;
}
async function concepto(hoja, texto) {
  await hoja.locator(".v4-input").click();
  await hoja.locator(".v4-input").pressSequentially(texto, { delay: 30 });
  await hoja.getByTestId("ap-kb-done").click();
  await expect(hoja.locator(".v4-keys")).toBeVisible();
}
const puesta = (hoja, id) => expect(hoja.getByTestId("ap-cat-" + id)).toHaveClass(/\bon\b/, { timeout: 3_000 });
async function guarda(page, hoja) {
  await page.waitForTimeout(550);   // el mismo toque de «Listo» no guarda
  await hoja.locator(".v4-cta").click();
  await expect(hoja).toHaveCount(0);
}
const gastado = (page, n) => expect(gastosCifra(page)).toContainText(new RegExp("^\\D*" + n + "(,00)?\\D"), { timeout: 5_000 });

test("recibos con categoría: la hoja pone la suya y Gastos no los suma otra vez", async ({ page }) => {
  await abre(page, [recibo("Luz", "luz"), recibo("Internet", "telefonia"), recibo("Comunidad", "vivienda"), recibo("Gimnasio", "deporte")]);
  for (const [n, c] of [["Luz", "luz"], ["Internet", "telefonia"], ["Comunidad", "vivienda"], ["Gimnasio", "deporte"]]) {
    const hoja = await hojaApuntar(page);
    await padTeclea(hoja, "50");
    await concepto(hoja, n);
    await puesta(hoja, c);
    await guarda(page, hoja);
    await gastado(page, 60);
  }
});

test("recibos sin categoría: queda una de recibo a la vista y Gastos no los suma otra vez", async ({ page }) => {
  test.setTimeout(120_000);
  const nombres = ["Agua", "Guardería", "Cuota AMPA", "Donación", "Pensión", "Psicóloga", "Limpieza"];
  await abre(page, nombres.map((n) => recibo(n)));
  for (const n of nombres) {
    const hoja = await hojaApuntar(page);
    await concepto(hoja, n);
    await padTeclea(hoja, "50");   // el importe, después del nombre
    await puesta(hoja, "recibos");
    await guarda(page, hoja);
    await gastado(page, 60);
  }
});

test("la categoría que elige la persona manda, antes o después del nombre, y ese gasto cuenta", async ({ page }) => {
  await abre(page, [recibo("Luz", "luz"), recibo("Comunidad", "vivienda")]);
  for (const [n, antes, total] of [["Luz", true, 110], ["Comunidad", false, 160]]) {
    const hoja = await hojaApuntar(page);
    const elige = async () => { await hoja.getByTestId("ap-cat-more").click(); await page.getByTestId("expense-all-cat-ocio").click(); await puesta(hoja, "ocio"); };
    await padTeclea(hoja, "50");
    if (antes) await elige();
    await concepto(hoja, n);
    if (!antes) { await puesta(hoja, "vivienda"); await elige(); }
    await page.waitForTimeout(600);
    await puesta(hoja, "ocio");
    await guarda(page, hoja);
    await gastado(page, total);
  }
});

test("si el nombre o el importe dejan de ser los del recibo, la categoría vuelve a la de antes", async ({ page }) => {
  await abre(page, [recibo("Luz", "luz"), recibo("Cuota AMPA")]);
  const hoja = await hojaApuntar(page);
  await concepto(hoja, "Luz");
  await puesta(hoja, "luz");
  await concepto(hoja, " del coche");
  await puesta(hoja, "super");
  await hoja.locator(".v4-input").fill("");
  await concepto(hoja, "Cuota AMPA");
  await padTeclea(hoja, "50");
  await puesta(hoja, "recibos");
  await padTeclea(hoja, "0");   // 500: ya no es el recibo, vuelve la que dice su nombre
  await puesta(hoja, "hijos");
  await guarda(page, hoja);
  await gastado(page, 560);
});

/* Guardar antes de los 400 ms de la sugerencia: se cierra el teclado sin «Listo» y se toca «Apuntar» en el acto. Va en un
   solo paso dentro de la página para que la espera de Playwright no dé tiempo a la hoja. */
const deprisa = (page, texto, luego) => page.evaluate(async ({ texto, luego }) => {
  const hoja = document.querySelector(".v4-exp-sheet"), input = hoja.querySelector(".v4-input"), t0 = performance.now();
  const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  if (texto != null) {
    input.focus();
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value").set.call(input, texto);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.blur();
    await frame();
  }
  for (const sel of luego || []) { [...hoja.querySelectorAll(sel[0])].find((b) => sel[1] == null || b.textContent.trim() === sel[1]).click(); await frame(); }
  const cta = hoja.querySelector(".v4-cta:not([data-testid])");
  const ms = performance.now() - t0;
  cta.click();
  return ms;
}, { texto, luego });
const ultimo = (page) => page.evaluate(() => {
  const g = JSON.parse(localStorage.getItem("micartera_v3_exp") || "null"), l = Array.isArray(g) ? g : (g && g.expenses) || JSON.parse(localStorage.getItem("micartera_v3")).expenses;
  const e = l[l.length - 1]; return { c: e.category, n: e.merchant, a: e.amount, d: String(e.date).slice(0, 10), b: e.ent };
});
async function apuntaDeprisa(page, { antes, texto, luego, previa }) {
  const hoja = await hojaApuntar(page);
  if (antes) await padTeclea(hoja, antes);
  if (previa) await previa(hoja);
  const ms = await deprisa(page, texto, luego);
  await expect(hoja).toHaveCount(0);
  await expect.poll(async () => (await ultimo(page)).c).toBeTruthy();
  return ms;
}

test("escribir el recibo y guardar deprisa pone su categoría igual, y no cuenta dos veces", async ({ page }) => {
  await abre(page, [recibo("Luz", "luz"), recibo("Comunidad", "vivienda"), recibo("Cuota AMPA")]);
  for (const [n, c] of [["Luz", "luz"], ["Comunidad", "vivienda"], ["Cuota AMPA", "recibos"]]) {
    await apuntaDeprisa(page, { antes: "50", texto: n });
    await expect.poll(async () => { const u = await ultimo(page); return [u.n, u.c]; }).toEqual([n, c]);
    await gastado(page, 60);
  }
});

test("cambiar el nombre, el importe, el banco o el día y guardar en el acto usa lo último", async ({ page }) => {
  test.setTimeout(120_000);
  await abre(page, [recibo("Cuota AMPA"), recibo("Pensión", null, { account: "bbva" }), recibo("Aportación", null, { amount: 30, day: 25, paidYm: 2026 * 12 + 9, paidDay: 25 })], {
    accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 2000, role: "diario", spendFrom: true }, { id: "bv", ent: "bbva", name: "Otra", value: 100, role: "diario" }],
    expenseBanks: ["sabadell", "bbva"] });
  const con = (n) => async (hoja) => { await concepto(hoja, n); await page.waitForTimeout(550); };
  // Nombre: de recibo a otra cosa, y al revés.
  await apuntaDeprisa(page, { antes: "50", previa: con("Cuota AMPA"), texto: "Vela" });
  await expect.poll(async () => (await ultimo(page)).c).toBe("super");
  // Importe: 50 es el recibo; con 500 ya no, y vuelve la que dice su nombre.
  await apuntaDeprisa(page, { antes: "50", previa: con("Cuota AMPA"), luego: [[".v4-keys button", "0"]] });
  await expect.poll(async () => { const u = await ultimo(page); return [u.a, u.c]; }).toEqual([500, "hijos"]);
  // Banco: el recibo es del otro banco y se cambia justo antes de guardar.
  await apuntaDeprisa(page, { antes: "50", texto: "Pensión", luego: [['[data-testid="ap-bank"]'], ['[aria-label="BBVA"]']] });
  await expect.poll(async () => { const u = await ultimo(page); return [u.n, u.b, u.c]; }).toEqual(["Pensión", "bbva", "recibos"]);
  // Día: el banco ya cobró el recibo el 25. Lo de hoy es otra compra; lo del 24 es ese pago.
  for (const [dia, c] of [[null, "super"], ["24", "recibos"]]) {
    await apuntaDeprisa(page, { antes: "30", texto: "Aportación", luego: dia ? [['[data-testid="ap-date"]'], [".mc-cal-day", dia]] : [] });
    await expect.poll(async () => { const u = await ultimo(page); return [u.n, u.d, u.c]; }).toEqual(["Aportación", "2026-09-" + (dia || "26"), c]);
  }
});

test("con la categoría elegida, guardar deprisa no la cambia", async ({ page }) => {
  await abre(page, [recibo("Luz", "luz")]);
  await apuntaDeprisa(page, { antes: "50", texto: "Luz", previa: async (hoja) => {
    await hoja.getByTestId("ap-cat-more").click(); await page.getByTestId("expense-all-cat-ocio").click(); await puesta(hoja, "ocio"); } });
  await expect.poll(async () => { const u = await ultimo(page); return [u.n, u.c]; }).toEqual(["Luz", "ocio"]);
  await gastado(page, 110);
});
