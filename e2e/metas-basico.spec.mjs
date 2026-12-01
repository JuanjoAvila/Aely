import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, FIXTURE_NOW } from "./fixtures.mjs";

/* METAS › «LO BÁSICO» (diseño de Metas, e2e 9; filas y ficha desde la maqueta 29/11): el colchón y la Libertad con
   objetivo calculado del gasto real. Las dos son filas como las de «En marcha»; tocar la fila crea la meta y abre su
   ficha, que es donde están los ajustes (meses, tasa y qué cuentas forman el colchón).
   Reloj 26/09/2026: seis meses cerrados (marzo-agosto) de 905 € de súper + 95 € de comunidad = 1.000 €/mes.
   Colchón 3 meses = 3.000 €, 6 meses = 6.000 €. Libertad al 4 % = 300.000 €, al 3 % = 400.000 €. Cartera con un
   fondo (10.000 €, costó 8.000) y una acción (2.000 €, costó 2.400): 12.000 € = 10.400 puestos + 1.600 del mercado.
   Cuenta ahorro (solo en su caso) de 8.000 €: marcada sola por el nombre, el colchón cuenta su saldo con el objetivo de
   tope. Cifras inventadas (repo público). Con CAPTURAS=<dir> guarda las fotos a 360 px. */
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

const ficha = (page) => page.getByTestId("plan-meta-ficha");

test("colchón: la fila dice el objetivo, tocarla crea con lo que ya apartaba y la ficha cambia los meses", async ({ page }) => {
  await abre(page);
  const c = page.getByTestId("mb-emergencia");
  await expect(c.getByTestId("mb-cifra-emergencia")).toHaveText("0 €");
  await expect(c.getByTestId("mb-sub-emergencia")).toHaveText("de 6.000 € · 6 meses");
  await expect(c.getByTestId("mb-provisional")).toHaveCount(0);
  // Los ajustes ya no están en la pantalla: viven en la ficha.
  await expect(page.getByTestId("metas-basico").locator(".mb-chips")).toHaveCount(0);
  await foto(page, page.getByTestId("metas-basico"), "metas-basico-sin-crear");
  await c.click();
  await expect.poll(async () => (await metas(page)).filter((g) => g.kind === "emergencia").length).toBe(1);
  const g = (await metas(page)).find((x) => x.kind === "emergencia");
  expect([g.meses, g.monthly, g.target]).toEqual([6, 150, 6000]);
  const f = ficha(page);
  await expect(f).toBeVisible();
  await expect(f.getByTestId("goal-saved")).toHaveText("0 €");
  // Su única cuenta es la del día a día: no viene marcada y se le explica qué hacer; puede aportar a mano.
  await expect(f.getByTestId("mb-cuentas").locator('[data-cuenta="a:sb"]')).toHaveAttribute("aria-checked", "false");
  await expect(f.getByTestId("mb-c-nota")).toHaveText("Marca dónde guardas el colchón y su saldo contará solo.");
  await expect(f.locator('[data-act="ficha-aportar"]')).toBeVisible();
  await f.getByRole("radio", { name: "3 meses" }).click();
  await expect(f.locator(".rpt-hs")).toContainText("de 3.000 €");
  await expect.poll(async () => { const x = (await metas(page)).find((y) => y.kind === "emergencia"); return [x.meses, x.target]; }).toEqual([3, 3000]);
  await expect(f.getByTestId("mb-gasto-medio")).toContainText("1.000 €/mes");
  await expect(f.getByTestId("mb-gasto-medio")).toContainText("6 meses");
  // No se repite en «En marcha» y la cabecera suma su objetivo.
  await expect(page.locator('.rpt-row[data-goal-id="' + g.id + '"]')).toHaveCount(0);
  await expect(page.getByTestId("goals-summary")).toContainText("3.000");
  // Editar abre la hoja sin «Objetivo» (lo calcula la app).
  await f.locator('[data-act="ficha-editar"]').click();
  await expect(page.getByTestId("goal-add-form")).toBeVisible();
  await expect(page.getByTestId("goal-add-form")).not.toContainText("Objetivo");
});

