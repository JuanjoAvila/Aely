import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* PASAR DE PESTAÑA SIN TEMBLOR (26/12/2026). En su vídeo a 120 fotogramas la página llegaba con un último paso de 4
   puntos de golpe, y al soltar caía a la cuarta parte de la velocidad del dedo y pegaba un acelerón.
   EL RELOJ ES DE MENTIRA: la prueba reparte los fotogramas (uno cada 8,33 ms) y las horas de los toques. Con el reloj
   de verdad, un tirón de la máquina se confunde con el que se busca. Lo que se mide sí es real: dónde queda pintada la
   página, con `transform`, `left` y el paso de uno a otro. */
const FOTOGRAMA = 1000 / 120;
const MIN_ARRANQUE = 3.6;   // px por fotograma: por debajo, acelerar no se ve (0,43 px/ms)

async function abre(page, col) {
  await installFixtureClock(page);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  // Chromium solo deja pantallas de ancho entero: el ancho con decimales se le da a la app y a la página fija.
  if (col) await page.addStyleTag({ content: `:root{--col:${col}px !important} .page.page-scroll-host{width:${col}px !important;max-width:none !important;
    left:${(page.viewportSize().width - col) / 2}px !important;right:auto !important;margin:0 !important}` });
  await dismissNews(page);
}
async function ve(page, i) {
  await page.locator(".botnav-tab").nth(i).click();
  await expect(page.locator(".botnav-tab").nth(i)).toHaveClass(/active/);
  await expect(page.locator(".track.scroll-host-park > .page").nth(i)).toHaveClass(/page-scroll-host/);
  await page.waitForTimeout(150);   // las vecinas se montan en el hueco siguiente
}

/** Da el gesto (px por fotograma del dedo) y devuelve lo que avanza la página en cada fotograma hasta pararse. */
const gesto = (page, { x0, pasos, resto, destino }) => page.evaluate(async ({ x0, pasos, resto, destino, F }) => {
  const raf = window.requestAnimationFrame, caf = window.cancelAnimationFrame, fecha = Date.now, ahora = performance.now;
  const T0 = performance.now(), D0 = Date.now(), Y = 200;
  let T = T0, id = 1e6, cola = new Map();
  window.requestAnimationFrame = (f) => { cola.set(++id, f); return id; };
  window.cancelAnimationFrame = (n) => { if (!cola.delete(n)) caf.call(window, n); };
  performance.now = () => T;
  Date.now = () => D0 + (T - T0);
  const canal = new MessageChannel(), respira = () => new Promise((k) => { canal.port1.onmessage = k; canal.port2.postMessage(0); });
  const track = document.querySelector(".track"), pg = track.children[destino], el = document.elementFromPoint(x0, Y);
  const toca = (tipo, x) => {
    const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: Y });
    const e = new TouchEvent(tipo, { bubbles: true, cancelable: true, touches: tipo === "touchend" ? [] : [t], changedTouches: [t] });
    Object.defineProperty(e, "timeStamp", { value: T });
    el.dispatchEvent(e);
  };
  const x = [], pinta = async () => {
    T += F; const c = cola; cola = new Map();
    c.forEach((f) => f(T));
    await respira(); await respira();
    x.push(pg.getBoundingClientRect().left - document.querySelector(".app").getBoundingClientRect().left);
  };
  try {
    let dedo = x0;
    toca("touchstart", dedo);
    for (const p of pasos) { dedo += p; toca("touchmove", dedo); await pinta(); }
    const suelta = x.length;
    // Se levanta como en su móvil: el último movimiento y el fin llegan ya dentro del fotograma siguiente.
    T += F * 1.03; dedo += resto; toca("touchmove", dedo); toca("touchend", dedo); T -= F * 1.03;
    for (let k = 0; k < 150; k++) await pinta();
    return { suelta, avance: x.slice(1).map((v, k) => v - x[k]), fin: x[x.length - 1],
      parado: track.classList.contains("scroll-host-park"), ancho: parseFloat(getComputedStyle(track).width) };
  } finally {
    window.requestAnimationFrame = raf; window.cancelAnimationFrame = caf; Date.now = fecha; performance.now = ahora;
    cola.forEach((f) => raf.call(window, f));
  }
}, { x0, pasos, resto, destino, F: FOTOGRAMA });

