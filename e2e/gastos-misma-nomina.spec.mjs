import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosCifra, gastosRoot } from "./fixtures.mjs";

/* «¿ES LA MISMA NÓMINA?», EN LA PANTALLA (23/12/2026): cobra en un banco y se la pasa a otro con «NOMINA» en el concepto.
   Ninguna cifra cambia hasta que contesta, y todo lo contestado se deshace. Personas, empresas e importes inventados. */
const now = new Date("2026-12-22T12:00:00Z");
const ANA = "ANA EJEMPLO PRUEBA";
const accounts = [
  { id: "cx", ent: "caixabank", name: "Cuenta nómina", value: 1000, role: "fijos" },
  { id: "tr", ent: "trade_republic", name: "Efectivo", value: 900, role: "diario", spendFrom: true },
];
const settings = { autoPrices: false, theme: "green", gTotalMode: "net", expenseBanks: ["caixabank", "trade_republic"], profile: { fullName: "Ana Ejemplo Prueba" } };
const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const fila = (n, ent, day, amount, merchant, category, mas) => ({ id: id(n), ent, date: `2026-12-${day}T12:00:00.000Z`, amount, merchant,
  obName: merchant, category, source: "ob", status: "BOOK", extId: "ref-" + n, ...(ent === "caixabank" ? { obAcc: "CX-1" } : {}), ...mas });
const NOMINA = fila(1, "caixabank", "01", -2100, "NOMINA ACME SL", "ingreso");
const CAFE = fila(2, "trade_republic", 20, 100, "Panaderia Ejemplo", "super");
const SALE = fila(3, "caixabank", "03", 1500, "TRANSFERENCIA A " + ANA, "otros");
const LLEGA = fila(4, "trade_republic", "04", -1500, ANA, "ingreso", { concept: "NOMINA" });
const ANTES = "entran 3.600,00 € − salen 1.600,00 €", UNA = "entran 2.100,00 € − salen 100,00 €";
const limpio = (s) => String(s || "").replace(/\s+/g, " ").trim();
const cuenta = (page, txt) => expect.poll(async () => limpio(await gastosRoot(page).getByTestId("gastos-desglose").textContent())).toBe(txt);

const entra = async (page) => {
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosCifra(page)).toBeVisible();
};
const abre = async (page, expenses, mas = {}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.clock.install({ time: now });
  await seedLoggedInDashboard(page, { __seedOnce: true, accounts, settings, budget: 0, expenses, ...mas });
  await page.goto("/");
  await entra(page);
  return page.getByTestId("nomina-pregunta");
};
// Se mete al arrancar la siguiente carga: escrito antes, la app lo pisa con su último guardado al recargar.
const recargaCon = async (page, clave, mas) => {
  await page.addInitScript(([clave, mas]) => {
    const hecho = "_mas" + clave + JSON.stringify(mas);
    if (sessionStorage.getItem(hecho)) return;
    sessionStorage.setItem(hecho, "1");
    const v = JSON.parse(localStorage.getItem(clave));
    localStorage.setItem(clave, JSON.stringify(Array.isArray(v) ? v.filter((x) => !mas.some((m) => m.id === x.id)).concat(mas) : Object.assign(v, mas)));
  }, [clave, mas]);
  await page.reload();
  await entra(page);
};
const guardadas = (page) => page.evaluate(() => (loadState().reciboNo || []).filter((k) => k.startsWith("traspasoNo|nomina|")).length);
// Lo que dejaría guardado otro móvil: se calcula con el motor de la página, no se escribe a mano.
const dichoAntes = async (page, expenses, respuestas) => page.evaluate(([expenses, respuestas]) => {
  const s = Object.assign({}, loadState(), { expenses, reciboNo: [], reciboNoAt: {} }), por = (i) => expenses.find((x) => x.id === i);
  const sueltas = respuestas.map((r) => nominaDice(s, por(r.e), { r: r.r, n: por(r.n), s: por(r.s) }, Date.now()));
  return { reciboNo: [].concat(...sueltas.map((o) => o.reciboNo)), reciboNoAt: Object.assign({}, ...sueltas.map((o) => o.reciboNoAt)) };
}, [expenses, respuestas]);