test("colchón con la cuenta de ahorro: cuenta su saldo con el objetivo de tope y sin aportar a mano", async ({ page }) => {
  await abre(page, { accounts: estado.accounts.concat([{ id: "ah", ent: "openbank", name: "Cuenta ahorro", value: 8000, role: "fijos" }]) });
  const c = page.getByTestId("mb-emergencia");
  // 8.000 € en la cuenta, objetivo 6.000 €: lo que pasa del objetivo no es colchón.
  await expect(c.getByTestId("mb-cifra-emergencia")).toHaveText("6.000 €");
  await c.click();
  const f = ficha(page);
  await expect(f.getByTestId("goal-saved")).toHaveText("6.000 €");
  const cu = f.getByTestId("mb-cuentas");
  await expect(cu.locator('[data-cuenta="a:ah"]')).toHaveAttribute("aria-checked", "true");
  await expect(cu.locator('[data-cuenta="a:ah"]')).toContainText("8.000 €");
  await expect(cu.locator('[data-cuenta="a:sb"]')).toHaveAttribute("aria-checked", "false");
  await expect(f.getByTestId("mb-c-nota")).toHaveText("Lo que pase de 6.000 € no cuenta aquí.");
  await expect(f.locator('[data-act="ficha-aportar"]')).toHaveCount(0);
  await foto(page, f, "metas-ficha-colchon-cuentas");
  await f.getByRole("radio", { name: "3 meses" }).click();
  await expect(f.getByTestId("goal-saved")).toHaveText("3.000 €");
  await expect(f.getByTestId("mb-c-nota")).toHaveText("Lo que pase de 3.000 € no cuenta aquí.");
  // Desmarcarla la saca: lista vacía a propósito, el colchón vuelve a lo apartado a mano.
  await cu.locator('[data-cuenta="a:ah"]').click();
  await expect.poll(async () => (await metas(page)).find((y) => y.kind === "emergencia").cuentas).toEqual([]);
  await expect(cu.locator('[data-cuenta="a:ah"]')).toHaveAttribute("aria-checked", "false");
  await expect(f.getByTestId("goal-saved")).toHaveText("0 €");
  await expect(f.locator('[data-act="ficha-aportar"]')).toBeVisible();
});

test("libertad: la fila cuenta los meses que ya cubre la cartera, la ficha da el siguiente hito y cambia la tasa", async ({ page }) => {
  await abre(page);
  const l = page.getByTestId("mb-libertad");
  await expect(l.getByTestId("mb-cifra-libertad")).toHaveText("12.000 €");
  // 12.000 € de cartera con 1.000 €/mes de gasto: 12 meses cubiertos.
  // La misma ficha cuadrada con % que el colchón, hacia el siguiente hito (2 años): 12 de 24 = 50 %.
  await expect(l.getByTestId("mb-lib-nivel")).toHaveText("50%");
  await expect(l.getByTestId("mb-sub-libertad")).toHaveText("Ya cubre 12 meses de gastos · siguiente: 2 años");
  await l.click();
  await expect.poll(async () => (await metas(page)).filter((g) => g.kind === "libertad").map((g) => g.tasa)).toEqual([4]);
  const f = ficha(page);
  await expect(f.getByTestId("mb-lib-meses")).toHaveText("12");
  await expect(f.getByTestId("mb-lib-siguiente")).toHaveText("Siguiente: 2 años · faltan 12.000 €");
  await expect(f.getByTestId("mb-lib-camino")).toHaveText("4 % del camino · 12.000 € de 300.000 €");
  await expect(f.getByTestId("goal-saved")).toHaveText("12.000 €");
  await expect(f.getByTestId("mb-puesto")).toContainText("10.400 €");
  await expect(f.getByTestId("mb-mercado")).toContainText("+1.600 €");
  await expect(f.getByTestId("mb-en-cartera").locator('[data-tipo="fondo"]')).toContainText("10.000 €");
  await expect(f.getByTestId("mb-en-cartera").locator('[data-tipo="acciones"]')).toContainText("2.000 €");
  await expect(f.locator('[data-act="ficha-aportar"]')).toHaveCount(0);
  await expect(f.getByTestId("mb-cuentas")).toHaveCount(0);
  await f.getByRole("radio", { name: "3 %" }).click();
  await expect(f.getByTestId("mb-lib-camino")).toContainText("de 400.000 €");
  await expect.poll(async () => (await metas(page)).filter((g) => g.kind === "libertad").map((g) => g.tasa)).toEqual([3]);
  // Los meses cubiertos no dependen de la tasa: es la misma cartera y el mismo gasto.
  await expect(f.getByTestId("mb-lib-meses")).toHaveText("12");
  await foto(page, f, "metas-ficha-libertad");
  // La Libertad no suma a la cabecera de Metas (aplastaría el resto).
  await expect(page.getByTestId("goals-summary")).not.toContainText("400.000");
});

