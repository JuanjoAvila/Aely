import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* LA HOJA DE ENCIMA, CUADRO A CUADRO (vídeo de su móvil, beta 4.26.398.1, 28/12/2026): «¿En qué se me va el dinero?» > «Ver suscripciones que
   han subido» > marcar y desmarcar > cerrar tirando hacia abajo > abrir otra vez. Se apunta cada cuadro (requestAnimationFrame) y se mira:
   · al cambiar de sitio, ella no se ve (escondida tras el borde de la hoja o transparente): ahí había un cuadro sin fondo de hoja ni cola;
   · nunca encima del título y la X de la hoja ni de lo que se lee en el chat;
   · las patas, solo con ella en la hoja; y ya asomada, con patas;
   · la cola arranca a menearse desde donde estaba;
   · grabando la pantalla, ningún cuadro suelto distinto del de antes y del de después.
   Con la CPU normal y frenada 6x. El cuadro sin fondo salió en un Android; en Chromium de escritorio puede no salir aunque esté: por eso se
   comprueba también lo que lo provocaba (cambiar de padre con ella a la vista). Datos inventados; reloj de las fixtures: 26/9/2026. */

const cobro = (name, day, i, amount) => ({ id: name.slice(0, 2) + i, date: `2026-${String(4 + i).padStart(2, "0")}-${day}T10:00:00Z`, amount, category: "suscripciones", merchant: name, source: "ob", ent: "trade_republic", status: "BOOK" });
const serie = (name, day, de, a) => [de, de, de, a, a, a].map((x, i) => cobro(name, day, i, x));
const base = {
  __seedOnce: true, budget: 1000, bankTx: [], flows: [], oneoffs: [], debts: [], goals: [], fixed: [], subsDentro: [],
  settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["trade_republic"] },
  accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "ambos", spendFrom: true }],
  expenses: [...serie("Netflix", "05", 13.99, 14.99), ...serie("Spotify", "09", 10.99, 11.99)],
};

// Lo que se ve en cada cuadro, sin tocar nada de la app.
function graba() {
  const L = (window.__cuadros = []);
  window.__graba = true;
  const caja4 = (r) => [r.left, r.top, r.right, r.bottom];
  (function paso() {
    const caja = document.querySelector(".ch-ella"), sube = document.querySelector(".ch-sube"), panel = sube && sube.querySelector(".ch-panel"), f = { t: performance.now() };
    if (caja) {
      const cs = getComputedStyle(caja);
      f.c = caja4(caja.getBoundingClientRect()); f.o = +cs.opacity; f.padre = caja.parentElement ? caja.parentElement.className : ""; f.enHoja = !!(sube && sube.contains(caja));
      f.anim = caja.getAnimations().length;
      const cola = caja.querySelector(".ard-cola"), m = new DOMMatrix(getComputedStyle(cola).transform);
      f.cola = Math.atan2(m.b, m.a) * 180 / Math.PI; f.colaAnim = cola.getAnimations().length;
    }
    if (panel) {
      f.p = caja4(panel.getBoundingClientRect());
      const pi = sube.querySelector(".ch-patas i"); f.patas = pi ? +getComputedStyle(pi).opacity : 0;
      f.saliendo = !!document.querySelector(".ch-encima.v4-sheet-out");
    }
    const log = document.querySelector(".ch-log");
    if (log) {
      const R = log.getBoundingClientRect();
      f.textos = [...log.querySelectorAll(".ch-dice,.ch-yo,.ch-tarj,.aely-help-phrase,.ch-chip")].map((e) => {
        const r = e.getBoundingClientRect(); return [Math.max(r.left, R.left), Math.max(r.top, R.top), Math.min(r.right, R.right), Math.min(r.bottom, R.bottom)];
      }).filter((r) => r[2] > r[0] && r[3] > r[1]);
    }
    L.push(f);
    if (window.__graba) requestAnimationFrame(paso);
  })();
}
const para = (page) => page.evaluate(() => { window.__graba = false; return window.__cuadros; });
const corta = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
// El dibujo no llena su caja: se mira el 60 % del centro.
const dentro = (c) => { const w = (c[2] - c[0]) * 0.2, h = (c[3] - c[1]) * 0.2; return [c[0] + w, c[1] + h, c[2] - w, c[3] - h]; };

