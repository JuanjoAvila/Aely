import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosCifra } from "./fixtures.mjs";

/* EL PAGO DE LA TARJETA, EN EL HOGAR (29/12/2026): Gastos ya no lo contaba y «Gastado este mes» del Hogar sí, en el total y en
   sus categorías. Se publica con el botón de la pantalla y se lee lo que pinta. Importes y nombres inventados. */
const ME = "e2e-user", OTRO = "u-pareja", HID = "h-e2e";
const fila = (id, day, amount, texto, category) => ({ id, ent: "sabadell", date: `2026-${day}T12:00:00.000Z`, amount, merchant: texto,
  obName: texto, category, source: "ob", status: "BOOK", extId: id });
const compra = (id, day, amount) => fila(id, day, amount, "COMPRA TARJ. 0000XXXXXXXX0000 TIENDA " + id, "super");
// Las de noviembre suman 230: con ese importe el pago es seguro; con 245 solo lo parece y sigue contando.
const COMPRAS = [compra("t1", "11-05", 120), compra("t2", "11-14", 60.5), compra("t3", "11-25", 49.5), compra("t4", "12-03", 40)];
const limpio = (s) => String(s || "").replace(/\s+/g, " ").trim();

async function publica(page, importe) {
  await page.clock.install({ time: new Date("2026-12-20T12:00:00Z") });
  await seedLoggedInDashboard(page, { __seedOnce: true, budget: 0, fixed: [], debts: [], goals: [], oneoffs: [], flows: [], bankTx: [],
    accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 3000, role: "ambos", spendFrom: true }],
    settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["sabadell"] },
    expenses: COMPRAS.concat(fila("liq", "12-05", importe, "LIQUIDACION CONTRATO TARJETA", "otros")),
    // La fila propia primero: el doble de la nube no filtra las lecturas simples.
    __cloudRows: {
      household_members: [{ household_id: HID, user_id: ME, role: "owner" }, { household_id: HID, user_id: OTRO, role: "member" }],
      households: [{ id: HID, name: "Casa", invite_code: "ABCDEFGHJK", created_by: ME }],
      // La pareja no paga tarjeta: 100 € en ocio, que nadie le puede quitar.
      household_snapshots: [{ household_id: HID, user_id: OTRO, published_at: "2026-12-18T10:00:00Z",
        payload: { displayName: "Pareja", netWorth: 1000, thisMonthSpent: 100, expensesByCat: [{ id: "ocio", spent: 100 }], accounts: [], fixedTop: [] } }],
    } });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosCifra(page)).toBeVisible();
  const gastos = limpio(await gastosCifra(page).textContent());
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-shared")));
  const card = page.locator("[data-hogar]");
  await expect(card).toBeVisible({ timeout: 10_000 });
  await card.getByRole("button", { name: "Actualizar mi vista en el hogar" }).click();
  await expect(card).toContainText("2 miembros");
  return { card, gastos };
}
const total = (card) => card.locator(".metric").filter({ hasText: "Gastado este mes" }).locator(".num");
const categorias = (card) => card.evaluate((el) => [...el.querySelectorAll(".bar")].map((b) => b.previousElementSibling.textContent.replace(/\s+/g, " ").trim()));

test("★ el pago reconocido no está en «Gastado este mes» ni en las categorías, y a la otra persona no se le quita nada", async ({ page }) => {
  const { card, gastos } = await publica(page, 230);
  expect(gastos).toBe("40,00 €");
  await expect(total(card)).toHaveText(/^140\s€$/);
  const cats = await categorias(card);
  expect(cats).toHaveLength(2);
  expect(cats[0]).toMatch(/100 €$/);
  expect(cats[1]).toMatch(/40 €$/);
  await expect(card).toContainText(/Gastado este mes: 40\s€/);
  await expect(card).toContainText(/Gastado este mes: 100\s€/);
});

test("el que solo lo parece sigue contando en los dos sitios", async ({ page }) => {
  const { card, gastos } = await publica(page, 245);
  expect(gastos).toBe("285,00 €");
  await expect(total(card)).toHaveText(/^385\s€$/);
  expect((await categorias(card)).map((x) => x.match(/\d+ €$/)[0])).toEqual(["245 €", "100 €", "40 €"]);
});
