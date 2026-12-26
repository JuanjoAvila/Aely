import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* AJUSTES Y GESTOS SEGUIDOS SIN TEMBLOR (26/12/2026). En su vídeo, Ajustes se paraba un fotograma al soltar y salía
   disparado, y pasando pestañas a toda prisa 1 de cada 4 gestos tenía un bache: el dedo afloja al levantarse y la
   página volvía a acelerar. Reloj de mentira a 120 por segundo, como `carrusel-sin-temblor`, pero aquí sigue puesto de un
   gesto al siguiente, y mueve también las transiciones de CSS. `VER_MEDIDAS=1` enseña cada gesto, en puntos de pantalla. */
const F = 1000 / 120, DPR = 4, Y = 200;
const MIN_ARRANQUE = 3.6 * DPR;   // puntos por fotograma: por debajo, acelerar no se ve (0,43 px/ms)
test.use({ viewport: { width: 360, height: 792 }, deviceScaleFactor: DPR });

async function abre(page, letra) {
  await installFixtureClock(page);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, letra ? { settings: { autoPrices: false, theme: "green", budgetCycle: true, textSize: letra } } : {});
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await page.waitForFunction(() => document.querySelector(".aj-cajon .set-row"), null, { timeout: 15_000 });
  await page.evaluate(({ F, Y }) => {
    const caf = window.cancelAnimationFrame;
    const T0 = performance.now(), D0 = Date.now();
    let T = T0, id = 1e6, cola = new Map(), el = null, x = 0;
    window.requestAnimationFrame = (f) => { cola.set(++id, f); return id; };
    window.cancelAnimationFrame = (n) => { if (!cola.delete(n)) caf.call(window, n); };
    performance.now = () => T;
    Date.now = () => D0 + (T - T0);
    const canal = new MessageChannel(), respira = () => new Promise((k) => { canal.port1.onmessage = k; canal.port2.postMessage(0); });
    const css = new Map(), pone = (sel) => document.querySelector(sel).getBoundingClientRect().left;
    const pags = () => [...document.querySelectorAll(".track > .page")].map((p) => p.getBoundingClientRect().left);
    const G = window.__g = { x: [],
      // Una muestra del dedo `en` ms después del último fotograma, con su hora.
      toca(tipo, nx, en) {
        if (nx != null) x = nx;
        if (tipo === "touchstart") el = document.elementFromPoint(x, Y);
        const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: Y }), antes = T;
        const e = new TouchEvent(tipo, { bubbles: true, cancelable: true, touches: tipo === "touchend" ? [] : [t], changedTouches: [t] });
        T += en || 0; Object.defineProperty(e, "timeStamp", { value: T });
        el.dispatchEvent(e); T = antes;
      },
      // Un fotograma: rAF y, con el mismo reloj, la transición CSS del cajón (nace parada, como en el navegador).
      async pinta() {
        T += F; const c = cola; cola = new Map(); c.forEach((f) => f(T));
        await respira(); await respira();
        document.querySelector(".aj-cajon").getAnimations().forEach((a) => {
          if (!css.has(a)) { a.pause(); css.set(a, T); }
          const t = T - css.get(a); if (t >= a.effect.getComputedTiming().endTime) a.finish(); else a.currentTime = t;
        });
        G.x.push({ aj: pone(".aj-cajon"), tr: pags() });
      },
      activa: () => [...document.querySelectorAll(".botnav-tab")].findIndex((b) => b.classList.contains("active")),
      parado: () => document.querySelector(".track").classList.contains("scroll-host-park"),
    };
  }, { F, Y });
}

/** Un gesto: px por fotograma del dedo, en `muestras` toques por fotograma; se levanta `alza` ms después del último. */
const gesto = (page, { x0, pasos, resto = 0, alza = 3, muestras = 2, sigue = 80 }) => page.evaluate(async ({ x0, pasos, resto, alza, muestras, sigue, F }) => {
  const g = window.__g, i0 = Math.max(0, g.x.length - 1); let x = x0;
  g.toca("touchstart", x, 1);
  for (const p of pasos) {
    for (let k = 1; k <= muestras; k++) { x += p / muestras; g.toca("touchmove", x, (k * F) / (muestras + 0.5)); }
    await g.pinta();
  }
  if (resto) { x += resto; g.toca("touchmove", x, alza); }
  g.toca("touchend", null, alza + 0.2);
  const s = g.x.length;
  for (let k = 0; k < sigue; k++) await g.pinta();
  return { x: g.x.slice(i0), k: s - i0 - 1 };
}, { x0, pasos, resto, alza, muestras, sigue, F });

