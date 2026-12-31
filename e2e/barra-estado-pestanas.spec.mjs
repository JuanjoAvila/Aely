import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";
import { recortePantalla } from "./helpers/fab-pixels.mjs";
import { seedLoggedInDashboard, dismissNews, estadoHeredado } from "./fixtures.mjs";

/* CARTERA, GASTOS Y PLAN BAJADOS, BAJO LA HORA Y LOS ICONOS DEL MÓVIL (23/12/2026). La misma medida que
   `inicio-barra-estado`: con la página bajada, los píxeles de esa franja son los de arriba del todo, donde solo hay fondo. */
test.use({ serviceWorkers: "block" });
const ALTO = 40, HOY = "2026-10-14";
const TEMAS = ["green", "dark", "light", "blue", "cyber"];

async function abre(page, pestana, settings) {
  const b = estadoHeredado(HOY);
  await page.clock.install({ time: new Date(HOY + "T12:00:00Z") });
  await seedLoggedInDashboard(page, { __seedOnce: true, ...b, obAccounts: b.obAccounts.map((o) => ({ ...o, key: o.id })),
    settings: { lang: "es", autoPrices: false, theme: "green", ...settings } });
  await page.goto("/");
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  // En un PC `env(safe-area-inset-top)` vale 0.
  await page.addStyleTag({ content: `:root:root:root{--safe-top:${ALTO}px!important}` });
  await page.locator(`.botnav-tab[data-tour="${pestana}"]`).click();
  await expect(page.locator(`.page-scroll-host[data-pag="${pestana}"]`)).toBeVisible();
  // Plan cabe casi entero en la pantalla: aire por debajo, para poder bajarlo.
  if (pestana === "plan") await page.addStyleTag({ content: ".page-scroll-host{padding-bottom:600px!important}" });
  await page.waitForTimeout(900);   // la entrada de las tarjetas (`.rise`)
}
const host = (page) => page.locator(".page-scroll-host");
// El título y ::before siguen en la columna. Con la raíz compartida la Y
// pertenece al carril una vez que le ha entregado la altura a esa columna.
const scroll = (page) => page.locator(".track:has(> .page-scroll-host[data-raiz]), .track:not(.track-nativo) > .page-scroll-host");
const baja = async (page, y) => {
  await scroll(page).evaluate((el, y) => { el.scrollTop = y; }, y);
  await expect.poll(() => scroll(page).evaluate((el) => Math.round(el.scrollTop))).toBe(y);
  await page.waitForTimeout(350);   // Gastos encoge su cabecera en 0,2 s
};
const franja = async (page) => PNG.sync.read(await recortePantalla(page, { x: 0, y: 0, width: page.viewportSize().width, height: ALTO - 1 }));
// La mayor diferencia de un canal entre dos franjas, sin las dos columnas físicas de cada borde (caen a medio píxel).
const difiere = (a, b) => { let m = 0; for (let i = 0; i < a.data.length; i++) { const x = (i >> 2) % a.width; if (x > 1 && x < a.width - 2) m = Math.max(m, Math.abs(a.data[i] - b.data[i])); } return m; };

async function compara(page, temas, umbral = 4) {
  await baja(page, 0);
  const tope = await scroll(page).evaluate((el) => el.scrollHeight - el.clientHeight);
  const paradas = [30, 45, 60, 110, 170, 240].filter((y) => y <= tope);
  expect(paradas.length, "la página no baja lo bastante para medir").toBeGreaterThan(3);
  const mal = [];
  for (const v of temas) {
    await page.evaluate((v) => document.documentElement.setAttribute("data-theme", v), v);
    await baja(page, 0); const arriba = await franja(page);
    for (const y of paradas) { await baja(page, y); const d = difiere(arriba, await franja(page)); if (d > umbral) mal.push(`${v} a ${y}: ${d}`); }
  }
  expect(mal).toEqual([]);
}

for (const pestana of ["cartera", "gastos", "plan"]) {
  test(`${pestana}: con la página bajada, bajo la barra de estado solo hay fondo`, async ({ page }) => {
    await abre(page, pestana);
    await compara(page, TEMAS);
  });
  test(`${pestana}: y con temporada, en oscuro y en claro`, async ({ page }) => {
    await abre(page, pestana, { season: "navidad" });
    // En Gastos y Plan el fondo de la cabecera va un pelo más tintado que el de la página (11 de 255, igual a cualquier altura y ya
    // de antes): no es contenido asomando, que da más de 100.
    await compara(page, ["green", "light"], pestana === "cartera" ? 4 : 15);
  });
  test(`${pestana}: en tableta también`, async ({ page }) => {
    await page.setViewportSize({ width: 834, height: 700 });
    await abre(page, pestana);
    await expect(page.locator("html.mc-ancho")).toHaveCount(1);
    await compara(page, ["green", "light"]);
  });
}

test("Cartera arriba del todo no cambia, y la medida ve el título si falta el fondo", async ({ page }) => {
  await abre(page, "cartera");
  const techo = () => host(page).evaluate((el) => getComputedStyle(el, "::before").visibility);
  const titulo = () => host(page).locator("h1.v4-title").evaluate((el) => el.getBoundingClientRect().top);
  expect(await techo()).toBe("hidden");
  const y = await titulo(), arriba = await franja(page);
  await baja(page, 45);
  expect(await techo()).toBe("visible");
  await page.addStyleTag({ content: ".page::before{display:none!important}" });
  await page.waitForTimeout(100);
  expect(difiere(arriba, await franja(page))).toBeGreaterThan(40);
  await baja(page, 0);
  expect(await titulo()).toBe(y);
});
