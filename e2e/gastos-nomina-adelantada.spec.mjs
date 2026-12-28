import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosCifra, gastosRoot } from "./fixtures.mjs";

/* «¿ES TU NÓMINA DEL DÍA 31, QUE HA LLEGADO ANTES?», EN LA PANTALLA (26/12/2026): la nómina prevista el 31 entra el 22 y el banco
   se lee el 25, ya con ella. Su día la sumaba otra vez. Lo que se mira es el saldo del 31 en Cartera, Inicio y Plan: 1.500 € con
   el sí o enlazada a mano, y 2.900 € sin contestar o con el no. Solo una respuesta cambia cifras, y la pregunta sigue viva aunque
   cambie el mes: el día 1 se cerraba sola y la nómina quedaba sumada dos veces, callada (28/12/2026). Personas, empresas e importes inventados. */
const dia = (d) => new Date(`2026-12-${d}T12:00:00Z`);
const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const fila = (n, ent, d, amount, merchant, category, mas) => ({ id: id(n), ent, date: `2026-12-${d}T12:00:00.000Z`, amount, merchant,
  obName: merchant, category, source: "ob", status: "BOOK", extId: "ref-" + n, ...mas });
const NOMINA = fila(1, "sabadell", 22, -1400, "NOMINA ACME SL", "ingreso", { obAcc: "S1" });
const CAFE = fila(2, "trade_republic", 20, 100, "Panaderia Ejemplo", "super");
const accounts = [
  { id: "sb", ent: "sabadell", name: "Cuenta nómina", role: "fijos", value: 1500, balSaldo: 1500, bankIban: "S1", anclaReglas: { r: 240, v: 1500, t: "2026-12-25T10:00:00.000Z" } },
  { id: "tr", ent: "trade_republic", name: "Efectivo", role: "diario", spendFrom: true, value: 900 },
];
const flows = [{ id: "nom", kind: "income", name: "Nomina", amount: 1400, to: "sabadell", day: 31 }];
const settings = { autoPrices: false, theme: "green", gTotalMode: "net", expenseBanks: ["sabadell", "trade_republic"], profile: { fullName: "Ana Ejemplo Prueba" } };
const pestana = (page, k) => page.locator(`.botnav-tab[data-tour="${k}"]`).click();
const entra = async (page) => {
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await pestana(page, "gastos");
  await expect(gastosCifra(page)).toBeVisible();
};
const abre = async (page, mas = {}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.clock.install({ time: dia(25) });
  await seedLoggedInDashboard(page, { __seedOnce: true, accounts, flows, settings, budget: 0, expenses: [NOMINA, CAFE], fixed: [], debts: [], oneoffs: [], ...mas });
  await page.goto("/");
  await entra(page);
  return page.getByTestId("nomina-pregunta");
};
const elDia31 = async (page) => { await page.clock.setSystemTime(dia(31)); await page.reload(); await entra(page); };
const guardadas = (page, n) => expect.poll(() => page.evaluate(() => (loadState().reciboNo || []).filter((k) => k.startsWith("traspasoNo|adelanto|")).length)).toBe(n);
// Lo último que consta dicho de la nómina: «si», «no», «nada» tras deshacer, o null si nunca se tocó.
const dicho = (page, r) => expect.poll(() => page.evaluate((e) => (adelantoDe(loadState(), nominaFila(e)) || { r: null }).r, NOMINA)).toBe(r);
// La misma cifra en las tres pantallas: la cuenta y el patrimonio en Cartera, el patrimonio en Inicio y la entrada en Plan.
const cifras = async (page, cuenta, patrimonio, plan) => {
  const host = page.locator(".page-scroll-host");
  await pestana(page, "cartera");
  await expect(page.locator(".v4-card-list button.v4-mov").filter({ hasText: "Cuenta nómina" })).toContainText(cuenta);
  await expect(host.filter({ hasText: "Tu cartera" })).toContainText(patrimonio);
  await pestana(page, "inicio");
  await expect(host.filter({ hasText: "Últimos movimientos" })).toContainText(patrimonio);
  await pestana(page, "plan");
  await expect(host.filter({ hasText: "Tu plan del mes" })).toContainText(plan);
  await pestana(page, "gastos");
};
const FALTA = /Lo que aún entrará.*31 ?Dic.*Nomina/, LLEGO = /Ya ha entrado.*Nomina.*22 Dic · movimiento de Sabadell/, SIN = /Ya ha entrado.*Nomina.*31 Dic · sin movimiento del banco/;
const ficha = async (page) => { await gastosRoot(page).locator(`[data-expense-id="${NOMINA.id}"]`).click(); return page.locator(".v4-exp-sheet"); };

