import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosRoot, gastosCifra, gastosEstado, gastosSeccion } from "./fixtures.mjs";

/* EL CALENDARIO DE SUSCRIPCIONES (Gastos › Suscripciones, 23/12/2026). Lo que cambia dinero: qué suma el mes, qué va
   dentro de un recibo sin sumar, y que cada respuesta de las fichas guarde lo que dice y se pueda deshacer. Cada prueba
   abre la pantalla y mira el DOM y lo guardado. Reloj de las fixtures: 26/9/2026. */

test.beforeEach(async ({ page }) => { await installFixtureClock(page); });
test.use({ viewport: { width: 412, height: 915 }, hasTouch: true });

const cargo = (id, ymd, amount, merchant, category) =>
  ({ id, date: ymd + "T12:00:00Z", amount, category, merchant, source: "ob", ent: "trade_republic" });
const serie = (id, merchant, dias, amount, category) => dias.map((d, i) => cargo(id + i, d, amount, merchant, category));
const meses = (dia, ...ms) => ms.map((m) => `2026-0${m}-${dia}`);
const SET = 2026 * 12 + 8;
const base = {
  budget: 1000,
  settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["trade_republic"] },
  accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "ambos", spendFrom: true }],
  fixed: [
    { id: "mov", name: "Móvil", amount: 25, freq: "mes", day: 28, account: "trade_republic", category: "telefonia" },
    { id: "luz", name: "Luz", amount: 60, freq: "mes", day: 11, account: "trade_republic", category: "luz" },
    { id: "sp", name: "Spotify", amount: 10.99, freq: "mes", day: 30, account: "trade_republic", category: "suscripciones" },
  ],
  subsDentro: [{ id: "d1", nombre: "Vídeo", category: "suscripciones", recibo: "mov", desde: SET - 3 }],
  expenses: [].concat(
    serie("nf", "Netflix", meses("14", 6, 7, 8, 9), 12.99, "suscripciones"),
    serie("ic", "iCloud", meses("28", 5, 6, 7, 8), 2.99, "suscripciones"),
    serie("cl", "Taller Barro", meses("29", 6, 7, 8), 30, "otros")),
};

async function abre(page, overrides = {}) {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await seedLoggedInDashboard(page, { ...base, ...overrides });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosCifra(page)).toBeVisible();
  await gastosSeccion(page, "subs");
  return errores;
}
const panel = (page) => gastosRoot(page).locator('[data-gx-secc="subs"]');
const cal = (page) => panel(page).getByTestId("sub-cal");
const listo = (page) => expect(panel(page).locator('[data-cal][data-listo="1"]')).toBeVisible();
const lista = (page) => panel(page).getByTestId("sub-lista");
const filas = (page) => lista(page).getByTestId("sub-fila");
const fila = (page, nombre) => filas(page).filter({ hasText: nombre });
const nombres = (page) => filas(page).locator(".cs-nm");
const ficha = (page) => page.locator('[data-sheet="sub-ficha"]');
const accion = (page, k) => ficha(page).locator(`[data-sub-accion="${k}"]`);
const aviso = (page) => page.getByTestId("sub-aviso");
const globo = (page) => gastosRoot(page).getByTestId("gastos-subs-globo");
const guardado = (page) => page.evaluate(() => mcLoadRaw(mcStateKey()));
const flecha = (page, nombre) => cal(page).getByRole("button", { name: nombre }).click();
const deshaz = (page) => aviso(page).getByRole("button", { name: "Deshacer" }).click();
/** Abre la ficha de una y espera a que esté quieta: la hoja sube con animación. */
async function abreFicha(page, nombre) {
  await fila(page, nombre).click();
  await expect(ficha(page).locator("h1")).toHaveText(nombre);
}

