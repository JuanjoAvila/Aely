import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, GASTO_VIEJO } from "./fixtures.mjs";

/* EL APUNTADOR DE TIRONES (24/12/2026): en la primera apertura de una beta, el móvil apunta qué código corría en cada
   trozo de 8 ms o más de los diez primeros segundos, y «Revisar esta beta» lo enseña arriba del todo, para una captura.
   Se vigila que ponga el nombre y el motivo buenos, que no deje rastro al acabar, que no guarde nada suyo y que quien no
   lleva la beta no cargue ni una línea. */
test.describe.configure({ mode: "parallel" });

const COMERCIO = "Panadería Zutano 4711";
async function abre(page, canal) {
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, { __seedOnce: true, expenses: [{ ...GASTO_VIEJO, note: COMERCIO }] });
  await page.addInitScript((c) => {
    if (c) localStorage.setItem("_mcChannel", c);
    window.__nativas = [window.requestAnimationFrame, window.requestIdleCallback, window.setTimeout];
    window.addEventListener("mc-splash-gone", () => { window.__telon = performance.now(); });
  }, canal);
  await page.goto("/");
  await page.waitForFunction(() => window.__telon);
}
const guardado = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("_mcTirones") || "null"));

test("la beta apunta el nombre, el motivo y el dedo de cada trozo, y se lee en una pantalla", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 393, height: 851 });
  await abre(page, "beta");
  await page.evaluate(async () => {
    const gasta = (ms) => { const a = performance.now(); while (performance.now() - a < ms); };
    const raiz = document.getElementById("root");
    const toca = (tipo, n) => { const e = new Event(tipo, { bubbles: true }); e.touches = Array(n).fill({ clientX: 200, clientY: 200 }); raiz.firstElementChild.dispatchEvent(e); };
    const espera = (ms) => new Promise((f) => setTimeout(f, ms));
    window.__raiz = raiz.firstElementChild;
    for (let i = 0; i < 6; i++) { toca("touchstart", 1); await espera(20); toca("touchend", 0); await espera(20); }
    toca("touchstart", 1);
    await new Promise((f) => requestAnimationFrame(function trabajoLento() { gasta(40); f(); }));
    await espera(60); toca("touchend", 0);
    await new Promise((f) => requestIdleCallback(function huecoLento() { gasta(30); f(); }));
  });
  await page.waitForFunction(() => localStorage.getItem("_mcTirones"), null, { timeout: 20_000 });
  const x = await guardado(page);
  expect(x.n).toBeGreaterThanOrEqual(7);
  const de = (n) => x.c.find((c) => Object.keys(c[5]).includes(n));
  const cuadro = de("fotograma trabajoLento"), hueco = de("hueco huecoLento");
  expect(cuadro[1]).toBeGreaterThanOrEqual(39); expect(cuadro[5]["fotograma trabajoLento"]).toBeGreaterThanOrEqual(39);
  expect(cuadro[2]).toBe(1); expect(cuadro[3]).toContain("fotograma");
  expect(hueco[2]).toBe(0); expect(hueco[3]).toContain("hueco");
  // El primer dibujo de la app también está, con los nombres de sus componentes.
  expect(x.c.some((c) => c[5].App > 0 || c[5].Dashboard > 0)).toBe(true);
  expect(x.c.every((c) => c[1] >= 8 && c[0] <= 10_100)).toBe(true);
  // Nada suyo, y todo devuelto: ni avisos envueltos ni la app desmontada al acabar.
  expect(JSON.stringify(x)).not.toMatch(/Zutano|4711|€/);
  expect(await page.evaluate(() => window.__nativas.every((f, i) => f === [requestAnimationFrame, requestIdleCallback, setTimeout][i]) && window.__raiz.isConnected)).toBe(true);
  await dismissNews(page);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-beta-review")));
  const tarjeta = page.getByTestId("beta-tirones");
  await expect(tarjeta).toContainText("trabajoLento");
  await expect(tarjeta).toContainText("Los peores");
  const caja = await tarjeta.boundingBox();
  expect(caja.y + caja.height).toBeLessThanOrEqual(851);
  // Apuntada una apertura buena, esa versión no se vuelve a medir: los avisos del navegador son los suyos desde el principio.
  await page.reload();
  await page.waitForFunction(() => window.__telon);
  expect(await page.evaluate(() => window.setTimeout === window.__nativas[2])).toBe(true);
  expect((await guardado(page)).h).toBe(x.h);
});

test("sin la beta no se apunta ni se carga nada", async ({ page }) => {
  await abre(page, null);
  expect(await page.evaluate(() => typeof window.mcApunta)).toBe("undefined");
  expect(await page.evaluate(() => window.setTimeout === window.__nativas[2])).toBe(true);
});