test("★ pregunta con los tres apuntes a la vista, el SÍ la cuenta una vez, sigue tras recargar y se deshace", async ({ page }) => {
  const filas = [NOMINA, CAFE, SALE, LLEGA], q = await abre(page, filas);
  await expect(q).toContainText("¿Es la misma nómina?");
  await expect(q.locator("[data-nq]")).toHaveCount(3);
  await expect(q.locator(`[data-nq="${LLEGA.id}"]`)).toContainText("4 dic · Trade Republic");
  await expect(q.locator(`[data-nq="${LLEGA.id}"]`)).toContainText("+1.500,00 €");
  await expect(q.locator(`[data-nq="${SALE.id}"]`)).toContainText("−1.500,00 €");
  await expect(q.locator(`[data-nq="${NOMINA.id}"]`)).toContainText("CaixaBank · Cuenta nómina");
  await cuenta(page, ANTES);
  await q.getByTestId("nomina-si").click();
  await expect(q).toHaveCount(0);
  await cuenta(page, UNA);
  await page.getByTestId("nomina-undo").getByRole("button").click();
  await expect(q).toBeVisible();
  await cuenta(page, ANTES);
  await q.getByTestId("nomina-si").click();
  await expect.poll(() => guardadas(page)).toBe(3);
  await page.reload();
  await entra(page);
  await cuenta(page, UNA);
  await expect(q).toHaveCount(0);
  // En la ficha, qué es y la vuelta atrás, también pasados los segundos del aviso.
  const gris = gastosRoot(page).locator(".gx-gris", { has: page.locator(`[data-gris-id="${LLEGA.id}"]`) });
  await gris.locator(".gx-gris-h").click();
  await gris.locator(`[data-gris-id="${LLEGA.id}"]`).click();
  const ficha = page.locator(".v4-exp-sheet");
  await expect(ficha.getByTestId("exp-nomina")).toHaveText(/^Es la misma nómina del .*1 dic: no cuenta\.$/);
  await expect(ficha.getByTestId("exp-traspaso-no")).toHaveCount(0);
  await ficha.getByTestId("exp-nomina-deshacer").click();
  await expect(ficha.getByTestId("exp-nomina")).toHaveCount(0);
  await cuenta(page, ANTES);
  expect(await page.evaluate(() => loadState().expenses.map((e) => [e.id, e.amount]).sort())).toEqual(filas.map((e) => [e.id, e.amount]).sort());
});

test("el NO deja las dos contando, no se vuelve a preguntar y la ficha lo dice", async ({ page }) => {
  const q = await abre(page, [NOMINA, CAFE, SALE, LLEGA]);
  await q.getByTestId("nomina-no").click();
  await expect(q).toHaveCount(0);
  await cuenta(page, ANTES);
  await gastosRoot(page).locator(`[data-expense-id="${LLEGA.id}"]`).click();
  await expect(page.locator(".v4-exp-sheet").getByTestId("exp-nomina")).toHaveText("Dijiste que es otra nómina: cuenta.");
});

test("★ la salida que llega después del SÍ se pregunta, y hasta entonces cuenta como contaba", async ({ page }) => {
  const q = await abre(page, [NOMINA, CAFE, LLEGA]);
  await expect(q.locator("[data-nq]")).toHaveCount(2);
  await q.getByTestId("nomina-si").click();
  await cuenta(page, UNA);
  await expect.poll(() => guardadas(page)).toBe(1);
  await recargaCon(page, "micartera_v3_exp", [SALE]);
  await expect(q).toHaveAttribute("data-tipo", "salida");
  await expect(q).toContainText("¿Salió de aquí esa nómina?");
  await expect(q.locator("[data-nq]")).toHaveCount(3);
  await cuenta(page, "entran 2.100,00 € − salen 1.600,00 €");
  await q.getByTestId("nomina-si").click();
  await expect(q).toHaveCount(0);
  await cuenta(page, UNA);
});