test("el mes en curso suma lo que queda por pagar; lo que va en un recibo sale sin importe y sin sumar", async ({ page }) => {
  const errores = await abre(page);
  await listo(page);
  // iCloud 2,99 + Taller 30 + Spotify 10,99. Ni Netflix (ya pagada) ni el Vídeo del móvil.
  await expect(gastosCifra(page)).toHaveText("43,98 €");
  await expect(gastosEstado(page)).toContainText("por pagar en septiembre");
  await expect(lista(page).locator("h2")).toHaveText("Próximas");
  // Primero la que pide respuesta; las demás, por su día.
  await expect(nombres(page)).toHaveText(["Taller Barro", "iCloud", "Vídeo", "Spotify"]);
  await expect(fila(page, "Vídeo")).toContainText("va con Móvil");
  await expect(fila(page, "Vídeo")).not.toContainText("€");
  await expect(fila(page, "Taller Barro")).toContainText("Por revisar");
  await expect(globo(page)).toHaveText("1");
  await expect(cal(page).locator("[data-d]")).toHaveCount(4);   // 14, 28, 29 y 30
  expect(errores).toEqual([]);
});

test("un cobro que no es el precio del recibo sale aparte y el recibo sigue por pagar, como en Plan", async ({ page }) => {
  const errores = await abre(page, {
    fixed: [{ id: "nf", name: "Netflix", amount: 13.49, freq: "mes", day: 20, account: "trade_republic", category: "suscripciones" }],
    subsDentro: [],
    expenses: [].concat(serie("nf", "Netflix", meses("20", 6, 7), 12.99, "suscripciones"),
      cargo("nf8", "2026-08-20", 13.49, "Netflix", "suscripciones"), cargo("nf9", "2026-09-20", 13.99, "Netflix", "suscripciones")),
  });
  await listo(page);
  await expect(gastosCifra(page)).toHaveText("13,49 €");
  await expect(gastosEstado(page)).toContainText("por pagar en septiembre");
  await expect(filas(page)).toHaveCount(2);
  const aparte = filas(page).filter({ hasText: "13,99" }), recibo = filas(page).filter({ hasText: "13,49" });
  await expect(aparte).toContainText("cobro aparte");
  await expect(aparte).not.toContainText("pagada");
  await expect(recibo).toHaveCount(1);
  await expect(recibo).not.toContainText("pagada");
  const plan = await page.evaluate(() => planChargesMonth(mcLoadRaw(mcStateKey()), 9, 2026, 26).pendingBills.filter((b) => String(b.id).startsWith("fixed_")).map((b) => b.amount));
  expect(plan).toEqual([13.49]);
  expect(errores).toEqual([]);
});

test("las flechas pasan de mes: el pasado dice lo pagado y el que viene lo que toca", async ({ page }) => {
  const errores = await abre(page);
  await listo(page);
  await flecha(page, "Mes anterior");
  await expect(lista(page).locator("h2")).toHaveText("Agosto");
  await expect(gastosCifra(page)).toHaveText("45,98 €");
  await expect(gastosEstado(page)).toContainText("pagado en agosto");
  await expect(fila(page, "Netflix")).toContainText("✓ pagada");
  await flecha(page, "Mes siguiente");
  await expect(lista(page).locator("h2")).toHaveText("Próximas");
  await flecha(page, "Mes siguiente");
  await expect(lista(page).locator("h2")).toHaveText("Octubre");
  await expect(gastosCifra(page)).toHaveText("56,97 €");
  await expect(gastosEstado(page)).toContainText("por pagar en octubre");
  expect(errores).toEqual([]);
});

test("varios toques seguidos en la flecha llevan al mes que toca y la cifra es la de ese mes", async ({ page }) => {
  await abre(page);
  await listo(page);
  const f = await cal(page).getByRole("button", { name: "Mes siguiente" }).elementHandle();
  for (let i = 0; i < 4; i++) { await f.evaluate((e) => e.click()); await page.waitForTimeout(90); }
  await expect(lista(page).locator("h2")).toHaveText("Enero");
  await expect(gastosEstado(page)).toContainText("por pagar en enero");
  await expect(gastosCifra(page)).toHaveText("56,97 €");
});

