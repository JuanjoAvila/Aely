import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosCifra, gastosRoot } from "./fixtures.mjs";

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
// Cuentan las dos, también con céntimos, hasta que la persona dice en la ficha que es un dividendo.
const CENTIMOS = [fila(4, "trade_republic", 22, -0.47, "Movimiento", "ingreso"), fila(5, "trade_republic", 22, 0.47, "Movimiento", "otros")];
const DUDA = [fila(4, "trade_republic", 22, -7.31, "Movimiento", "ingreso"), fila(5, "trade_republic", 22, 7.31, "Movimiento", "otros")];
const limpio = (s) => String(s || "").replace(/\s+/g, " ").trim();
const desglose = async (page) => limpio(await gastosRoot(page).getByTestId("gastos-desglose").textContent());

// Lo que se ve en 360 px, el ancho donde el rótulo se cortaba detrás de la categoría y el banco.
const enteroEnTitulo = async (loc) => {
  await expect(loc).toHaveText("Dividendo reinvertido");
  expect(await loc.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
};

const abre = async (page, par, mas = {}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.clock.install({ time: now });
  await seedLoggedInDashboard(page, { accounts, investments, settings, budget: 0, expenses: [NOMINA, CAFE, AVISO, ...par], ...mas });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosCifra(page)).toBeVisible();
  return gastosRoot(page).locator(`button.v4-mov[data-expense-id="${par[0].id}"]`);
};
// Nada se borra, ningún importe cambia y no se compran participaciones.
const intacto = async (page, par, cats) => {
  // La app guarda 400 ms después de cada cambio: se espera a que la decisión esté en disco.
  await expect.poll(() => page.evaluate((ids) => { const e = loadState().expenses; return ids.map((id) => e.find((x) => x.id === id).category); }, par.map((p) => p.id))).toEqual(cats);
  const s = await page.evaluate(() => { const s = loadState(); return { e: s.expenses, i: s.investments }; });
  expect(s.e.map((e) => [e.id, e.amount]).sort()).toEqual([NOMINA, CAFE, AVISO, ...par].map((e) => [e.id, e.amount]).sort());
  expect(s.i[0]).toMatchObject({ shares: 10, cost: 800 });
};

test("★ el dividendo de céntimos cuenta hasta que él lo dice, se ve lo que es y «No es un dividendo» lo devuelve", async ({ page }) => {
  const suelta = await abre(page, CENTIMOS);
  await expect.poll(() => desglose(page)).toBe("entra 912,77 € − sale 13,67 €");
  await suelta.click();
  const ficha = page.locator(".v4-exp-sheet");
  await ficha.getByTestId("exp-dividendo-si").click();
  await expect.poll(() => desglose(page)).toBe("entra 912,30 € − sale 13,20 €");
  await enteroEnTitulo(suelta.locator(".nm-title"));
  await expect(suelta.locator(".nm-sub")).not.toContainText("Dividendo");
  // Una sola línea: la compra no se repite debajo, en Inversiones.
  await expect(gastosRoot(page).locator(`[data-gris-id="${CENTIMOS[1].id}"], [data-expense-id="${CENTIMOS[1].id}"]`)).toHaveCount(0);
  await expect(ficha.getByTestId("exp-traspaso-derivado")).toContainText("ividendo reinvertido");
  await expect(ficha.getByTestId("exp-dividendo-si")).toHaveCount(0);
  // El botón no va pegado al rótulo «CATEGORÍA» que tiene debajo.
  const no = ficha.getByTestId("exp-traspaso-no");
  expect(await no.evaluate((el) => parseFloat(getComputedStyle(el).marginBottom))).toBeGreaterThanOrEqual(12);
  await no.click();
  await expect(page.locator(".toast")).toHaveText(/^Vuelve a contar en .*Ingreso/);
  await expect.poll(() => desglose(page)).toBe("entra 912,77 € − sale 13,67 €");
  await expect(ficha.getByTestId("exp-dividendo-si")).toHaveCount(1);   // el mismo botón es la única vuelta atrás
  await intacto(page, CENTIMOS, ["ingreso", "otros"]);
});

test("★ de más de un euro cuenta hasta que él dice que es un dividendo", async ({ page }) => {
  const suelta = await abre(page, DUDA);
  await expect.poll(() => desglose(page)).toBe("entra 919,61 € − sale 20,51 €");
  await expect(suelta.locator(".nm-title")).toHaveText("Movimiento");
  await suelta.click();
  const ficha = page.locator(".v4-exp-sheet"), si = ficha.getByTestId("exp-dividendo-si");
  await expect(ficha.getByTestId("exp-traspaso-no")).toHaveCount(0);
  await si.click();
  await expect.poll(() => desglose(page)).toBe("entra 912,30 € − sale 13,20 €");
  await enteroEnTitulo(suelta.locator(".nm-title"));
  await expect(si).toHaveCount(0);
  await expect(ficha.getByTestId("exp-traspaso-no")).toBeVisible();
  await intacto(page, DUDA, ["inversion", "inversion"]);
});

test("★ elegir Inversión en la lista de categorías mueve solo esa fila y no compra nada", async ({ page }) => {
  const suelta = await abre(page, DUDA);
  await gastosRoot(page).locator(`button.v4-mov[data-expense-id="${DUDA[1].id}"]`).click();
  const ficha = page.locator(".v4-exp-sheet");
  await expect(ficha.getByTestId("exp-dividendo-si")).toBeVisible();
  await ficha.locator('[data-testid$="-cat-more"], [data-testid$="-cat-elegida"]').first().click();
  await page.locator('.v4-ficha-cat-sheet [data-testid="expense-all-cat-inversion"]').click();
  await expect.poll(() => desglose(page)).toBe("entra 919,61 € − sale 13,20 €");
  await expect(ficha.getByTestId("exp-traspaso-derivado")).toHaveCount(0);
  await expect(suelta.locator(".nm-title")).toHaveText("Movimiento");
  await intacto(page, DUDA, ["ingreso", "inversion"]);
});

