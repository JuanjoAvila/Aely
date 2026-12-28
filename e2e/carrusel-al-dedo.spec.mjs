import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* LA PÁGINA VA PEGADA AL DEDO (26/12/2026). En Android esperaba a 36 px para moverse: un gesto rápido se soltaba antes de
   que se moviera nada, y tocar el carrusel en marcha no lo paraba. En iOS no cambia, y se comprueba aquí mismo. */
const Y = 200;   // libre de zonas que se tragan el gesto, en Inicio y en Gastos
const DEDO = { touchStart: 1, touchMove: 1 };

async function abre(page) {
  await installFixtureClock(page);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await aGastos(page);
  const cdp = await page.context().newCDPSession(page);
  return (type, x, y = Y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: DEDO[type] ? [{ x, y }] : [] });
}
/** Dónde está pintada la página de Gastos: 0 es quieta en su sitio. */
const donde = (page) => page.evaluate(() => new Promise((k) => requestAnimationFrame(() => requestAnimationFrame(() =>
  k(Math.round(document.querySelectorAll(".track > .page")[1].getBoundingClientRect().left))))));
const quieto = (page) => expect(page.locator(".track.scroll-host-park")).toHaveCount(1);
const activa = (page, id) => expect(page.locator(`.botnav-tab.active[data-tour="${id}"]`)).toHaveCount(1);
// Recién pulsada la barra el carrusel sigue «quieto» en la pestaña de antes: se espera a que Gastos llegue.
async function aGastos(page) {
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await activa(page, "gastos");
  await expect.poll(() => donde(page)).toBe(0);
  await quieto(page);
}

test("la página se mueve con el dedo puesto, antes de soltar", async ({ page }) => {
  const dedo = await abre(page);
  await dedo("touchStart", 330);
  for (const x of [322, 314, 306]) await dedo("touchMove", x);
  const antes = await donde(page);
  await dedo("touchEnd");
  expect(antes, "24 px de lado y la página sigue clavada").toBeLessThanOrEqual(-6);
  expect(antes, "no se adelanta al dedo").toBeGreaterThanOrEqual(-24);
  await quieto(page);
  await activa(page, "gastos");   // 24 px no bastan para cambiar de pestaña: vuelve
  expect(await donde(page)).toBe(0);
});

test("en diagonal espera como siempre, y hacia abajo no se mueve de lado", async ({ page }) => {
  const dedo = await abre(page);
  await dedo("touchStart", 330, 400);
  for (const [x, y] of [[320, 396], [310, 391], [300, 387]]) await dedo("touchMove", x, y);
  expect(await donde(page)).toBe(0);
  await dedo("touchEnd");
  await activa(page, "gastos");
});

test("tocar el carrusel en marcha lo para, y al levantar el dedo acaba en su sitio", async ({ page }) => {
  const dedo = await abre(page);
  const pasa = async () => { await dedo("touchStart", 330); for (const x of [310, 280, 250, 230]) await dedo("touchMove", x); await dedo("touchEnd"); };
  await pasa();
  await dedo("touchStart", 200);
  const a = await donde(page); await page.waitForTimeout(150); const b = await donde(page);
  expect(a, "no se ha cogido a medias: la prueba no miraría nada").toBeGreaterThan(-390);
  expect(b, "sigue solo con el dedo encima").toBe(a);
  await dedo("touchEnd");
  await activa(page, "plan");
  await quieto(page);
  await expect(page.locator(".track > .page").nth(2)).toHaveClass(/page-scroll-host/);   // la que se ve es Plan

  // Cogido a medias y devuelto: vuelve a la pestaña de la que salía.
  await aGastos(page);
  await pasa();
  await dedo("touchStart", 120);
  for (const x of [130, 170, 220, 260]) await dedo("touchMove", x);
  await dedo("touchEnd");
  await quieto(page);
  await activa(page, "gastos");
  expect(await donde(page)).toBe(0);
});

test.describe("en iPhone", () => {
  test.use({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" });
  test("el umbral sigue en 36 px", async ({ page }) => {
    const dedo = await abre(page);
    expect(await page.evaluate(() => mcIsIOS())).toBe(true);
    await dedo("touchStart", 330);
    for (const x of [322, 314, 306, 296]) await dedo("touchMove", x);
    expect(await donde(page)).toBe(0);
    for (const x of [290, 270]) await dedo("touchMove", x);
    expect(await donde(page)).toBe(-20);   // desde donde se reclama, a 40 px
    await dedo("touchEnd");
  });
});