/** Arrastra de verdad por encima del calendario: `dx` negativo pasa al mes siguiente. */
async function arrastra(page, dx) {
  const c = await cal(page).boundingBox(), y = c.y + c.height * 0.6, x = c.x + (dx < 0 ? c.width * 0.85 : c.width * 0.2);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let i = 1; i <= 12; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + (dx * i) / 12, y }] });
    await page.waitForTimeout(16);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

test("con el dedo se pasa la hoja y no se cambia de pestaña; un gesto corto la devuelve", async ({ page }) => {
  await abre(page);
  await listo(page);
  await arrastra(page, -260);
  await expect(lista(page).locator("h2")).toHaveText("Octubre");
  await expect(gastosCifra(page)).toHaveText("56,97 €");
  await expect(page.locator(".botnav-tab.active")).toHaveAttribute("data-tour", "gastos");
  await arrastra(page, 260);
  await expect(lista(page).locator("h2")).toHaveText("Próximas");
  await arrastra(page, -24);
  await page.waitForTimeout(700);
  await expect(lista(page).locator("h2")).toHaveText("Próximas");
  await expect(gastosCifra(page)).toHaveText("43,98 €");
  await expect(page.locator(".botnav-tab.active")).toHaveAttribute("data-tour", "gastos");
});

test("tocar un día enseña lo de ese día, y tocarlo otra vez vuelve al mes", async ({ page }) => {
  await abre(page);
  await listo(page);
  const d28 = cal(page).locator('[data-d="28"]');
  await expect(d28).toHaveAttribute("aria-label", /28 de septiembre: .*iCloud 2,99/);
  await d28.click();
  await expect(lista(page).locator("h2")).toHaveText(/^Lunes,? 28 de septiembre$/);
  await expect(nombres(page)).toHaveCount(2);
  await d28.click();
  await expect(lista(page).locator("h2")).toHaveText("Próximas");
});

test("la «i» abre qué significa cada marca; atrás la cierra sin salir de Suscripciones", async ({ page }) => {
  await abre(page);
  await gastosRoot(page).getByTestId("subs-info").click();
  const hoja = page.locator('[data-sheet="sub-info"]');
  await expect(hoja.locator("h1")).toBeFocused();
  await expect(hoja.locator(".cs-clave")).toHaveText([/Hoy$/, /Pagada$/, /Por revisar$/, /Viene en un recibo$/]);
  await page.goBack();
  await expect(hoja).toHaveCount(0);
  await expect(gastosRoot(page)).toHaveAttribute("data-secc", "subs");
});

for (const [k, tipo, avisa] of [["sub", "sub", "Taller Barro, en Suscripciones"], ["recibos", "recibo", "Taller Barro, en Recibos"]]) {
  test(`¿Qué es?: «${k}» la apunta en Recibos con lo que cobra, y Deshacer la devuelve`, async ({ page }) => {
    await abre(page);
    await abreFicha(page, "Taller Barro");
    await expect(ficha(page).locator(".cs-hist b")).toHaveText(["30,00 €", "30,00 €", "30,00 €"]);
    await accion(page, k).click();
    await expect(aviso(page)).toContainText(avisa);
    await expect(ficha(page)).toHaveCount(0);
    await expect.poll(async () => (await guardado(page)).fixed.find((f) => f.name === "Taller Barro") || null)
      .toMatchObject({ amount: 30, freq: "mes", day: 29, account: "trade_republic" });
    // Qué es va aparte: en el propio recibo lo borraba un móvil sin actualizar.
    await expect.poll(async () => { const s = await guardado(page), f = s.fixed.find((f) => f.name === "Taller Barro"); return (s.subsDentro || []).filter((d) => d.fijo === f.id).map((d) => d.tipo); }).toEqual([tipo]);
    await expect(globo(page)).toHaveCount(0);
    // Un recibo sale del calendario y deja de sumar; una suscripción se queda con lo mismo.
    await expect(fila(page, "Taller Barro")).toHaveCount(k === "sub" ? 1 : 0);
    await expect(gastosCifra(page)).toHaveText(k === "sub" ? "43,98 €" : "13,98 €");
    await deshaz(page);
    await expect.poll(async () => (await guardado(page)).fixed.length).toBe(3);
    await expect.poll(async () => ((await guardado(page)).subsDentro || []).filter((d) => d.tipo).length).toBe(0);
    await expect(globo(page)).toHaveText("1");
    await expect(gastosCifra(page)).toHaveText("43,98 €");
  });
}