const n = (v, k) => Array(k).fill(v);
// Lo que hace su dedo en el vídeo: coge velocidad, y frena en los últimos fotogramas antes de levantarse.
const GESTOS = {
  rápido: { pasos: [4, 9, 11, 11, 11, 11, 9.5, 7], resto: 3 },
  lento: { pasos: n(2, 55), resto: 0.8 },
  "frena antes de soltar": { pasos: [4, ...n(11, 9), 7, 4, 2, 1], resto: 0.3 },
  "a medias, vuelve": { pasos: n(2.5, 18), resto: 1, vuelve: true },
};

function comprueba(r, punto, sentido, vuelve) {
  const s = r.avance.map((v) => v * sentido), k0 = r.suelta - 1;   // s[k0] es el primer fotograma ya sin dedo
  const cifras = s.slice(k0 - 5, k0 + 60).map((v) => +(v / punto).toFixed(1)).join(" ");
  expect(r.parado, "no llegó a pararse: la prueba no miraría el final").toBe(true);
  expect(Math.abs(r.fin), "no acaba en su sitio").toBeLessThan(0.05);
  let u = s.length - 1; while (Math.abs(s[u]) < 0.01) u--;
  const pico = s.reduce((m, v, k) => (k >= k0 && Math.abs(v) > Math.abs(s[m]) ? k : m), k0);
  const cola = Math.max(...s.slice(u - 2, u + 1).map(Math.abs)) / punto;
  const info = `último paso ${(s[u] / punto).toFixed(2)} puntos, ${u - k0 + 1} fotogramas tras soltar | ${cifras}`;
  test.info().annotations.push({ type: "medida", description: info });
  if (process.env.VER_MEDIDAS) console.log(test.info().title + ": " + info);
  expect.soft(cola, "salto al final: " + info).toBeLessThanOrEqual(1.05);
  const final = s.slice(u - 9, u + 1);
  expect.soft(Math.min(...final) < -0.02 && Math.max(...final) > 0.02, "se pasa de su sitio y vuelve: " + info).toBe(false);
  const dedo = Math.abs(s[k0 - 1]);
  if (!vuelve) expect.soft(Math.min(...s.slice(k0, pico + 1)), "hondonada al soltar: " + info).toBeGreaterThanOrEqual(dedo * 0.6);
  for (let k = k0; k <= pico; k++) {
    expect.soft(Math.abs(s[k]), `acelerón en el fotograma ${k - k0 + 1}: ` + info).toBeLessThanOrEqual(Math.max(MIN_ARRANQUE, Math.abs(s[k - 1]) * 1.3) + 0.02);
  }
}

/* Dos pantallas: 360 px justos a 4 puntos, y un ancho con decimales (390,24 px a 3,69), que es como la mide su móvil:
   ahí el carrusel iba con el ancho redondeado y paraba corrido un poco más por cada pestaña. */
for (const [nombre, ancho, dpr, col] of [["360 px justos", 360, 4, 0], ["ancho con decimales", 391, 3.69, 390.24]]) {
  test.describe(nombre, () => {
    test.use({ viewport: { width: ancho, height: 792 }, deviceScaleFactor: dpr });
    for (const [tipo, g] of Object.entries(GESTOS)) for (const sentido of [-1, 1]) {
      test(`${tipo}, hacia la ${sentido < 0 ? "izquierda" : "derecha"}`, async ({ page }) => {
        await abre(page, col);
        const desde = 2, destino = g.vuelve ? desde : desde - sentido;   // sale de Plan: a Gastos o a Cartera
        await ve(page, desde);
        const r = await gesto(page, { x0: sentido < 0 ? 330 : 40, pasos: g.pasos.map((p) => p * sentido), resto: g.resto * sentido, destino });
        if (col) expect(r.ancho % 1, "el ancho no lleva decimales: no se prueba nada").toBeGreaterThan(0.1);
        comprueba(r, 1 / dpr, sentido, g.vuelve);
        await expect(page.locator(".botnav-tab").nth(destino)).toHaveClass(/active/);
      });
    }
  });
}
