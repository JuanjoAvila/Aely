import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, FIXTURE_NOW } from "./fixtures.mjs";

/* METAS › «LO BÁSICO» (diseño de Metas, e2e 9): el colchón y la Libertad con objetivo calculado del gasto real.
   Reloj 26/09/2026: seis meses cerrados (marzo-agosto) de 905 € de súper + 95 € de comunidad = 1.000 €/mes.
   Colchón 3 meses = 3.000 €, 6 meses = 6.000 €. Libertad al 4 % = 300.000 €, al 3 % = 400.000 €. Cartera con un
   fondo (10.000 €, costó 8.000) y una acción (2.000 €, costó 2.400): 12.000 € = 10.400 puestos + 1.600 del mercado.
   Cifras inventadas (repo público). Con CAPTURAS=<dir> guarda las fotos a 360 px. */
test.use({ viewport: { width: 360, height: 800 } });
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const mes = (m) => [
  { id: "s" + m, date: "2026-0" + m + "-10T10:00:00.000Z", amount: 905, category: "super", merchant: "Súper " + m, ent: "sabadell", source: "manual" },
  { id: "n" + m, date: "2026-0" + m + "-02T10:00:00.000Z", amount: -3000, category: "ingreso", merchant: "Nómina Empresa SL", ent: "sabadell", source: "manual" }];
const gastos = [3, 4, 5, 6, 7, 8].flatMap(mes);
const inversiones = [
  { id: "f1", name: "Fondo indexado MSCI World", value: 10000, cost: 8000, cur: "EUR", ent: "myinvestor" },
  { id: "s1", name: "Apple", value: 2000, cost: 2400, cur: "EUR", ent: "myinvestor" }];
const aportaciones = [{ id: "e1", name: "Colchón", amount: 150, ent: "", bolsa: "emergencia" },
  { id: "p1", name: "Viaje", amount: 80, ent: "", bolsa: "propia" }];
const estado = { __seedOnce: true, bankTx: [], flows: [], oneoffs: [], settings, budget: 1200, debts: [], goals: [], reservaLog: [],
  fixed: [{ id: "r1", name: "Comunidad", amount: 95, freq: "mes", day: 28, account: "sabadell" }],
  accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 2380, role: "diario", spendFrom: true }],
  expenses: gastos, investments: inversiones, aportaciones };
const foto = async (page, loc, nombre) => { if (process.env.CAPTURAS) { await page.waitForTimeout(700); await loc.screenshot({ path: process.env.CAPTURAS + "/" + nombre + ".png" }); } };
const metas = (page) => page.evaluate(() => (JSON.parse(localStorage.getItem("micartera_v3") || "{}").goals || []));
async function abre(page, extra) {
  await installFixtureClock(page);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, Object.assign({}, estado, extra || {}));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator('.v4-seg-btn[data-seg="metas"]').click();
  await expect(page.getByTestId("metas-basico")).toBeVisible();
}