test("¿Qué es?: «Gasto suelto» la descarta con las dos claves y se puede deshacer", async ({ page }) => {
  await abre(page);
  await abreFicha(page, "Taller Barro");
  await accion(page, "no").click();
  await expect(aviso(page)).toContainText("Taller Barro, gasto suelto");
  await expect(fila(page, "Taller Barro")).toHaveCount(0);
  await expect(gastosCifra(page)).toHaveText("13,98 €");
  // La de siempre es la que lee un móvil sin actualizar.
  await expect.poll(async () => (await guardado(page)).subsDismissed || []).toEqual(["taller barro", "taller barro#3000"]);
  expect((await guardado(page)).expenses).toHaveLength(base.expenses.length);
  await deshaz(page);
  await expect(fila(page, "Taller Barro")).toHaveCount(1);
  await expect.poll(async () => (await guardado(page)).subsDismissed || []).toEqual([]);
});

test("de baja una del banco: deja de esperarse, lo pagado se queda, y se puede deshacer", async ({ page }) => {
  await abre(page);
  await listo(page);
  await abreFicha(page, "iCloud");
  await accion(page, "baja").click();
  await expect(aviso(page)).toContainText("iCloud, de baja");
  await expect(fila(page, "iCloud")).toHaveCount(0);
  await expect(gastosCifra(page)).toHaveText("40,99 €");
  await expect.poll(async () => (await guardado(page)).subsBaja || {}).toEqual({
    icloud: Date.parse("2026-08-28T12:00:00Z"), "icloud#299": Date.parse("2026-08-28T12:00:00Z") });
  await flecha(page, "Mes anterior");
  await expect(gastosCifra(page)).toHaveText("45,98 €");
  await expect(fila(page, "iCloud")).toContainText("✓ pagada");
  await deshaz(page);
  await expect.poll(async () => (await guardado(page)).subsBaja || {}).toEqual({});
});

test("de baja una que está en Recibos: avisa de que cambia el Plan, cancelar no toca nada y Deshacer la devuelve", async ({ page }) => {
  await abre(page);
  await abreFicha(page, "Spotify");
  await accion(page, "baja").click();
  const dlg = page.locator(".askback");
  await expect(dlg).toContainText("También se quita de tus recibos, así que cambia lo que cuenta el Plan.");
  await dlg.locator(".btn-ghost").click();
  await expect(dlg).toHaveCount(0);
  expect((await guardado(page)).fixed).toHaveLength(3);
  await expect(fila(page, "Spotify")).toHaveCount(1);
  await expect(ficha(page)).toHaveCount(0);
  await abreFicha(page, "Spotify");
  await accion(page, "baja").click();
  await dlg.locator(".btn-primary").click();
  await expect(aviso(page)).toContainText("Spotify, de baja");
  await expect(fila(page, "Spotify")).toHaveCount(0);
  await expect(gastosCifra(page)).toHaveText("32,99 €");
  await expect.poll(async () => (await guardado(page)).fixed.map((f) => f.id)).toEqual(["mov", "luz"]);
  await deshaz(page);
  await expect(fila(page, "Spotify")).toHaveCount(1);
  await expect.poll(async () => (await guardado(page)).fixed.map((f) => f.id).sort()).toEqual(["luz", "mov", "sp"]);
});