test("★ sin contestar no se toca ninguna cifra: el 31 se suma, como siempre, y Gastos sigue preguntando", async ({ page }) => {
  const q = await abre(page);
  await expect(q).toHaveAttribute("data-tipo", "adelanto");
  await cifras(page, "1.500,00 €", "2.300,00 €", FALTA);
  await expect(q).toBeVisible();
  await elDia31(page);
  await cifras(page, "2.900,00 €", "3.700,00 €", SIN);
  await expect(q).toBeVisible();
  await guardadas(page, 0);
  await dicho(page, null);
});

test("★ la pregunta cruza el mes: en enero sigue ahí con la misma cifra, y el sí corrige lo que el cierre ya guardó", async ({ page }) => {
  const q = await abre(page), ENERO = /Lo que aún entrará.*31 ?Ene.*Nomina/;
  const enero = async (d) => { await page.clock.setSystemTime(new Date(`2027-01-${d}T12:00:00Z`)); await page.reload(); await entra(page); };
  await expect(q).toBeVisible();
  await elDia31(page);
  await enero("02");
  await expect(q).toContainText("¿Es tu nómina del día 31, que ha llegado antes?");
  await cifras(page, "2.900,00 €", "3.700,00 €", ENERO);
  await enero("08");
  await expect(q).toBeVisible();
  await cifras(page, "2.900,00 €", "3.700,00 €", ENERO);
  await dicho(page, null);
  await q.getByTestId("nomina-si").click();
  await expect(q).toHaveCount(0);
  await cifras(page, "1.500,00 €", "2.300,00 €", ENERO);
  await page.getByTestId("nomina-undo").getByRole("button").click();
  await expect(q).toBeVisible();
  await cifras(page, "2.900,00 €", "3.700,00 €", ENERO);
  await q.getByTestId("nomina-si").click();
  await dicho(page, "si");
  await enero("09");
  await expect(q).toHaveCount(0);
  await cifras(page, "1.500,00 €", "2.300,00 €", ENERO);
});

test("★ la PAGA EXTRA del mismo importe no es la nómina del 31: no pregunta y ese día se suma", async ({ page }) => {
  const EXTRA = { ...NOMINA, merchant: "PAGA EXTRA NOMINA ACME SL", obName: "PAGA EXTRA NOMINA ACME SL" };
  const q = await abre(page, { expenses: [EXTRA, CAFE] });
  await expect(q).toHaveCount(0);
  await cifras(page, "1.500,00 €", "2.300,00 €", FALTA);
  await elDia31(page);
  await expect(q).toHaveCount(0);
  await cifras(page, "2.900,00 €", "3.700,00 €", SIN);
});

test("★ el SÍ no la suma otra vez el 31, se deshace en el aviso y en la ficha, y sigue tras recargar", async ({ page }) => {
  const q = await abre(page);
  await expect(q).toHaveAttribute("data-tipo", "adelanto");
  await expect(q).toContainText("¿Es tu nómina del día 31, que ha llegado antes?");
  await expect(q.locator("[data-nq]")).toHaveCount(1);
  await expect(q.locator(`[data-nq="${NOMINA.id}"]`)).toContainText("+1.400,00 €");
  await cifras(page, "1.500,00 €", "2.300,00 €", FALTA);
  await q.getByTestId("nomina-si").click();
  await expect(q).toHaveCount(0);
  await expect(page.getByTestId("nomina-undo")).toContainText("Se cuenta una sola vez");
  await dicho(page, "si");
  await page.getByTestId("nomina-undo").getByRole("button").click();
  await expect(q).toBeVisible();
  await dicho(page, "nada");
  await q.getByTestId("nomina-si").click();
  await guardadas(page, 3);
  await dicho(page, "si");
  await cifras(page, "1.500,00 €", "2.300,00 €", LLEGO);
  await elDia31(page);
  await expect(q).toHaveCount(0);
  await cifras(page, "1.500,00 €", "2.300,00 €", LLEGO);
  const f = await ficha(page);
  await expect(f.getByTestId("exp-adelanto")).toHaveText("Es la del día 31, que llegó antes.");
  await f.getByTestId("exp-adelanto-deshacer").click();
  await expect(f.getByTestId("exp-adelanto")).toHaveCount(0);
  await guardadas(page, 4);
  await dicho(page, "nada");
  await elDia31(page);
  await expect(q).toBeVisible();
  await cifras(page, "2.900,00 €", "3.700,00 €", SIN);
  // Ni el saldo leído, ni la previsión, ni el movimiento se han tocado.
  expect(await page.evaluate(() => { const s = loadState(); return [s.accounts[0].value, s.flows, s.expenses.map((e) => e.amount).sort()]; })).toEqual([1500, flows, [-1400, 100]]);
});