/** Lo que no puede pasar en ningún cuadro del viaje. */
function fallos(L) {
  const mal = [];
  L.forEach((f, i) => {
    if (!f.c) return;
    const v = f.o > 0.05, antes = L[i - 1];
    // A: cambia de sitio a la vista (detrás del borde de la hoja no se ve).
    if (antes && antes.padre && f.padre !== antes.padre && f.o > 0.01 && !(f.enHoja && f.p && f.c[1] >= f.p[1] - 1)) mal.push(`A cuadro ${i}: cambia de sitio a la vista (${antes.padre} → ${f.padre})`);
    // b: fuera de la hoja y encima de su título o su X.
    if (v && f.p && !f.enHoja && corta(dentro(f.c), [f.p[0], f.p[1], f.p[2], f.p[1] + 90]) > 0) mal.push(`b cuadro ${i}: encima del título de la hoja`);
    // c: encima de lo que se lee en el chat.
    if (f.o > 0.3 && !f.enHoja && (f.textos || []).some((r) => corta(dentro(f.c), r) > 0)) mal.push(`c cuadro ${i}: encima del texto del chat`);
    // a: patas sin ella.
    if (f.patas > 0.05 && (!f.enHoja || f.o < 0.05)) mal.push(`a cuadro ${i}: patas solas`);
    // b: asomada y quieta, con las patas puestas.
    if (f.enHoja && !f.anim && !f.saliendo && f.o > 0.95 && f.p && f.c[1] < f.p[1] && antes && antes.enHoja && !antes.anim && f.patas < 0.95) mal.push(`b cuadro ${i}: asomada sin patas`);
  });
  return mal;
}

/* Grabación de la pantalla (CDP): un cuadro suelto es uno que se aparta del de antes y del de después, que son casi iguales entre sí. */
async function grabaPantalla(page) {
  const cdp = await page.context().newCDPSession(page), cuadros = [];
  cdp.on("Page.screencastFrame", (e) => { cuadros.push(Buffer.from(e.data, "base64")); cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); });
  await cdp.send("Page.startScreencast", { format: "png", maxWidth: 200, maxHeight: 400, everyNthFrame: 1 });
  return async () => { await cdp.send("Page.stopScreencast"); await cdp.detach(); return cuadros; };
}
function gris(buf) { const p = PNG.sync.read(buf), g = new Float32Array(p.width * p.height); for (let i = 0; i < g.length; i++) g[i] = (p.data[i * 4] + p.data[i * 4 + 1] + p.data[i * 4 + 2]) / 3; return g; }
const dif = (a, b) => { if (a.length !== b.length) return 255; let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
function sueltos(bufs) {
  const g = bufs.map(gris), out = [];
  for (let i = 1; i < g.length - 1; i++) { const a = dif(g[i - 1], g[i]), b = dif(g[i], g[i + 1]), c = dif(g[i - 1], g[i + 1]); if (a > 3 && b > 3 && c < Math.min(a, b) / 4) out.push(`cuadro ${i} (${a.toFixed(1)}/${b.toFixed(1)}/${c.toFixed(1)})`); }
  return out;
}

test.use({ viewport: { width: 393, height: 800 }, deviceScaleFactor: 2, hasTouch: true });
for (const cpu of [1, 6]) test(`abrir, marcar, cerrar tirando y volver a abrir, cuadro a cuadro (CPU ${cpu}x)`, async ({ page }) => {
  test.setTimeout(120_000);
  await installFixtureClock(page);
  await seedLoggedInDashboard(page, base);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator(".ardilla").first().click();
  const chat = page.locator(".ch-hoja");
  await chat.locator('[data-pregunta="dinero"]').click();
  await expect(chat.locator(".ch-tarj").last()).toBeVisible();
  await expect(chat.locator(".ch-puntos")).toHaveCount(0);
  await page.waitForTimeout(1200);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  const espera = (ms) => page.waitForTimeout(ms * Math.max(1, cpu / 2));

  // 1. Se abre.
  await page.evaluate(graba);
  let pantalla = await grabaPantalla(page);
  await chat.getByRole("button", { name: /han subido/ }).last().click();
  await expect(page.getByTestId("cb-sube")).toBeVisible();
  await espera(1400);
  let L = await para(page), suelto = sueltos(await pantalla());
  expect(L.some((f) => f.enHoja && f.patas > 0.95), "llega a asomarse, con patas").toBe(true);
  expect.soft(fallos(L), "al abrir").toEqual([]);
  expect.soft(suelto, "al abrir, en la grabación").toEqual([]);

  // 2. La cola, cuando se menea, arranca desde donde estaba.
  await page.evaluate(() => { Math.random = () => 0; });
  await page.evaluate(graba);
  await page.waitForFunction(() => window.__cuadros.some((f, i) => i > 0 && f.colaAnim > 0 && !window.__cuadros[i - 1].colaAnim), null, { timeout: 30_000 });
  await espera(300);
  L = await para(page);
  const k = L.findIndex((f, i) => i > 0 && f.colaAnim > 0 && !L[i - 1].colaAnim);
  expect.soft(Math.abs(L[k].cola - L[k - 1].cola), `la cola, del cuadro ${k - 1} al ${k}`).toBeLessThan(3);

  // 3. Marcar y desmarcar, y pasar al segundo paso: nada parpadea.
  await page.evaluate(graba);
  pantalla = await grabaPantalla(page);
  const fila = page.getByTestId("cb-sube").getByRole("checkbox", { name: /Netflix/ });
  for (let i = 0; i < 3; i++) { await fila.click(); await espera(500); }
  await page.getByTestId("cb-quitar").click();
  await expect(page.getByTestId("cb-baja")).toBeVisible();
  await espera(700);
  L = await para(page); suelto = sueltos(await pantalla());
  expect.soft(fallos(L), "al marcar").toEqual([]);
  expect.soft(suelto, "al marcar, en la grabación").toEqual([]);

  // 4. Se cierra tirando hacia abajo desde el asa.
  await page.evaluate(graba);
  pantalla = await grabaPantalla(page);
  const asa = await page.locator(".ch-panel .v4-sheet-handle").boundingBox();
  const x = asa.x + asa.width / 2; let y = asa.y + 4;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let i = 0; i < 12; i++) { y += 30; await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] }); await page.evaluate(() => new Promise((r) => requestAnimationFrame(r))); }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(page.locator(".ch-encima")).toHaveCount(0);
  await espera(900);
  L = await para(page); suelto = sueltos(await pantalla());
  expect.soft(fallos(L), "al cerrar tirando").toEqual([]);
  expect.soft(suelto, "al cerrar, en la grabación").toEqual([]);
  expect(await page.locator(".ch-cabina .ch-ella").count(), "vuelve a la cabecera del chat").toBe(1);

  // 5. Y otra vez.
  await page.evaluate(graba);
  await chat.getByRole("button", { name: /han subido/ }).last().click();
  await expect(page.getByTestId("cb-sube")).toBeVisible();
  await espera(1400);
  L = await para(page);
  expect.soft(fallos(L), "al abrir otra vez").toEqual([]);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
});