test("«Es un recibo» la pasa de lado sin tocar importe ni cuenta, y desde su ficha en Plan vuelve", async ({ page }) => {
  await abre(page);
  await abreFicha(page, "Spotify");
  await accion(page, "recibos").click();
  await expect(aviso(page)).toContainText("Spotify, en Recibos");
  await expect(fila(page, "Spotify")).toHaveCount(0);
  await expect.poll(async () => (await guardado(page)).subsDentro.filter((d) => d.fijo === "sp").map((d) => d.tipo)).toEqual(["recibo"]);
  expect((await guardado(page)).fixed.find((f) => f.id === "sp")).toMatchObject(base.fixed[2]);
  // El camino contrario, en la ficha del recibo.
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.getByTestId("plan-due").getByText("Spotify").first().click();
  await page.locator('[data-act="es-sub"]').click();
  await expect.poll(async () => (await guardado(page)).subsDentro.filter((d) => d.fijo === "sp").map((d) => d.tipo)).toEqual(["sub"]);
  expect((await guardado(page)).fixed.find((f) => f.id === "sp")).toMatchObject(base.fixed[2]);
});

test("el «+» apunta una que viene en un recibo: sale su día, sin importe, y se puede quitar", async ({ page }) => {
  await abre(page, { subsDentro: [] });
  await listo(page);
  await lista(page).getByRole("button", { name: "Añadir una que viene en un recibo" }).click();
  await page.locator('[data-sheet="sub-nueva"]').getByRole("button", { name: "Música" }).click();
  // Los que se pueden elegir son recibos: una suscripción no lleva otra dentro.
  await expect(ficha(page).locator(".cs-pill")).toHaveText([/Móvil$/, /Luz$/]);
  await ficha(page).getByRole("button", { name: "Móvil" }).click();
  await expect(aviso(page)).toContainText("Música va con Móvil");
  await expect(fila(page, "Música")).toContainText("va con Móvil");
  await expect(gastosCifra(page)).toHaveText("43,98 €");
  await expect.poll(async () => (await guardado(page)).subsDentro || []).toMatchObject([{ nombre: "Música", recibo: "mov", desde: SET }]);
  await abreFicha(page, "Música");
  await ficha(page).locator(".cs-pill.si").click();              // enseña los demás recibos
  await ficha(page).locator(".cs-pill.si").click();              // y tocar el suyo la saca
  await expect(aviso(page)).toContainText("Música, quitada");
  await expect(fila(page, "Música")).toHaveCount(0);
  await deshaz(page);
  await expect(fila(page, "Música")).toHaveCount(1);
});

test("la que se cobra suelta y además viene en un recibo: «La pagas dos veces», una sola fila, y «Son distintas» las separa", async ({ page }) => {
  await abre(page, { subsDentro: [{ id: "d2", nombre: "iCloud", category: "suscripciones", recibo: "mov", desde: SET - 3 }] });
  await expect(fila(page, "iCloud")).toHaveCount(1);
  await expect(fila(page, "iCloud")).toContainText("La pagas dos veces");
  await expect(gastosCifra(page)).toHaveText("43,98 €");
  await expect(globo(page)).toHaveText("2");
  await abreFicha(page, "iCloud");
  await expect(ficha(page)).toContainText("Ya va con Móvil");
  await accion(page, "distintas").click();
  await expect(fila(page, "iCloud")).toHaveCount(2);
  await expect(globo(page)).toHaveText("1");
  await expect(gastosCifra(page)).toHaveText("43,98 €");
  await deshaz(page);
  await expect(fila(page, "iCloud")).toHaveCount(1);
  // Dejar la suelta se queda con la del recibo.
  await abreFicha(page, "iCloud");
  await accion(page, "baja").click();
  await expect(aviso(page)).toContainText("iCloud, solo con Móvil");
  await expect(fila(page, "iCloud")).toContainText("va con Móvil");
  await expect(gastosCifra(page)).toHaveText("40,99 €");
});