/* 30/11 (dueño): «lo cumplo en abr 2762, what?» y el aro «3,5 m» rompía la fila. Con 3.500 € de cartera y 1.000 €/mes de
   gasto la fila lleva la ficha cuadrada al 58 % del siguiente hito (6 meses); con 83 €/mes de ritmo para 296.500 € (casi
   300 años) la ficha no da fecha: dice que no llega y lo que haría falta para llegar en 40 años (296.500 / 480 = 618 €). */
test("libertad: % hacia el siguiente hito en la fila y, a un ritmo que no llega, sin año absurdo en la ficha", async ({ page }) => {
  await abre(page, { investments: [{ id: "f1", name: "Fondo indexado MSCI World", value: 3500, cost: 3000, cur: "EUR", ent: "myinvestor" }],
    goals: [{ id: "lib", kind: "libertad", tasa: 4, name: "Libertad", emoji: "🌅", target: 0, saved: 0, monthly: 83, deadline: null, done: false }] });
  const l = page.getByTestId("mb-libertad");
  await expect(l.getByTestId("mb-lib-nivel")).toHaveText("58%");
  await expect(l.getByTestId("mb-lib-nivel").locator("i")).toHaveAttribute("style", /height: 58%/);
  await expect(l.getByTestId("mb-sub-libertad")).toHaveText("Ya cubre 3,5 meses de gastos · siguiente: 6 meses");
  await expect(l.locator(".mb-ring")).toHaveCount(0);
  await l.click();
  const f = ficha(page);
  await expect(f.getByTestId("mb-lib-siguiente")).toHaveText("Siguiente: 6 meses · faltan 2.500 €");
  await expect(f).toContainText("A este ritmo no llega. En 40 años necesitarías 618 €/mes");
  // Ningún año de cuatro cifras más allá de 2100 en la ficha.
  expect(await f.innerText()).not.toMatch(/\b(2[1-9]\d\d|[3-9]\d{3})\b/);
  await foto(page, f, "metas-ficha-libertad-no-llega");
});

// 29/11: el aviso «datos del …» solo miraba la consulta de cotizaciones; si los brókers habían
// sincronizado después, avisaba de datos viejos que no lo eran. Manda la fecha más reciente.
test("libertad: brókers sincronizados hace 2 h y cotizaciones de hace 5 días → sin aviso de datos viejos", async ({ page }) => {
  const viejo = FIXTURE_NOW - 5 * 864e5, reciente = FIXTURE_NOW - 2 * 3600e3;
  await abre(page, { lastPriceSync: viejo, investments: inversiones.map((i) => Object.assign({}, i, { brokerAt: reciente })) });
  await expect(page.getByTestId("mb-libertad").getByTestId("mb-cifra-libertad")).toHaveText("12.000 €");
  await expect(page.getByTestId("mb-precios-viejos")).toHaveCount(0);
});

test("libertad: sin sincronización posterior, las cotizaciones de hace 5 días sí avisan", async ({ page }) => {
  await abre(page, { lastPriceSync: FIXTURE_NOW - 5 * 864e5 });
  await expect(page.getByTestId("metas-basico").getByTestId("mb-precios-viejos")).toBeVisible();
});

test("la ficha del colchón dice qué mes no tenía datos y qué banco no cuenta (rev-metas-dinero H3/H4)", async ({ page }) => {
  // Junio sin súper (banco caído) y 400 € de ocio en Revolut, que no es de gasto diario.
  const revo = [3, 4, 5, 6, 7, 8].map((m) => ({ id: "o" + m, date: "2026-0" + m + "-12T10:00:00.000Z", amount: 400, category: "ocio", merchant: "Cine " + m, ent: "revolut", source: "ob:revolut" }));
  await abre(page, { expenses: gastos.filter((e) => e.id !== "s6").concat(revo) });
  const c = page.getByTestId("mb-emergencia");
  await expect(c.getByTestId("mb-sub-emergencia")).toHaveText("de 6.000 € · 6 meses");
  await c.click();
  await expect.poll(async () => (await metas(page)).filter((g) => g.kind === "emergencia").length).toBe(1);
  const f = ficha(page);
  await expect(f.getByTestId("mb-gasto-medio")).toContainText("1.000 €/mes");
  await expect(f.getByTestId("mb-gasto-medio")).toContainText("5 meses");
  await expect(f.getByTestId("mb-gasto-medio")).toContainText("junio sin datos");
  await expect(f.getByTestId("mb-gasto-medio")).toContainText("No cuenta Revolut: no es de gasto diario");
});