test("colchón: cifra con 3 y 6 meses, crear con lo que ya apartaba y cambiar sin teclear objetivo", async ({ page }) => {
  await abre(page);
  const c = page.getByTestId("mb-emergencia");
  await expect(c.getByTestId("mb-cifra-emergencia")).toHaveText("6.000 €");
  await expect(c.getByTestId("mb-ya-apartas")).toHaveText(/Ya apartas 150 €\/mes para emergencias/);
  await expect(c.getByTestId("mb-provisional")).toHaveCount(0);
  await foto(page, page.getByTestId("metas-basico"), "metas-basico-sin-crear");
  await c.getByRole("radio", { name: "3 meses" }).click();
  await expect(c.getByTestId("mb-cifra-emergencia")).toHaveText("3.000 €");
  await c.locator('[data-act="mb-crear-emergencia"]').click();
  await expect.poll(async () => (await metas(page)).filter((g) => g.kind === "emergencia").length).toBe(1);
  const g = (await metas(page)).find((x) => x.kind === "emergencia");
  expect([g.meses, g.monthly, g.target]).toEqual([3, 150, 3000]);
  await expect(c.getByTestId("mb-objetivo-emergencia")).toHaveText("de 3.000 €");
  await c.getByRole("radio", { name: "6 meses" }).click();
  await expect(c.getByTestId("mb-objetivo-emergencia")).toHaveText("de 6.000 €");
  await expect.poll(async () => { const x = (await metas(page)).find((y) => y.kind === "emergencia"); return [x.meses, x.target]; }).toEqual([6, 6000]);
  // No se repite en «En marcha» y la cabecera suma su objetivo.
  await expect(page.locator('.rpt-row[data-goal-id="' + g.id + '"]')).toHaveCount(0);
  await expect(page.getByTestId("goals-summary")).toContainText("6.000");
  // La ficha: gasto medio y sin «Editar objetivo»; editar abre la hoja con lo ahorrado como campo grande.
  await c.locator('[data-act="mb-open"]').click();
  const f = page.getByTestId("plan-meta-ficha");
  await expect(f.getByTestId("mb-gasto-medio")).toContainText("1.000 €/mes");
  await expect(f.getByTestId("mb-gasto-medio")).toContainText("6 meses");
  await f.locator('[data-act="ficha-editar"]').click();
  await expect(page.getByTestId("goal-add-form")).toBeVisible();
  await expect(page.getByTestId("goal-add-form")).not.toContainText("Objetivo");
});

test("libertad: la cartera entera a mercado (fondos y acciones), tasa 4 → 3 % y ficha «Puesto por ti / El mercado»", async ({ page }) => {
  await abre(page);
  const l = page.getByTestId("mb-libertad");
  await expect(l.getByTestId("mb-cifra-libertad")).toHaveText("12.000 €");
  await expect(l.getByTestId("mb-objetivo-libertad")).toHaveText("de 300.000 €");
  await expect(l.getByTestId("mb-ley")).toContainText("Puesto por ti 10.400 €");
  await expect(l.getByTestId("mb-ley")).toContainText("El mercado +1.600 €");
  await l.getByRole("radio", { name: "3 %" }).click();
  await expect(l.getByTestId("mb-objetivo-libertad")).toHaveText("de 400.000 €");
  await l.locator('[data-act="mb-crear-libertad"]').click();
  await expect.poll(async () => (await metas(page)).filter((g) => g.kind === "libertad").map((g) => g.tasa)).toEqual([3]);
  await foto(page, page.getByTestId("metas-basico"), "metas-basico-creadas");
  // La Libertad no suma a la cabecera de Metas (aplastaría el resto).
  await expect(page.getByTestId("goals-summary")).not.toContainText("400.000");
  await l.locator('[data-act="mb-open"]').click();
  const f = page.getByTestId("plan-meta-ficha");
  await expect(f.getByTestId("goal-saved")).toHaveText("12.000 €");
  await expect(f.getByTestId("mb-puesto")).toContainText("10.400 €");
  await expect(f.getByTestId("mb-mercado")).toContainText("+1.600 €");
  await expect(f.getByTestId("mb-en-cartera").locator('[data-tipo="fondo"]')).toContainText("10.000 €");
  await expect(f.getByTestId("mb-en-cartera").locator('[data-tipo="acciones"]')).toContainText("2.000 €");
  await expect(f.locator('[data-act="ficha-aportar"]')).toHaveCount(0);
  await f.getByRole("radio", { name: "4 %" }).click();
  await expect(f).toContainText("de 300.000 €");
  await foto(page, f, "metas-ficha-libertad");
});