test("«¿Es la misma?»: con duda salen las dos y suman; decir que sí las une y Deshacer las separa", async ({ page }) => {
  await abre(page, {
    fixed: base.fixed.concat([{ id: "mi", name: "Mi musica", amount: 7.5, freq: "mes", day: 29, account: "trade_republic", category: "suscripciones" }]),
    expenses: base.expenses.concat(serie("mu", "GC RE MUSICA EJ SL", meses("29", 6, 7, 8), 7.5, "suscripciones")),
  });
  await expect(gastosCifra(page)).toHaveText("58,98 €");
  await fila(page, "MUSICA EJ").click();
  await expect(ficha(page)).toContainText("¿Es la misma que «Mi musica»?");
  await accion(page, "misma").click();
  await expect(aviso(page)).toContainText("Es la misma");
  await expect(fila(page, "MUSICA EJ")).toHaveCount(0);
  await expect(gastosCifra(page)).toHaveText("51,48 €");
  await deshaz(page);
  await expect(gastosCifra(page)).toHaveText("58,98 €");
  await fila(page, "MUSICA EJ").click();
  await accion(page, "otra").click();
  await expect(fila(page, "MUSICA EJ")).toHaveCount(1);
  await fila(page, "MUSICA EJ").click();
  await expect(ficha(page)).not.toContainText("¿Es la misma");
  await expect(gastosCifra(page)).toHaveText("58,98 €");
});

/* Entrar en «Deudas y Metas» se atascaba con la CPU x6 (23/12/2026): Gastos se repinta al cambiar de pestaña y el calendario
   montaba sus fechas y volvía a leer los estilos de la página dentro del toque. Se cuenta el trabajo, no los milisegundos. */
test("al ir a Plan, el calendario que no se ve no monta fechas ni lee estilos", async ({ page }) => {
  await page.addInitScript(() => {
    window.__cal = null;
    const cuenta = (o, k) => { const de = o[k]; o[k] = function () { if (window.__cal && /calendario-subs/.test(new Error().stack)) window.__cal.push(k); return de.apply(this, arguments); }; };
    cuenta(Date.prototype, "toLocaleDateString"); cuenta(window, "getComputedStyle");
  });
  await abre(page); await listo(page); await page.waitForTimeout(800);
  const cuenta = async (hace) => {
    await page.evaluate(() => { window.__cal = []; }); await hace(); await page.waitForTimeout(900);
    return page.evaluate(() => { const l = window.__cal; window.__cal = null; return l; });
  };
  expect(await cuenta(async () => {
    await page.locator('.botnav-tab[data-tour="plan"]').click();
    await expect(page.locator('.botnav-tab.active')).toHaveAttribute("data-tour", "plan");
  })).toEqual([]);
  // La vara mide: un tema nuevo sí se lee, y la hoja se repinta con él.
  expect(await cuenta(() => page.evaluate(() => document.documentElement.setAttribute("data-theme", "light")))).toContain("getComputedStyle");
});

test("dar de baja la única que hay y deshacerlo devuelve el calendario con sus días", async ({ page }) => {
  await abre(page, { fixed: [], subsDentro: [], expenses: base.expenses.filter((e) => e.merchant === "iCloud") });
  await listo(page); const dias = cal(page).locator("button[data-d]"); await expect(dias).toHaveCount(1);
  await abreFicha(page, "iCloud"); await accion(page, "baja").click(); await deshaz(page);
  await listo(page); await expect(dias).toHaveCount(1);
});

test("sin ninguna suscripción lo dice, sin calendario y con la cifra en «—»", async ({ page }) => {
  const errores = await abre(page, { expenses: [cargo("x", "2026-09-20", 12, "Bar", "ocio")], subsDentro: [], fixed: base.fixed.slice(0, 2) });
  await expect(panel(page)).toContainText("Sin suscripciones");
  await expect(cal(page)).toHaveCount(0);
  await expect(gastosCifra(page)).toContainText("—");
  await expect(globo(page)).toHaveCount(0);
  expect(errores).toEqual([]);
});

test.describe("sin animaciones", () => {
  test.use({ reducedMotion: "reduce" });
  test("con «reducir movimiento» se pasa de mes sin hoja en el aire", async ({ page }) => {
    await abre(page);
    await listo(page);
    await flecha(page, "Mes siguiente");
    await expect(lista(page).locator("h2")).toHaveText("Octubre");
    await expect(gastosCifra(page)).toHaveText("56,97 €");
    await arrastra(page, 260);
    await expect(lista(page).locator("h2")).toHaveText("Próximas");
  });
});