test("el NO deja la cifra de siempre, no vuelve a preguntar y la ficha lo dice", async ({ page }) => {
  const q = await abre(page);
  await q.getByTestId("nomina-no").click();
  await expect(q).toHaveCount(0);
  await expect(page.getByTestId("nomina-undo")).toContainText("Se sigue esperando el día 31");
  await guardadas(page, 1);
  await dicho(page, "no");
  await elDia31(page);
  await expect(q).toHaveCount(0);
  await cifras(page, "2.900,00 €", "3.700,00 €", SIN);
  await expect((await ficha(page)).getByTestId("exp-adelanto")).toHaveText("Dijiste que no es la del día 31.");
});

const enPlan = (page) => ({ plan: page.locator('.page-live .v4-screen > [data-seg="recibos"]'), hoja: page.locator('.v4-sheet[data-sheet="flujo"]') });

test("★ enlazarla a mano en Plan ya es el sí: no pregunta ni la suma el 31, y Deshacer lo devuelve todo", async ({ page }) => {
  const q = await abre(page), { plan, hoja } = enPlan(page);
  await expect(q).toBeVisible();
  await cifras(page, "1.500,00 €", "2.300,00 €", FALTA);
  const enlaza = async () => {
    await pestana(page, "plan");
    await plan.getByTestId("plan-income").locator('[data-flujo="flow_nom"]').click();
    await hoja.locator('[data-act="llego"]').click();
    await hoja.locator(`[data-cargo="${NOMINA.id}"]`).click();
    await expect(hoja).toHaveCount(0);
    await expect(plan.getByTestId("plan-entrado").locator('[data-flujo="flow_nom"]')).toHaveCount(1);
  };
  await enlaza();
  await page.getByTestId("plan-deshacer").getByRole("button").click();
  await expect(plan.getByTestId("plan-income").locator('[data-flujo="flow_nom"]')).toHaveCount(1);
  await pestana(page, "gastos");
  await expect(q).toBeVisible();
  await enlaza();
  await pestana(page, "gastos");
  await expect(q).toHaveCount(0);
  await cifras(page, "1.500,00 €", "2.300,00 €", LLEGO);
  await elDia31(page);
  await expect(q).toHaveCount(0);
  await cifras(page, "1.500,00 €", "2.300,00 €", LLEGO);
  await guardadas(page, 0);
  // El saldo leído no se toca y no hay ancla: solo queda dicho cuál es su movimiento.
  expect(await page.evaluate(() => { const s = loadState(), f = s.flows[0]; return [s.accounts[0].value, f.paidDay ?? null, Object.values(f.llegadas).map((l) => l.expenseId)]; })).toEqual([1500, null, [NOMINA.id]]);
});

test("★ «No es este» en Plan, después del sí, es el no: no pregunta y el 31 se suma", async ({ page }) => {
  const q = await abre(page), { plan, hoja } = enPlan(page);
  await q.getByTestId("nomina-si").click();
  await dicho(page, "si");
  await pestana(page, "plan");
  await plan.getByTestId("plan-entrado").locator(".pr6-paid-h").click();
  await plan.getByTestId("plan-entrado").locator('[data-flujo="flow_nom"]').click();
  await expect(hoja.getByTestId("flujo-mov")).toContainText("22 Dic");
  await hoja.locator('[data-act="no-es"]').click();
  await hoja.locator('[data-act="aun-no"]').click();
  await expect(hoja).toHaveCount(0);
  await expect(plan.getByTestId("plan-income").locator('[data-flujo="flow_nom"]')).toHaveCount(1);
  await pestana(page, "gastos");
  await expect(q).toHaveCount(0);
  await elDia31(page);
  await expect(q).toHaveCount(0);
  await cifras(page, "2.900,00 €", "3.700,00 €", SIN);
});

for (const [lang, textSize] of [["es", "normal"], ["es", "huge"], ["en", "huge"], ["ca", "huge"]]) {
  test(`cabe en 320 px, con dianas de 44 px (${lang}, letra ${textSize})`, async ({ page }) => {
    // Con su nombre, que es el texto más largo de los dos.
    const q = await abre(page, { settings: { ...settings, lang, textSize }, flows: [{ ...flows[0], name: "ACME Servicios" }] });
    await page.setViewportSize({ width: 320, height: 740 });
    if (textSize === "huge") await expect(page.locator("html")).toHaveClass(/hugetext/);
    await expect(q.locator("h3")).toContainText(/ACME Servicios.*31/);
    const r = await q.evaluate((el) => ({ ancho: el.scrollWidth <= el.clientWidth, pag: document.documentElement.scrollWidth <= innerWidth,
      altos: [...el.querySelectorAll("button")].map((b) => b.getBoundingClientRect().height), corta: [...el.querySelectorAll("button,.nq-f")].some((b) => b.scrollWidth > b.clientWidth + 1) }));
    expect(r).toMatchObject({ ancho: true, pag: true, corta: false });
    expect(Math.min(...r.altos)).toBeGreaterThanOrEqual(44);
  });
}