test("★ si el banco corrige el importe después del SÍ, vuelve a contar como antes y se pregunta otra vez", async ({ page }) => {
  const q = await abre(page, [NOMINA, CAFE, SALE, LLEGA]);
  await q.getByTestId("nomina-si").click();
  await cuenta(page, UNA);
  await expect.poll(() => guardadas(page)).toBe(1);
  await recargaCon(page, "micartera_v3_exp", [{ ...SALE, amount: 1800 }]);
  await cuenta(page, "entran 3.600,00 € − salen 1.900,00 €");
  await expect(q).toHaveAttribute("data-tipo", "llegada");
  await recargaCon(page, "micartera_v3_exp", [{ ...LLEGA, amount: -1800 }]);
  await cuenta(page, "entran 3.900,00 € − salen 1.900,00 €");
  await expect(q.locator("[data-nq]")).toHaveCount(3);
  await q.getByTestId("nomina-si").click();
  await expect(q).toHaveCount(0);
  await cuenta(page, UNA);
});

test("con varias, no elige por él: el SÍ espera a que marque cuál, y vale «Ninguna de estas»", async ({ page }) => {
  const otra = fila(5, "caixabank", "02", -1900, "NOMINA BETA SL", "ingreso"), sale2 = fila(6, "caixabank", "05", 1500, "TRANSFERENCIA A CASA", "otros");
  const q = await abre(page, [NOMINA, otra, CAFE, SALE, sale2, LLEGA]), si = q.getByTestId("nomina-si");
  await cuenta(page, "entran 5.500,00 € − salen 3.100,00 €");
  await expect(si).toBeDisabled();
  await q.locator(`[data-nq="${otra.id}"]`).click();
  await expect(q.locator(`[data-nq="${otra.id}"]`)).toHaveAttribute("aria-checked", "true");
  await expect(si).toBeDisabled();
  await q.getByTestId("nomina-ninguna").click();
  await si.click();
  await expect(q).toHaveCount(0);
  await cuenta(page, "entran 4.000,00 € − salen 3.100,00 €");
});

test("★ dos móviles con respuestas distintas: se enseña y cuenta como antes hasta que contesta", async ({ page }) => {
  const filas = [NOMINA, CAFE, SALE, LLEGA], q = await abre(page, filas);
  const dos = await dichoAntes(page, filas, [{ e: LLEGA.id, r: "si", n: NOMINA.id, s: SALE.id }, { e: LLEGA.id, r: "no" }]);
  await recargaCon(page, "micartera_v3", dos);
  await expect(q).toHaveAttribute("data-tipo", "conflicto");
  await expect(q.getByTestId("nomina-conflicto")).toBeVisible();
  await cuenta(page, ANTES);
  await q.getByTestId("nomina-si").click();
  await expect(q).toHaveCount(0);
  await cuenta(page, UNA);
});

for (const [lang, textSize] of [["es", "normal"], ["es", "huge"], ["en", "huge"], ["ca", "huge"]]) {
  test(`cabe en 320 px, con dianas de 44 px (${lang}, letra ${textSize})`, async ({ page }) => {
    const otra = fila(5, "caixabank", "02", -1900, "NOMINA BETA SL", "ingreso");
    const q = await abre(page, [NOMINA, otra, CAFE, SALE, LLEGA], { settings: { ...settings, lang, textSize } });
    await page.setViewportSize({ width: 320, height: 740 });
    if (textSize === "huge") await expect(page.locator("html")).toHaveClass(/hugetext/);
    await expect(q).toContainText({ es: "¿Es la misma nómina?", en: "Is it the same salary?", ca: "És la mateixa nòmina?" }[lang]);
    const r = await q.evaluate((el) => ({ ancho: el.scrollWidth <= el.clientWidth, pag: document.documentElement.scrollWidth <= innerWidth,
      altos: [...el.querySelectorAll("button")].map((b) => b.getBoundingClientRect().height), corta: [...el.querySelectorAll("button,.nq-f")].some((b) => b.scrollWidth > b.clientWidth + 1) }));
    expect(r).toMatchObject({ ancho: true, pag: true, corta: false });
    expect(Math.min(...r.altos)).toBeGreaterThanOrEqual(44);
  });
}
