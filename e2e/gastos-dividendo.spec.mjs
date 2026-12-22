import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosCifra, gastosRoot, gastosAbreGasto } from "./fixtures.mjs";

/* EL DIVIDENDO REINVERTIDO, EN LA PANTALLA (22/12/2026): Trade Republic lo manda como dos «Movimiento», entra y
   sale el mismo importe, y la entrada contaba como ingreso del mes. Importes inventados. */
const now = new Date("2026-12-22T12:00:00Z");
const accounts = [
  { id: "cx", ent: "caixabank", name: "Cuenta", value: 1000, role: "fijos" },
  { id: "tr", ent: "trade_republic", name: "Efectivo", value: 900, role: "diario", spendFrom: true, rewardInv: "f1" },
];
const investments = [{ id: "f1", ent: "trade_republic", name: "Fondo ficticio", cur: "EUR", shares: 10, value: 1000, cost: 800 }];
const settings = { autoPrices: false, theme: "green", gTotalMode: "net", expenseBanks: ["caixabank", "trade_republic"] };
const fila = (n, ent, day, amount, merchant, category, source = "ob") => ({ id: "00000000-0000-4000-8000-" + String(n).padStart(12, "0"),
  ent, date: `2026-12-${day}T12:00:00.000Z`, amount, merchant, obName: merchant, category, source, status: "BOOK" });
const NOMINA = fila(1, "caixabank", "01", -912.3, "NOMINA ACME SL", "ingreso");
const CAFE = fila(2, "trade_republic", 20, 3.2, "Panaderia Ejemplo", "super");
const AVISO = fila(3, "trade_republic", 19, 10, "Libreria Ejemplo", "ocio", "macrodroid");
const ENTRA = fila(4, "trade_republic", 22, -7.31, "Movimiento", "ingreso");
const SALE = fila(5, "trade_republic", 22, 7.31, "Movimiento", "inversion");
const limpio = (s) => String(s || "").replace(/\s+/g, " ").trim();
const desglose = async (page) => limpio(await gastosRoot(page).getByTestId("gastos-desglose").textContent());

test("★ el dividendo reinvertido no cuenta, se ve lo que es y «No es un dividendo» lo devuelve", async ({ page }) => {
  await page.clock.install({ time: now });
  await seedLoggedInDashboard(page, { accounts, investments, settings, budget: 0, expenses: [NOMINA, CAFE, AVISO, ENTRA, SALE] });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosCifra(page)).toBeVisible();
  await expect.poll(() => desglose(page)).toBe("entra 912,30 € − sale 13,20 €");
  await gastosAbreGasto(page, "Dividendo reinvertido");
  const ficha = page.locator(".v4-exp-sheet");
  await expect(ficha.getByTestId("exp-traspaso-derivado")).toContainText("Parece un dividendo reinvertido");
  await ficha.getByTestId("exp-traspaso-no").click();
  await expect.poll(() => desglose(page)).toBe("entra 919,61 € − sale 20,51 €");
  const guardado = await page.evaluate(() => { const s = loadState(); return { e: s.expenses, i: s.investments }; });
  expect(guardado.e.map((e) => [e.id, e.amount]).sort()).toEqual([NOMINA, CAFE, AVISO, ENTRA, SALE].map((e) => [e.id, e.amount]).sort());
  expect(guardado.i[0]).toMatchObject({ shares: 10, cost: 800 });
});
