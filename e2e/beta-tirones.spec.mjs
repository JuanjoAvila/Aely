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

// Tras tocar o soltar, el navegador puede retener los mensajes hasta el fotograma siguiente: esa espera salía apuntada
// como trozos de 16-20 ms de «dibujo». Con dedos de verdad sólo pasa a ratos, así que aquí se retienen siempre.
test("la espera al fotograma tras tocar no se apunta como trabajo", async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => {
    const manda = MessagePort.prototype.postMessage, luego = window.__luego = window.setTimeout;
    let toque = -1e9; window.__retenidos = 0;
    addEventListener("touchstart", () => { toque = performance.now(); }, true);
    MessagePort.prototype.postMessage = function (d, ...x) {   // sólo los suyos: los del apuntador llevan número
      if (typeof d !== "number" || performance.now() - toque > 5) return manda.call(this, d, ...x);
      window.__retenidos++; luego(() => manda.call(this, d), 18);
    };
  });
  await abre(page, "beta");
  await page.evaluate(async () => {
    for (let i = 0; i < 20; i++) {
      const e = new Event("touchstart", { bubbles: true }); e.touches = [{ clientX: 200, clientY: 4 }]; document.body.dispatchEvent(e);
      await new Promise((f) => window.__luego(f, 60));   // el del navegador: que cada toque llegue solo, como los de verdad
    }
  });
  await page.waitForFunction(() => localStorage.getItem("_mcTirones"), null, { timeout: 20_000 });
  expect(await page.evaluate(() => window.__retenidos)).toBeGreaterThanOrEqual(10);
  const esperas = (await guardado(page)).c.filter((c) => c[3] === "dedo" && c[5].dibujo > c[1] * 0.8);
  expect(esperas).toEqual([]);
});

// Lo que despierta la red solo lleva nombre si está en la lista: una dirección puede llevar un nombre, una cuenta o un importe.
test("de una dirección que no está en la lista no sale nada: ni ruta, ni nombre, ni consulta", async ({ page }) => {
  test.setTimeout(60_000);
  await abre(page, "beta");
  await page.route("**/privado/**", (r) => r.fulfill({ status: 200, body: "{}" }));
  await page.evaluate(async () => {
    for (const u of ["/privado/cliente-zutano?importe=1234", "/privado/cuenta-de-zutano-0042", "/privado/nomina-zutano.json", "/privado/app_state?select=zutano"]) {
      await fetch(u).then((r) => r.text());
      try { monthBudgetStats({ expenses: [] }, Date.now()); } catch {}   // abre el trozo: justo detrás de la respuesta, sin nadie más que avise
      const a = performance.now(); while (performance.now() - a < 25);
      await new Promise((f) => window.__nativas[2].call(window, f, 150));
    }
  });
  await page.waitForFunction(() => localStorage.getItem("_mcTirones"), null, { timeout: 20_000 });
  const x = await guardado(page), red = x.c.filter((c) => c[1] >= 24 && /^red/.test(c[3])).map((c) => c[3]);
  expect(red.filter((r) => r === "red").length).toBeGreaterThanOrEqual(3);
  expect(red).toContain("red app_state");
  expect(JSON.stringify(x)).not.toMatch(/zutano|privado|importe|ES91|1234|select|[/?=]/i);
});

test("sin la beta no se apunta ni se carga nada", async ({ page }) => {
  await abre(page, null);
  expect(await page.evaluate(() => typeof window.mcApunta)).toBe("undefined");
  expect(await page.evaluate(() => window.setTimeout === window.__nativas[2])).toBe(true);
});
