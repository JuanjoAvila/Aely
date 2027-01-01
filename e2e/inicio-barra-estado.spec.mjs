import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";
import { recortePantalla } from "./helpers/fab-pixels.mjs";
import { seedLoggedInDashboard, dismissNews, estadoHeredado } from "./fixtures.mjs";

/* INICIO BAJADO, BAJO LA HORA Y LOS ICONOS DEL MÓVIL (22/12/2026). La barra de estado es transparente
   y al bajar un poco el saludo y la ardilla se pisaban con ella. Se comparan los píxeles de esa franja:
   con la página bajada tienen que ser los mismos que arriba del todo, donde ahí solo hay fondo. */
test.use({ serviceWorkers: "block" });
const ALTO = 40, HOY = "2026-10-14";
const TEMAS = ["green", "dark", "light", "blue", "cyber"];
const TEMPORADAS = ["mundial", "halloween", "navidad", "verano", "invierno", "pascua", "otono", "primavera"];

async function abre(page, settings) {
  const b = estadoHeredado(HOY);
  await page.clock.install({ time: new Date(HOY + "T12:00:00Z") });
  await seedLoggedInDashboard(page, { __seedOnce: true, ...b, obAccounts: b.obAccounts.map((o) => ({ ...o, key: o.id })),
    settings: { lang: "es", autoPrices: false, theme: "green", ...settings } });
  await page.goto("/");
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await expect(page.locator(".page-scroll-host .v4-inicio-head")).toBeVisible();
  // En un PC `env(safe-area-inset-top)` vale 0.
  await page.addStyleTag({ content: `:root:root:root{--safe-top:${ALTO}px!important}` });
  await page.waitForTimeout(900);   // la entrada de la cabecera (`.rise`)
}
const scroll = (page) => page.locator(".track:has(> .page-scroll-host[data-raiz]), .track:not(.track-nativo) > .page-scroll-host");
const baja = async (page, y) => {
  await scroll(page).evaluate((el, y) => { el.scrollTop = y; }, y);
  await expect.poll(() => scroll(page).evaluate((el) => el.scrollTop)).toBe(y);
  await page.waitForTimeout(250);
};
const franja = async (page) => PNG.sync.read(await recortePantalla(page, { x: 0, y: 0, width: page.viewportSize().width, height: ALTO - 1 }));
// La mayor diferencia de un canal entre dos franjas. Sin las dos columnas físicas de cada borde: a 2,625 de densidad la última
// cae a medio píxel y el lavado de temporada sale ahí unos niveles distinto aunque sea el mismo.
const difiere = (a, b) => { let m = 0; for (let i = 0; i < a.data.length; i++) { const x = (i >> 2) % a.width; if (x > 1 && x < a.width - 2) m = Math.max(m, Math.abs(a.data[i] - b.data[i])); } return m; };
const pon = (page, k, v) => page.evaluate(([k, v]) => document.documentElement.setAttribute(k, v), [k, v]);

async function compara(page, atributo, valores) {
  const mal = [];
  // Lo que hay que bajar para que la ardilla quede dentro de la franja: con 30 px aún no ha llegado.
  await baja(page, 0);
  const dentro = await page.locator(".page-scroll-host .v4-inicio-head").evaluate((el) => Math.round(el.getBoundingClientRect().top)) - 5;
  expect(dentro).toBeGreaterThan(30);
  for (const v of valores) {
    await pon(page, atributo, v);
    await baja(page, 0); const arriba = await franja(page);
    for (const y of [30, dentro]) {
      await baja(page, y); const d = difiere(arriba, await franja(page));
      if (d > 4) mal.push(`${v} a ${y}: ${d}`);
    }
  }
  expect(mal).toEqual([]);
  // Control: sin el fondo, la misma medida ve el saludo y la ardilla ahí debajo.
  await baja(page, 0); const arriba = await franja(page);
  await page.addStyleTag({ content: ".page::before{display:none!important}" });
  await baja(page, dentro); expect(difiere(arriba, await franja(page))).toBeGreaterThan(40);
}

test("con la página bajada, bajo la barra de estado solo hay fondo, en los cinco temas", async ({ page }) => {
  await abre(page);
  await compara(page, "data-theme", TEMAS);
});
test("y en todas las temporadas", async ({ page }) => {
  await abre(page, { season: "navidad" });
  await compara(page, "data-season", TEMPORADAS);
});
test("y en claro con temporada", async ({ page }) => {
  await abre(page, { season: "navidad", theme: "light" });
  await compara(page, "data-season", TEMPORADAS);
});
test("en tableta también", async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 700 });
  await abre(page);
  await expect(page.locator("html.mc-ancho")).toHaveCount(1);
  await compara(page, "data-theme", ["green", "light"]);
});

test("arriba del todo Inicio no cambia, y las hojas quedan por encima", async ({ page }) => {
  await abre(page);
  const techo = () => page.locator(".page-scroll-host").evaluate((el) => getComputedStyle(el, "::before").visibility);
  const cabeza = () => page.locator(".page-scroll-host .v4-inicio-head").evaluate((el) => el.getBoundingClientRect().top);
  expect(await techo()).toBe("hidden");
  const y = await cabeza();
  const st = await page.addStyleTag({ content: ".page::before{display:none!important}" });
  expect(await cabeza()).toBe(y);
  await st.evaluate((e) => e.remove());
  await baja(page, 60);
  expect(await techo()).toBe("visible");
  await page.addStyleTag({ content: ".page::before{pointer-events:auto!important}" });
  const deInicio = () => page.evaluate(() => !!document.elementFromPoint(180, 12).closest(".page"));
  expect(await deInicio()).toBe(true);
  await page.locator(".botnav-fab").evaluate((el) => el.click());
  await expect(page.locator(".v4-exp-sheet:visible").first()).toBeVisible();
  await expect.poll(deInicio).toBe(false);
  await baja(page, 0);
  expect(await techo()).toBe("hidden");
});