// 29/11: el aviso «datos del …» solo miraba la consulta de cotizaciones; si los brókers habían
// sincronizado después, avisaba de datos viejos que no lo eran. Manda la fecha más reciente.
test("libertad: brókers sincronizados hace 2 h y cotizaciones de hace 5 días → sin aviso de datos viejos", async ({ page }) => {
  const viejo = FIXTURE_NOW - 5 * 864e5, reciente = FIXTURE_NOW - 2 * 3600e3;
  await abre(page, { lastPriceSync: viejo, investments: inversiones.map((i) => Object.assign({}, i, { brokerAt: reciente })) });
  const l = page.getByTestId("mb-libertad");
  await expect(l.getByTestId("mb-cifra-libertad")).toHaveText("12.000 €");
  await expect(page.getByTestId("mb-precios-viejos")).toHaveCount(0);
});

test("libertad: sin sincronización posterior, las cotizaciones de hace 5 días sí avisan", async ({ page }) => {
  await abre(page, { lastPriceSync: FIXTURE_NOW - 5 * 864e5 });
  await expect(page.getByTestId("mb-libertad").getByTestId("mb-precios-viejos")).toBeVisible();
});

test("la ficha del colchón dice qué mes no tenía datos y qué banco no cuenta (rev-metas-dinero H3/H4)", async ({ page }) => {
  // Junio sin súper (banco caído) y 400 € de ocio en Revolut, que no es de gasto diario.
  const revo = [3, 4, 5, 6, 7, 8].map((m) => ({ id: "o" + m, date: "2026-0" + m + "-12T10:00:00.000Z", amount: 400, category: "ocio", merchant: "Cine " + m, ent: "revolut", source: "ob:revolut" }));
  await abre(page, { expenses: gastos.filter((e) => e.id !== "s6").concat(revo) });
  const c = page.getByTestId("mb-emergencia");
  await expect(c.getByTestId("mb-cifra-emergencia")).toHaveText("6.000 €");
  await c.locator('[data-act="mb-crear-emergencia"]').click();
  await expect.poll(async () => (await metas(page)).filter((g) => g.kind === "emergencia").length).toBe(1);
  await c.locator('[data-act="mb-open"]').click();
  const f = page.getByTestId("plan-meta-ficha");
  await expect(f.getByTestId("mb-gasto-medio")).toContainText("1.000 €/mes");
  await expect(f.getByTestId("mb-gasto-medio")).toContainText("5 meses");
  await expect(f.getByTestId("mb-gasto-medio")).toContainText("junio sin datos");
  await expect(f.getByTestId("mb-gasto-medio")).toContainText("No cuenta Revolut: no es de gasto diario");
});

test("libertad avisa si falta el cambio de una posición y no inventa su valor", async ({ page }) => {
  await abre(page, { investments: inversiones.concat([{ id: "j1", name: "Toyota", value: 100000, cost: 90000, cur: "JPY", ent: "myinvestor" }]) });
  const l = page.getByTestId("mb-libertad");
  await expect(l.getByTestId("mb-cifra-libertad")).toHaveText("12.000 €");
  await expect(l.getByTestId("mb-aviso")).toHaveText(/Falta el cambio de 1 posición · cifra aproximada/);
});

test("bolsa vieja: se ofrece como meta, abre la hoja rellena y la × la descarta para siempre", async ({ page }) => {
  await abre(page);
  const of = page.getByTestId("metas-ofertas");
  await expect(of.locator('[data-act="mb-oferta"]')).toHaveText(/Crear meta «Viaje» con 80 €\/mes/);
  await foto(page, of, "metas-oferta-bolsa");
  await of.locator('[data-act="mb-oferta"]').click();
  const hoja = page.getByTestId("goal-add-form");
  await expect(hoja).toBeVisible();
  await expect(hoja.locator("input").first()).toHaveValue("Viaje");
  await hoja.locator(".pr6-back").click();
  await expect(hoja).toHaveCount(0);
  // Nada se creó solo.
  expect((await metas(page)).length).toBe(0);
  await of.locator('[data-act="mb-oferta-x"]').click();
  await expect(page.getByTestId("metas-ofertas")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem("micartera_v3") || "{}").settings || {}).bolsasOfrecidas)).toEqual(["p1"]);
});
