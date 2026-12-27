import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, estadoHeredado } from "./fixtures.mjs";

/* LA PÁGINA ARRANCA CON EL DEDO (27/12/2026). En su vídeo a 120 por segundo tardaba 83 ms en echar a andar si estaba
   parada y 50 si se cogía en marcha. Lo de más era salir del host con el dedo puesto: enseñar las vecinas (150-175
   elementos recalculados), recolocarlas, pintarlas de cero y volver a pintar App. Ahora esperan ya puestas.
   Los milisegundos dependen de la máquina, así que aquí se mira lo que los causaba, que sale igual en todas: que nada
   cambie de forma al reclamar, cuántos elementos se recalculan hasta el primer fotograma y cuántas veces se pinta App. */
const TABS = ["inicio", "gastos", "plan", "cartera"], X = 200;

async function abre(page) {
  await installFixtureClock(page);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, estadoHeredado("2026-09-26"));   // con datos: vacía no hay casi nada que recalcular
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await expect(page.locator(".track > .page.page-live")).toHaveCount(4, { timeout: 20_000 });
  const cdp = await page.context().newCDPSession(page);
  return (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
}
async function ve(page, id) {
  await page.locator(`.botnav-tab[data-tour="${id}"]`).click();
  await parada(page, id);
}
async function parada(page, id) {
  await expect(page.locator(`.botnav-tab.active[data-tour="${id}"]`)).toHaveCount(1);
  await expect(page.locator(".track.scroll-host-park > .page").nth(TABS.indexOf(id))).toHaveClass(/page-scroll-host/);
}
/** Dónde está pintada cada página y su contenido, dos fotogramas después. */
const cajas = (page) => page.evaluate(() => new Promise((k) => requestAnimationFrame(() => requestAnimationFrame(() => k(
  [...document.querySelectorAll(".track > .page")].map((p) => {
    const r = p.getBoundingClientRect(), d = p.firstElementChild.getBoundingClientRect(), e = getComputedStyle(p), n = (v) => Math.round(v * 10) / 10;
    return { x: n(r.left), forma: { y: n(r.top), ancho: n(r.width), alto: n(r.height), contenido: n(d.top), dentro: n(d.left - r.left) },
      visible: e.visibility, capa: e.willChange, oculta: p.getAttribute("aria-hidden") };
  }))))));
/** Una altura en la que el dedo es del carrusel: ni zonas que se lo quedan ni filas que corren de lado. */
const libre = (page) => page.evaluate((x) => {
  for (let y = 140; y < innerHeight - 140; y += 10) {
    let el = document.elementFromPoint(x, y), vale = !!el && !!el.closest(".page-scroll-host") && !el.closest("[data-noswipe]");
    for (; vale && !el.classList.contains("page"); el = el.parentElement) vale = el.scrollWidth <= el.clientWidth + 4 || !/auto|scroll/.test(getComputedStyle(el).overflowX);
    if (vale) return y;
  }
  throw new Error("no hay por dónde coger la página");
}, X);
/** Coge la página y tira de ella hacia un lado, sin soltar. `lado` -1: a la siguiente. Al final de la lista se coge a los 36 px. */
async function tira(dedo, page, lado, y) {
  await dedo("touchStart", X, y);
  for (const d of [8, 16, 24, 32, 40, 48]) await dedo("touchMove", X + lado * d, y);
  await expect(page.locator(".track.scroll-host-park"), "no se ha cogido la página: la prueba no miraría nada").toHaveCount(0);
}

test("quietas, las vecinas ya están donde van a salir y con la misma forma", async ({ page }) => {
  const dedo = await abre(page);
  expect(await page.evaluate(() => document.documentElement.classList.contains("mc-vecinas"))).toBe(true);
  for (const [i, id] of TABS.entries()) {
    await ve(page, id);
    const antes = await cajas(page), ancho = page.viewportSize().width;
    expect(antes.map((c) => c.x), id + ": cada una al lado de la otra").toEqual(TABS.map((_, k) => (k - i) * ancho));
    expect(antes.map((c) => c.visible), id).toEqual(TABS.map(() => "visible"));
    // La activa y lo que la rodea, sin capa propia: con ella se pierde la ola del final de la lista.
    expect(antes.map((c) => c.capa), id).toEqual(TABS.map((_, k) => k === i ? "auto" : "transform"));
    expect(antes.map((c) => c.oculta), id + ": el lector de pantalla solo ve la activa").toEqual(TABS.map((_, k) => k === i ? null : "true"));
    expect(await page.evaluate(() => [getComputedStyle(document.querySelector(".track")).willChange, document.scrollingElement.scrollWidth])).toEqual(["auto", ancho]);
    await tira(dedo, page, i < 3 ? -1 : 1, await libre(page));
    const luego = await cajas(page), corre = luego[i].x - antes[i].x;
    await dedo("touchEnd");
    expect(Math.abs(corre), id + ": la página no se ha movido").toBeGreaterThan(8);
    expect(luego.map((c) => c.forma), id + ": al cogerla cambia de forma").toEqual(antes.map((c) => c.forma));
    for (const [k, c] of luego.entries()) expect(c.x - antes[k].x, `${id}: ${TABS[k]} no va con ella`).toBeCloseTo(corre, 0);
    await parada(page, id);
  }
});