test("libertad avisa si falta el cambio de una posición y no inventa su valor", async ({ page }) => {
  await abre(page, { investments: inversiones.concat([{ id: "j1", name: "Toyota", value: 100000, cost: 90000, cur: "JPY", ent: "myinvestor" }]) });
  await expect(page.getByTestId("mb-libertad").getByTestId("mb-cifra-libertad")).toHaveText("12.000 €");
  await expect(page.getByTestId("metas-basico").getByTestId("mb-aviso")).toHaveText(/Falta el cambio de 1 posición · cifra aproximada/);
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

/* 01/12 (dueño): «Ahorrado en metas 9.132 € de 18.544 €» no se entendía con el Colchón (8.157) y la Libertad (8.748) justo
   debajo, que suman otra cosa. La cabecera suma el Colchón (su efectivo, hasta su objetivo) y las metas propias; la
   Libertad no (su objetivo aplastaría al resto). Ahora lo dice tras «de X», en la misma línea. Aquí: colchón 6.000 de 6.000 (cuenta
   ahorro de 8.000 con tope) + Viaje 300 de 500 + Coche 0 de 1.000 = 6.300 de 7.500; la Libertad (12.000) no entra. */
test("cabecera de Metas: dice qué suma y cuadra con las metas de debajo", async ({ page }) => {
  await abre(page, { accounts: estado.accounts.concat([{ id: "ah", ent: "openbank", name: "Cuenta ahorro", value: 8000, role: "fijos" }]),
    goals: [{ id: "col", kind: "emergencia", meses: 6, name: "Colchón", emoji: "🛟", target: 6000, saved: 0, monthly: 0, deadline: null, done: false },
      { id: "lib", kind: "libertad", tasa: 4, name: "Libertad", emoji: "🌅", target: 0, saved: 0, monthly: 0, deadline: null, done: false },
      { id: "v", name: "Viaje", emoji: "✈️", target: 500, saved: 300, monthly: 0, deadline: null, done: false },
      { id: "k", name: "Coche", emoji: "🚗", target: 1000, saved: 0, monthly: 0, deadline: null, done: false }] });
  await expect(page.getByTestId("mb-cifra-emergencia")).toHaveText("6.000 €");
  await expect(page.getByTestId("mb-cifra-libertad")).toHaveText("12.000 €");
  const s = page.getByTestId("goals-summary");
  await expect(s.locator(".plan-summary-amount")).toHaveText("6.300 €");
  await expect(s.locator(".rpt-hs")).toHaveText("de 7.500 € · Colchón + 2 metas");
  // Una sola línea: una segunda haría saltar las pestañas al pasar de Recibos a Metas.
  expect(await s.locator(".rpt-hs").evaluate((e) => e.getBoundingClientRect().height < 2 * parseFloat(getComputedStyle(e).fontSize))).toBe(true);
  await foto(page, s, "metas-cabecera-que-suma");
});

test("Inicio cuenta el colchón y la Libertad igual que Plan: mismo objetivo, lo ahorrado y %", async ({ page }) => {
  // Feedback 1/12/2026: Inicio leía el objetivo guardado (16.000 € el colchón, 0 € la Libertad → «¡Conseguida!») y
  // Plan el calculado del gasto. Colchón 6 meses = 6.000 € con 4.500 € en la cuenta de ahorro (75 %); Libertad al
  // 4 % = 300.000 € con 12.000 € de cartera (4 %).
  const goals = [{ id: "col", kind: "emergencia", name: "Colchón", emoji: "🛟", meses: 6, target: 16000, saved: 700, monthly: 150 },
    { id: "lib", kind: "libertad", name: "Libertad", emoji: "🌅", tasa: 4, target: 0, saved: 0 }];
  await installFixtureClock(page);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, Object.assign({}, estado, { goals,
    accounts: estado.accounts.concat([{ id: "ah", ent: "openbank", name: "Cuenta ahorro", value: 4500, role: "fijos" }]) }));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  const col = page.locator('.page-live [data-inicio-meta="col"]'), lib = page.locator('.page-live [data-inicio-meta="lib"]');
  await expect(col).toContainText("4.500 € de 6.000 €");
  await expect(col.locator(".v4-goal-pct")).toHaveText("75%");
  await expect(lib).toContainText("12.000 € de 300.000 €");
  await expect(lib.locator(".v4-goal-pct")).toHaveText("4%");
  await expect(lib).not.toContainText("Conseguida");
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator('.v4-seg-btn[data-seg="metas"]').click();
  await page.getByTestId("mb-emergencia").click();
  const f = ficha(page);
  await expect(f.getByTestId("goal-saved")).toHaveText("4.500 €");
  await expect(f.locator(".rpt-hs")).toHaveText("de 6.000 € · 75%");
});