/* La cola sale entera en la cabecera y asomada (29/12/2026): una regla del chat le ponía el hueco del tamaño del cuerpo y se dibujaba a la
   mitad, con todo lo de arriba en verde. El dibujo de la cola está hecho para una caja 1,9 veces la ardilla. offsetWidth no ve los giros. */
for (const width of [320, 393]) test(`su cola, del tamaño de la ardilla, en la cabecera y asomada (${width} px)`, async ({ page }) => {
  await page.setViewportSize({ width, height: 800 });
  await installFixtureClock(page);
  await seedLoggedInDashboard(page, base);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  const cola = (donde) => page.locator(donde + " .ch-ella .ard").evaluate((ard) => {
    const h = ard.querySelector(".ard-hueco"), img = h.querySelector("img"), w = ard.offsetWidth;
    return { lado: w, hueco: +(h.offsetWidth / w).toFixed(2), alto: +(h.offsetHeight / w).toFixed(2), izq: +(h.offsetLeft / w).toFixed(2), arriba: +(h.offsetTop / w).toFixed(2), dibujo: +(img.offsetWidth / w).toFixed(2) };
  });
  await page.evaluate(() => { Math.random = () => 0.99; }); // sin meneo: se mide en reposo (al menearse, la cola sí se despega un instante)
  const entera = { lado: 156, hueco: 1.9, alto: 1.9, izq: -0.45, arriba: -0.45, dibujo: 1.9 };
  await page.locator(".ardilla").first().click();
  const chat = page.locator(".ch-hoja");
  await chat.locator('[data-pregunta="dinero"]').click();
  await expect(page.locator(".ch-cabina .ch-ella")).toHaveCount(1);
  expect(await cola(".ch-cabina"), "en la cabecera").toEqual(entera);
  await chat.getByRole("button", { name: /han subido/ }).last().click();
  await expect(page.locator(".ch-sube .ch-ella.ch-asomada")).toHaveCount(1);
  expect(await cola(".ch-sube"), "asomada").toEqual(entera);
  // Y de un solo cuerpo: por debajo de la punta de la cola y por encima de las patas, cada fila es un único trazo claro (ahí se veía la gráfica).
  await page.waitForTimeout(900);
  const c = await page.locator(".ch-sube .ch-ella").boundingBox(), borde = (await page.locator(".ch-sube .ch-panel").boundingBox()).y;
  const p = PNG.sync.read(await page.screenshot({ clip: { x: c.x, y: c.y, width: Math.min(c.width, width - c.x), height: borde - c.y } }));
  const claro = (x, y) => { const i = (y * p.width + x) * 4; return Math.min(p.data[i], p.data[i + 1], p.data[i + 2]) > 130; };
  const trazos = [];
  for (let y = Math.round(p.height * 0.72); y < p.height * 0.86; y++) { let n = 0; for (let x = 0; x < p.width; x++) if (claro(x, y) && !(x && claro(x - 1, y))) n++; trazos.push(n); }
  expect(trazos.length).toBeGreaterThan(8);
  expect([...new Set(trazos)], "trazos por fila, asomada").toEqual([1]);
});
