import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosRoot, gastosCifra, gastosEstado, gastosSeccion } from "./fixtures.mjs";
import { historicoSuscripciones, SUBS_NO } from "./subs-historico.mjs";

/* SUSCRIPCIONES: QUÉ SALE Y QUÉ NO, CON UN EXTRACTO DE VERDAD (auditoría de diseño 237, P1-3 y P1-6).
   La pantalla decía «913 € al mes · 12 por revisar» con Mercadona, Repsol, el bar y la cuota del
   coche: el detector sumaba por mes. Aquí se siembran seis meses de una familia (`subs-historico`,
   el mismo que mira el unitario) y se abre el calendario de verdad: salen solo los cobros iguales con
   periodo fijo, la cifra es la suma de los de ese mes y a 360 no se corta nada. Reloj: 26/9/2026. */

test.beforeEach(async ({ page }) => { await installFixtureClock(page); });
test.use({ viewport: { width: 360, height: 740 }, hasTouch: true });

async function abre(page) {
  await seedLoggedInDashboard(page, historicoSuscripciones());
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosCifra(page)).toBeVisible();
  await gastosSeccion(page, "subs");
}
const panel = (page) => gastosRoot(page).locator('[data-gx-secc="subs"]');
const lista = (page) => panel(page).getByTestId("sub-lista");
const filas = (page) => lista(page).getByTestId("sub-fila");
const fila = (page, nombre) => filas(page).filter({ hasText: nombre });
// Por el nombre ENTERO: «Digi» no puede casar con «Kiosko Digital».
const exacta = (page, nombre) => filas(page).filter({ has: page.locator(".cs-nm", { hasText: new RegExp("^" + nombre.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&") + "$") }) });
const ficha = (page) => page.locator('[data-sheet="sub-ficha"]');
async function pasa(page, flecha, titulo) {
  await panel(page).getByRole("button", { name: flecha }).click();
  await expect(lista(page).locator("h2")).toHaveText(titulo);
}
/** La anual ya se ha cobrado este mes: se llega a ella tocando su día. */
async function abreAnual(page) {
  await panel(page).locator('[data-cal][data-listo="1"] [data-d="1"]').click();
  await fila(page, "Antivirus").click();
  await expect(ficha(page)).toBeVisible();
}

test("del extracto salen las suscripciones de verdad y ni el súper, ni la gasolina, ni el bar, ni la deuda", async ({ page }) => {
  await abre(page);
  // Apple (dos), Amazon, el gimnasio con categoría de salud, el periódico y el antivirus: se pregunta qué son.
  // Y por las dos líneas de teléfono que están en Recibos, qué incluyen: una pregunta cada una.
  await expect(panel(page).getByTestId("sub-pregunta")).toContainText(["¿Pepephone te incluye alguna?", "¿Digi te incluye alguna?"]);
  await expect(gastosRoot(page).getByTestId("gastos-subs-globo")).toHaveText("8");
  // En septiembre solo queda el periódico del lunes 28.
  await expect(gastosCifra(page)).toHaveText("1,99 €");
  await expect(gastosEstado(page)).toContainText("por pagar en septiembre");
  await expect(filas(page).locator(".cs-nm")).toHaveText(["Kiosko Digital"]);
  await pasa(page, "Mes anterior", "Agosto");
  // Por su día. Apple cobra dos cosas y salen dos; el periódico, los cinco lunes. Digi no: es un recibo.
  await expect(filas(page).locator(".cs-nm")).toHaveText([
    "Basic-Fit", "Kiosko Digital", "Spotify", "Amazon", "Kiosko Digital", "Netflix", "Kiosko Digital", "APPLE.COM/BILL", "Kiosko Digital", "APPLE.COM/BILL", "Kiosko Digital",
  ]);
  for (const nombre of SUBS_NO.concat("Digi")) await expect(exacta(page, nombre), nombre).toHaveCount(0);
  // 29,99 + 10,99 + 4,99 + 13,99 + 2,99 + 9,99 + 5 × 1,99.
  await expect(gastosCifra(page)).toHaveText("82,89 €");
  await expect(gastosEstado(page)).toContainText("pagado en agosto");
});

test("a 360 no se corta nada en las filas", async ({ page }) => {
  await abre(page);
  await pasa(page, "Mes siguiente", "Octubre");
  await expect(filas(page)).toHaveCount(10);
  const cortes = await filas(page).evaluateAll((els) => els.flatMap((el) =>
    [...el.querySelectorAll(".cs-nm,.cs-me,.cs-am b")]
      .filter((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== "inline")
      .map((x) => x.textContent)));
  expect(cortes).toEqual([]);
});

/* Filtro de diseño 237, F1: en la ficha de la anual salían «Antivirus Sint…» y su meta con elipsis a
   360, 393 y 412. Nada de la cabecera puede pasar de su caja. */
for (const [w, h] of [[360, 740], [393, 851], [412, 915]]) {
  test(`la ficha de una suscripción no corta nada a ${w}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await abre(page);
    await abreAnual(page);
    const f = ficha(page);
    const cortes = await f.locator(".cs-cab").evaluate((cab) =>
      [cab, ...cab.querySelectorAll("*")]
        .filter((x) => (getComputedStyle(x).display !== "inline" && x.scrollWidth > x.clientWidth + 1) || getComputedStyle(x).textOverflow === "ellipsis")
        .map((x) => x.className + ": " + x.textContent));
    expect(cortes).toEqual([]);
    const cab = await f.locator(".cs-cab").boundingBox(), hoja = await f.boundingBox();
    expect(cab.x + cab.width).toBeLessThanOrEqual(hoja.x + hoja.width + 0.5);
  });
}

// Cobró el 2, el 3 y el 1: la ficha dice el día de este cobro y se guarda el 3, el mismo que el calendario ya preveía para el año que viene.
test("la anual se apunta como anual, en su mes y su día", async ({ page }) => {
  await abre(page);
  await abreAnual(page);
  await expect(ficha(page).locator(".cs-cab")).toContainText("Una vez al año · día 1");
  await expect(ficha(page).locator(".cs-cab .cs-am")).toHaveText("39,99 €");
  await ficha(page).locator('[data-sub-accion="sub"]').click();
  await expect(ficha(page)).toHaveCount(0);
  await expect.poll(async () => (await page.evaluate(() => mcLoadRaw(mcStateKey()))).fixed.find((x) => x.name === "Antivirus Sintético") || null)
    .toMatchObject({ amount: 39.99, freq: "anual", months: [9], day: 3 });
  await expect.poll(async () => { const s = await page.evaluate(() => mcLoadRaw(mcStateKey())); return (s.subsDentro || []).filter((d) => d.fijo === s.fixed.find((x) => x.name === "Antivirus Sintético").id).map((d) => d.tipo); }).toEqual(["sub"]);
  await expect(gastosRoot(page).getByTestId("gastos-subs-globo")).toHaveText("7");   // una menos de las 8
});

test("la semanal sale en cada uno de sus días y su ficha lo dice", async ({ page }) => {
  await abre(page);
  await pasa(page, "Mes siguiente", "Octubre");
  await expect(fila(page, "Kiosko").locator(".cs-me").filter({ hasText: "lunes" })).toHaveText([/lunes 5$/, /lunes 12$/, /lunes 19$/, /lunes 26$/]);
  await fila(page, "Kiosko").first().click();
  await expect(ficha(page).locator(".cs-cab")).toContainText("Cada semana");
});