/** Lo que avanza por fotograma hacia donde va el gesto, en puntos de pantalla. `k`: el primero ya sin dedo. */
function mira(serie, k, sentido) {
  const av = serie.slice(1).map((v, i) => (v - serie[i]) * sentido * DPR), tras = av.slice(k), dedo = (av[k - 1] + av[k - 2]) / 2;
  let bache = 1, minimo = Infinity, acel = 0;
  tras.forEach((v, i) => {
    if (v > minimo * 1.1 + 1) bache = Math.min(bache, minimo / dedo);   // bajó y luego volvió a subir
    minimo = Math.min(minimo, v);
    if (v > MIN_ARRANQUE) acel = Math.max(acel, v / Math.max(MIN_ARRANQUE / 1.3, i ? tras[i - 1] : av[k - 1]));
  });
  return { dedo, bache, acel, ultimo: Math.abs(av.filter((v) => Math.abs(v) > 0.02).at(-1)), av };
}
/** Como se ve en el vídeo, a 30 por segundo: de cada 4 repartos posibles, en cuántos un tramo baja y el siguiente sube. */
function baches30({ av }, k) {
  const g = (i) => av.slice(i, i + 4).reduce((a, b) => a + b, 0); let n = 0;
  for (let f = 0; f < 4; f++) {
    let hay = false;
    for (let c = k - 11 + f; c <= k + 7; c += 4) if (c >= 5 && g(c) > 0 && g(c) < g(c - 4) * 0.9 && g(c + 4) > g(c) * 1.15) hay = true;
    n += hay ? 0.25 : 0;
  }
  return n;
}
const n = (v, k) => Array(k).fill(v);
const cuenta = (que, m, k) => { if (process.env.VER_MEDIDAS) console.log(que, "dedo", m.dedo.toFixed(0), "bache", m.bache.toFixed(2), "acel", m.acel.toFixed(2), "ultimo", m.ultimo.toFixed(2), m.av.slice(Math.max(0, k - 5), k).map(Math.round).join(" "), "|", m.av.slice(k, k + 24).map(Math.round).join(" ")); };
const cajon = (page) => page.evaluate(() => { const e = document.querySelector(".aj-cajon"); return { x: e.getBoundingClientRect().left, open: e.classList.contains("open"), dragging: e.classList.contains("dragging"), estilo: e.style.transform + e.style.transition + e.style.clipPath }; });

for (const [que, g] of Object.entries({
  despacio: { pasos: n(2.2, 70), resto: 1 },
  normal: { pasos: [3, 6, ...n(8, 16), 7], resto: 3 },
  rapido: { pasos: [5, 12, 16, 16, 16, 15, 12], resto: 5 },
})) test(`Ajustes entra y sale sin pararse al soltar: ${que}`, async ({ page }) => {
  await abre(page);
  for (const [sentido, x0, fin] of [[1, 60, 0], [-1, 330, -360]]) {
    const a = await gesto(page, { ...g, pasos: g.pasos.map((v) => v * sentido), resto: g.resto * sentido, x0 });
    const m = mira(a.x.map((v) => v.aj), a.k, sentido), quien = (sentido > 0 ? "entra " : "sale ") + que;
    cuenta(quien, m, a.k);
    expect.soft(m.bache, quien + ": no se frena para volver a acelerar").toBeGreaterThanOrEqual(0.6);
    expect.soft(m.av[a.k] / m.dedo, quien + ": el primer fotograma sin dedo no se para").toBeGreaterThanOrEqual(0.6);
    expect.soft(m.acel, quien + ": coge velocidad poco a poco").toBeLessThanOrEqual(1.32);
    expect.soft(m.ultimo, quien + ": llega sin salto").toBeLessThanOrEqual(1.02);
    expect(await cajon(page)).toEqual({ x: fin, open: sentido > 0, dragging: false, estilo: "" });
  }
});