/** Cuenta las veces que se pinta App y deja marcado en la traza cada toque y el momento de coger la página. */
const cuenta = (page) => page.evaluate(() => {
  window.__app = 0; window.__appEn = performance.now();
  const ce = React.createElement, track = document.querySelector(".track");
  React.createElement = function (tipo, p) {
    if (tipo === "nav" && p && /^botnav\b/.test(p.className)) { window.__app++; window.__appEn = performance.now(); }
    return ce.apply(this, arguments);
  };
  addEventListener("touchmove", () => performance.mark("toque"), { capture: true, passive: true });
  new MutationObserver(() => { if (!track.classList.contains("scroll-host-park")) performance.mark("cogida"); }).observe(track, { attributeFilter: ["class"] });
});
/** App ha acabado lo suyo (perfil y Ajustes se montan solos al rato de abrir) y la cuenta vuelve a cero. */
async function calma(page) {
  await expect(page.locator(".profile-pull > *").first()).toBeAttached({ timeout: 20_000 });
  await page.waitForFunction(() => performance.now() - window.__appEn > 1200, null, { timeout: 20_000 });
  await page.evaluate(() => { window.__app = 0; });
}
/** Elementos a los que se les recalcula el estilo desde el toque que coge la página hasta el primer fotograma. */
function recalculados(traza) {
  const ev = JSON.parse(traza).traceEvents.sort((a, b) => a.ts - b.ts);
  const cogida = ev.find((e) => e.name === "cogida");
  const toque = ev.filter((e) => e.name === "toque" && e.ts <= cogida.ts).pop();
  const suyo = ev.filter((e) => e.pid === cogida.pid && e.tid === cogida.tid && e.ts >= toque.ts);
  const pinta = suyo.find((e) => e.name === "Layerize" && e.ts > cogida.ts);
  expect(pinta, "la traza no llega al primer fotograma").toBeTruthy();
  return suyo.filter((e) => e.name === "UpdateLayoutTree" && e.ts < pinta.ts).reduce((n, e) => n + (e.args.elementCount || 0), 0);
}

test("al cogerla no se recalcula la pantalla ni se vuelve a pintar App", async ({ page, browser }) => {
  const dedo = await abre(page);
  await cuenta(page);
  for (const [id, lado] of [["inicio", -1], ["gastos", -1], ["gastos", 1], ["cartera", 1]]) {
    await ve(page, id);
    await calma(page);
    const y = await libre(page);
    await browser.startTracing(page, { categories: ["-*", "devtools.timeline", "blink.user_timing"] });
    await tira(dedo, page, lado, y);
    await cajas(page);
    const app = await page.evaluate(() => window.__app), traza = (await browser.stopTracing()).toString();
    await dedo("touchEnd");
    const n = recalculados(traza);
    test.info().annotations.push({ type: "medida", description: `${id} ${lado}: ${n} elementos, App ${app}` });
    if (process.env.VER_MEDIDAS) console.log(`${id} ${lado}: ${n} elementos, App ${app}`);
    expect.soft(n, `${id} ${lado}: elementos recalculados`).toBeLessThanOrEqual(40);
    expect.soft(app, `${id} ${lado}: App se pinta con el dedo puesto`).toBe(0);
    await parada(page, id);
  }
});

test("con la barra escondida, sale al coger la página y App espera a que se suelte", async ({ page }) => {
  const dedo = await abre(page);
  await cuenta(page);
  await dedo("touchStart", X, 600);
  for (let k = 1; k <= 24; k++) { await dedo("touchMove", X, 600 - k * 16); await page.waitForTimeout(16); }
  await dedo("touchEnd");
  await expect(page.locator(".botnav.botnav-hidden")).toHaveCount(1);
  await calma(page);
  const y = await libre(page);
  await tira(dedo, page, -1, y);
  await cajas(page);
  expect(await page.evaluate(() => [window.__app, document.querySelector(".botnav").classList.contains("botnav-hidden")])).toEqual([0, false]);
  for (const x of [130, 100, 70]) await dedo("touchMove", x, y);
  await dedo("touchEnd");
  await parada(page, "gastos");
  await expect(page.locator(".botnav.botnav-hidden")).toHaveCount(0);
});

test("al irse de una página, lo que tenía el foco en ella lo suelta: si no, el teclado se queda abierto", async ({ page }) => {
  const dedo = await abre(page);
  await ve(page, "gastos");
  const foco = () => page.evaluate(() => !!document.activeElement.closest(".track > .page"));
  await page.locator(".track > .page").nth(1).locator("button").first().focus();
  expect(await foco()).toBe(true);
  const y = await libre(page);
  await tira(dedo, page, -1, y);
  for (const x of [130, 100, 70]) await dedo("touchMove", x, y);
  await dedo("touchEnd");
  await parada(page, "plan");
  await expect.poll(foco).toBe(false);
});

for (const [nombre, uso] of Object.entries({
  "en iPhone": { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" },
  "en pantalla ancha": { viewport: { width: 800, height: 1100 } },
})) test.describe(nombre, () => {
  test.use(uso);
  test("las vecinas siguen escondidas, como siempre", async ({ page }) => {
    await abre(page);
    const c = await cajas(page);
    expect(c.map((p) => [p.visible, p.capa, p.oculta])).toEqual(TABS.map((_, k) => [k ? "hidden" : "visible", "auto", null]));
    expect(await page.evaluate(() => document.documentElement.classList.contains("mc-vecinas"))).toBe(false);
  });
});