/* Las dos ya en Inversión y la entrada con el nombre del valor (23/12/2026): salían dos filas, y la compra decía el
   fondo del plan de ahorro. Una línea con el valor; una compra cualquiera no se atribuye a ese fondo. */
// Sin la marca, la limpieza única del 4/8/2026 (`fixMovInvasion`) saca de Inversión todo «Movimiento» sembrado.
const LIMPIO = { _fixMovInvasion2: true };
test("★ el dividendo con su valor en el nombre es una sola línea y no se atribuye al fondo", async ({ page }) => {
  const entra = { ...CENTIMOS[0], merchant: "Dividendos de acme", obName: "Movimiento", category: "inversion" }, sale = { ...CENTIMOS[1], category: "inversion" };
  const suelta = fila(6, "trade_republic", 21, 50, "Movimiento", "inversion"), plan = fila(7, "trade_republic", 18, 150, "Movimiento", "inversion"), par = [entra, sale, suelta, plan];
  const g = await abre(page, par, { ...LIMPIO, accounts: [accounts[0], { ...accounts[1], monthlyInvest: 150 }] }), lista = gastosRoot(page);
  await expect(g.locator(".nm-title")).toHaveText("Dividendo de Acme, reinvertido");
  await expect(lista.locator(`[data-gris-id="${sale.id}"], [data-expense-id="${sale.id}"]`)).toHaveCount(0);
  await expect(lista.locator(`[data-gris-id="${suelta.id}"] .gx-gris-it-nm`)).toHaveText("Inversión en Trade Republic");
  await expect(lista.locator(`[data-gris-id="${plan.id}"]`)).toContainText("Inversión: Fondo ficticio");
  await expect.poll(() => desglose(page)).toBe("entra 912,30 € − sale 13,20 €");
  await g.click();
  const ficha = page.locator(".v4-exp-sheet");
  await expect(ficha.getByTestId("exp-dividendo-linea")).toContainText("ividendo reinvertido");
  await page.goBack();
  await expect(ficha).toHaveCount(0);
  await intacto(page, par, ["inversion", "inversion", "inversion", "inversion"]);
  // Cartera, como estaba: el fondo no suma ni pierde nada.
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  await page.getByRole("button", { name: /Ver todas tus inversiones/i }).click();
  await expect(page.locator("[data-inv-hero]")).toContainText(/1[.]?000/);
  await expect(page.locator("[data-inv-hero]")).toContainText(/Pusiste 800/);
});

test("★ buscando la compra se ve, aunque su entrada no salga", async ({ page }) => {
  const entra = { ...CENTIMOS[0], merchant: "Dividendos de acme", obName: "Movimiento", category: "inversion" }, sale = { ...CENTIMOS[1], category: "inversion" };
  await abre(page, [entra, sale], LIMPIO);
  await gastosRoot(page).locator(".searchbar-in").fill("movimiento");
  await expect(gastosRoot(page).locator(`button.v4-mov[data-expense-id="${entra.id}"]`)).toHaveCount(0);
  await expect(gastosRoot(page).locator(`button.v4-mov[data-expense-id="${sale.id}"] .nm-title`)).toHaveText("Dividendo de Acme, reinvertido");
});

/* El otro móvil ya dijo que sí y aquí falta una de las dos filas (23/12/2026): la ficha ofrecía otra pareja, y al pulsarla
   quedaba guardada aunque después llegara la buena. Tampoco si se borró un apunte igual de otro banco. */
const DE_OTRO_BANCO = "expense-account|" + encodeURIComponent(JSON.stringify(["caixabank", "CX-009"])) + "|2026-12-22|-0.47|Movimiento";
for (const [caso, deleted] of [["", []], [", ni al borrar una igual de otro banco", [DE_OTRO_BANCO]]]) test("★ la fila de un dividendo ya dicho no se ofrece con otra mientras la suya no baja" + caso, async ({ page }) => {
  const [entra, sale] = CENTIMOS, otra = fila(6, "trade_republic", 21, -0.47, "Movimiento", "ingreso"), par = [otra, sale];
  const si = "traspasoNo|dividendo|" + JSON.stringify([entra, sale].map((f) => [f.id, JSON.stringify([f.ent, f.date.slice(0, 10), f.amount, f.merchant])]).concat("si"));
  const suelta = await abre(page, par, { deleted, reciboNo: [si], reciboNoAt: { [si]: now.getTime() - 3600000 } }), ficha = page.locator(".v4-exp-sheet");
  await expect.poll(() => desglose(page)).toBe("entra 912,77 € − sale 13,67 €");
  for (const f of [suelta, gastosRoot(page).locator(`button.v4-mov[data-expense-id="${sale.id}"]`)]) {
    await f.click();
    await expect(ficha.locator('[data-testid$="-cat-more"], [data-testid$="-cat-elegida"]').first()).toBeVisible();
    await expect(ficha.getByTestId("exp-dividendo-si")).toHaveCount(0);
    await page.goBack();
    await expect(ficha).toHaveCount(0);
  }
  await intacto(page, par, ["ingreso", "otros"]);
});