// Con otra letra el body lleva `zoom` y los px del panel no son los del dedo: se quedaba a 29 px y saltaba (26/12/2026).
for (const [letra, zoom] of [["small", 0.92], ["big", 1.12], ["huge", 1.26]]) test(`Ajustes con la letra ${letra}: ni salta al soltar ni al llegar`, async ({ page }) => {
  await abre(page, letra);
  expect(await page.evaluate(() => +getComputedStyle(document.body).zoom)).toBe(zoom);
  for (const [sentido, x0, fin] of [[1, 60, 0], [-1, 330, -360]]) {
    const pasos = [5, 12, 16, 16, 16, 15, 12].map((v) => v * sentido), a = await gesto(page, { x0, pasos, resto: 5 * sentido });
    const m = mira(a.x.map((v) => v.aj), a.k, sentido), quien = (sentido > 0 ? "entra " : "sale ") + letra;
    cuenta(quien, m, a.k);
    expect.soft(m.bache, quien + ": no se frena para volver a acelerar").toBeGreaterThanOrEqual(0.6);
    expect.soft(m.av[a.k] / m.dedo, quien + ": el primer fotograma sin dedo no se para").toBeGreaterThanOrEqual(0.6);
    expect.soft(m.acel, quien + ": no salta al soltar").toBeLessThanOrEqual(1.35);
    expect.soft(m.ultimo, quien + ": llega sin salto").toBeLessThanOrEqual(1.3);
    const c = await cajon(page);
    expect(Math.abs(c.x - fin), quien + ": acaba en su sitio").toBeLessThan(0.5);
    expect({ ...c, x: 0 }).toEqual({ x: 0, open: sentido > 0, dragging: false, estilo: "" });
  }
});

test("con «reducir movimiento» del sistema, Ajustes no lleva muelle", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await abre(page);
  await gesto(page, { pasos: [5, 12, 16, 16, 16, 15, 12], x0: 60, sigue: 2 });
  expect(await cajon(page)).toEqual({ x: 0, open: true, dragging: false, estilo: "" });
});

test("Ajustes a medio llegar: «‹» manda, y se puede volver a abrir", async ({ page }) => {
  await abre(page);
  const abrir = { pasos: [5, 12, 16, 16, 16, 15, 12], x0: 60 };
  await gesto(page, { ...abrir, sigue: 6 });
  const antes = (await cajon(page)).x;
  expect(antes).toBeLessThan(-20);
  await page.evaluate(async () => { document.querySelector(".aj-cajon .back").click(); await window.__g.pinta(); });
  expect(Math.abs((await cajon(page)).x - antes), "sale de donde estaba").toBeLessThan(20);
  await page.evaluate(async () => { for (let k = 0; k < 70; k++) await window.__g.pinta(); });
  expect(await cajon(page)).toEqual({ x: -360, open: false, dragging: false, estilo: "" });
  await gesto(page, abrir);
  expect(await cajon(page)).toEqual({ x: 0, open: true, dragging: false, estilo: "" });
});

test("cuarenta gestos seguidos, cogiendo la página en marcha: sin baches y en la pestaña que toca", async ({ page }) => {
  await abre(page);
  let sem = 7; const az = () => (sem = (sem * 16807) % 2147483647) / 2147483647;   // al azar, pero siempre el mismo
  let dir = -1, tab = 0, baches = 0;
  for (let i = 0; i < 40; i++) {
    if (tab === 3) dir = 1; if (tab === 0) dir = -1;
    // De 60 a 100 ms de dedo, que afloja al final como el suyo; entre uno y otro, de 75 a 175 ms.
    const f = 7 + Math.floor(az() * 6), v = 8 + az() * 14, frena = az();
    const pasos = Array.from({ length: f }, (_, k) => dir * v * (k === 0 ? 0.4 : k === 1 ? 0.8 : k >= f - 2 ? 1 - frena * 0.5 : 1));
    const a = await gesto(page, { x0: dir < 0 ? 330 : 40, pasos, resto: dir * v * 0.3 * az(), alza: 1 + az() * 7, muestras: 1 + Math.floor(az() * 3), sigue: i === 39 ? 120 : 9 + Math.floor(az() * 12) });
    tab -= dir;
    const m = mira(a.x.map((q) => q.tr[tab]), a.k, dir);
    baches += baches30(m, a.k);
    cuenta(`gesto ${i}`, m, a.k);
    expect.soft(m.acel, `gesto ${i}: coge velocidad poco a poco`).toBeLessThanOrEqual(1.32);
    if (i === 39) expect.soft(m.ultimo, "llega sin salto").toBeLessThanOrEqual(1.02);
    expect(await page.evaluate(() => window.__g.activa()), `gesto ${i}`).toBe(tab);
  }
  if (process.env.VER_MEDIDAS) console.log("baches", baches, "de 40");
  expect(baches, "gestos con bache, de 40").toBeLessThanOrEqual(1);
  expect(await page.evaluate((t) => [window.__g.parado(), window.__g.x.at(-1).tr[t]], tab)).toEqual([true, 0]);
});
