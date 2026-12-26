import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* AJUSTES Y GESTOS SEGUIDOS SIN TEMBLOR (26/12/2026). En su vídeo, Ajustes se paraba un fotograma al soltar y salía
   disparado, y pasando pestañas a toda prisa 1 de cada 4 gestos tenía un bache: el dedo afloja al levantarse y la
   página volvía a acelerar. Se quitó no dejándola ir más deprisa que el dedo, y salió LA CINTA: unos 20 fotogramas a
   velocidad fija y luego el frenazo, que se notaba «raro». Ahora afloja desde que se suelta. Reloj de mentira a 120 por
   segundo, como `carrusel-sin-temblor`, pero aquí sigue puesto de un gesto al siguiente, y mueve también las
   transiciones de CSS. `VER_MEDIDAS=1` enseña cada gesto, en puntos de pantalla. */
const F = 1000 / 120, DPR = 4, Y = 200;
const MIN_ARRANQUE = 3.6 * DPR;   // puntos por fotograma: por debajo, acelerar no se ve (0,43 px/ms)
test.describe.configure({ timeout: 240_000 });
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
        if (tipo === "touchstart") el = document.elementFromPoint(Math.min(Math.max(x, 1), innerWidth - 1), Y);
        const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: Y }), antes = T;
        const e = new TouchEvent(tipo, { bubbles: true, cancelable: true, touches: tipo === "touchend" ? [] : [t], changedTouches: [t] });
        T += en || 0; Object.defineProperty(e, "timeStamp", { value: T });
        el.dispatchEvent(e); T = antes;
      },
      // Un fotograma: rAF y, con el mismo reloj, la transición CSS del cajón (nace parada, como en el navegador).
      async pinta(extra) {
        T += F + (extra || 0); const c = cola; cola = new Map(); c.forEach((f) => f(T));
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


/* ---- de aquí abajo, del verificador ---- */
const W = 360;
const errores = [];
test.beforeEach(({ page }) => { page.on("pageerror", (e) => errores.push(String(e))); });
test.afterEach(() => { console.log("VER PAGEERRORS " + errores.length + " " + errores.slice(0, 3).join(" | ")); });
const r2 = (v) => Math.round(v * 100) / 100;
/** Dedo: `pasos` px por fotograma; `quieto` fotogramas parado antes de soltar; `sigue` fotogramas tras soltar. */
const dedo = (page, o) => page.evaluate(async ({ x0, pasos, quieto = 0, sigue = 90, alza = 3, F, salto = 0, tocaEn = -1 }) => {
  const g = window.__g, i0 = g.x.length; let x = x0;
  await g.pinta();
  g.toca("touchstart", x, 1);
  for (const p of pasos) { for (let k = 1; k <= 2; k++) { x += p / 2; g.toca("touchmove", x, (k * F) / 2.5); } await g.pinta(); }
  for (let k = 0; k < quieto; k++) await g.pinta();
  g.toca("touchend", null, alza);
  const s = g.x.length;
  for (let k = 0; k < sigue; k++) {
    if (k === tocaEn) { g.toca("touchstart", 180, 1); g.toca("touchend", null, 40); }
    await g.pinta(k === 3 ? salto : 0);
  }
  return { x: g.x.slice(i0), k: s - i0 - 1 };
}, { ...o, F });
const estado = (page) => page.evaluate(() => {
  const pgs = document.querySelectorAll(".track > .page"), t = pgs[0].parentElement, c = document.querySelector(".aj-cajon"), act = Math.max(0, window.__g.activa());   // con Ajustes abierto no hay pestaña activa: estamos en Inicio
  if (!pgs[act]) throw new Error("sin pagina activa: act=" + act + " paginas=" + pgs.length);
  const p = pgs[act].getBoundingClientRect();
  return { act, pagX: p.left, W: innerWidth, park: t.classList.contains("scroll-host-park"), drag: t.classList.contains("dragging"),
    tr: t.style.transform, left: t.style.left, ajX: c.getBoundingClientRect().left, ajW: c.getBoundingClientRect().width,
    ajOpen: c.classList.contains("open"), ajDrag: c.classList.contains("dragging"), ajEstilo: c.style.transform + c.style.transition + c.style.clipPath,
    dim: document.querySelector(".botnav").parentElement.className.includes("nav-sin-blur") };
});
const espera = (page, n) => page.evaluate(async (n) => { for (let k = 0; k < n; k++) await window.__g.pinta(); }, n);
async function ir(page, t) {
  const e = await estado(page);
  if (e.ajOpen) { await page.evaluate(() => document.querySelector(".aj-cajon .back").click()); await espera(page, 70); }
  await page.evaluate((t) => document.querySelectorAll(".botnav-tab")[t].click(), t);
  await espera(page, 80);
}
/** Medidas en px CSS por fotograma, hacia donde termina yendo. */
function mide(a, sel) {
  const s = a.x.map(sel), k = a.k, fin = s.at(-1), sg = Math.sign(fin - s[k]) || 1;
  const av = s.slice(1).map((v, i) => (v - s[i]) * sg), prev = av[k - 1] ?? 0, tras = av.slice(k);
  let max = 0, p = prev, cinta = 0, min = Infinity, bache = 0;
  for (const v of tras) { max = Math.max(max, Math.abs(v - p)); p = v; if (v > min * 1.03 + 0.05 && min > 0) bache = Math.max(bache, v - min); min = Math.min(min, v); }
  for (let i = 0; i < tras.length; i++) for (let j = tras.length; j > i + cinta; j--) {
    const w = tras.slice(i, j).sort((x, y) => x - y), m = w[w.length >> 1];
    if (w[0] > 4 && w[0] >= m * 0.96 && w.at(-1) <= m * 1.04) cinta = j - i;
  }
  const q = s.slice(k).map((v) => Math.abs(fin - v)), mov = tras.filter((v) => Math.abs(v) > 0.005);
  const aleja = Math.max(0, ...s.slice(k).map((v) => (s[k] - v) * sg)), pasa = Math.max(0, ...s.slice(k).map((v) => (v - fin) * sg));
  return { queda: r2(q[0]), prev: r2(prev), pasos: tras.slice(0, 7).map(r2), max: r2(max), maxPc: Math.round(100 * max / Math.max(Math.abs(prev), ...tras.map(Math.abs), 0.01)),
    cinta, bache: r2(bache), ms99: Math.round(q.findIndex((v) => v <= q[0] * 0.01) * F), ultimo: r2(Math.abs(mov.at(-1) || 0)), aleja: r2(aleja), pasa: r2(pasa),
    todo: [r2(prev), ...tras.slice(0, 75).map(r2)], fin: r2(fin), nan: s.some((v) => !Number.isFinite(v)) };
}
const n = (v, k) => Array(k).fill(v);
const sale = (tipo, o) => console.log("VER " + tipo + " " + JSON.stringify(o));
const corto = (e) => `act${e.act} pag=${r2(e.pagX)} park=${+e.park} drag=${+e.drag} tr=${e.tr} left=${e.left} | aj=${r2(e.ajX)}/${r2(e.ajW)} open=${+e.ajOpen} estilo='${e.ajEstilo}' W=${e.W}`;

test("A: velocidades y distancias, carrusel y Ajustes", async ({ page }) => {
  await abre(page);
  const G = { lento: n(2.5, 36), lentoCorto: n(3, 22), medio: [3, 6, ...n(8, 12), 6], medioLargo: n(9, 30), rapidoCorto: [6, 14, 16, 14], rapido: [5, 12, 16, 16, 16, 15, 12],
    muyRapido: [10, 25, 30, 28, 22], frena: [4, 10, 14, 14, 11, 8, 5, 3, 2], largoLento: n(4, 55), acelera: [2, 3, 5, 8, 11, 15, 19] };
  for (const [nom, p] of Object.entries(G)) {
    await ir(page, 0);
    for (const [s, x0, t, que] of [[-1, 340, 1, "pasa"], [1, 20, 0, "vuelve"]]) {
      const a = await dedo(page, { x0, pasos: p.map((v) => v * s) }), e = await estado(page);
      sale("A", { g: que + "-" + nom, ...mide(a, (v) => v.tr[t]), act: e.act, ok: e.act === t && e.pagX === 0 && e.park });
    }
    for (const [s, x0, que, fin] of [[1, 20, "ajEntra", 0], [-1, 340, "ajSale", -W]]) {
      const a = await dedo(page, { x0, pasos: p.map((v) => v * s) }), e = await estado(page);
      sale("A", { g: que + "-" + nom, ...mide(a, (v) => v.aj), ok: Math.abs(e.ajX - fin) < 0.5 && e.ajEstilo === "" && !e.ajDrag && e.ajOpen === (fin === 0) });
    }
  }
});

test("B: casi en su sitio, al revés y bordes", async ({ page }) => {
  await abre(page);
  const caso = async (nom, desde, o, t, sel = (v) => v.tr[t]) => {
    await ir(page, desde);
    const a = await dedo(page, o), e = await estado(page);
    sale("B", { g: nom, ...mide(a, sel), act: e.act, ok: e.act === t && e.pagX === 0 && e.park && e.ajEstilo === "" });
  };
  // casi en su sitio: recorre casi el ancho entero (queda = 360 - 12 de umbral - recorrido)
  for (const [v, k] of [[8, 45], [8, 46], [15, 24], [16, 23], [25, 15], [30, 13], [24, 15], [12, 31], [4, 92], [20, 19], [35, 11]])
    await caso(`casi ${v}x${k}`, 0, { x0: 370, pasos: n(-v, k) }, 1);
  // pasada de largo: el dedo recorre más de un ancho
  for (const [v, k] of [[10, 39], [20, 20], [30, 14]]) await caso(`pasada ${v}x${k}`, 0, { x0: 420, pasos: n(-v, k) }, 1);
  // al final el dedo iba al otro lado
  for (const [nom, ida, vuelta] of [["suave", n(-12, 14), n(3, 3)], ["fuerte", n(-12, 14), n(10, 4)], ["latigazo", n(-15, 12), n(20, 3)], ["poco", n(-10, 8), n(6, 3)], ["largo", n(-20, 14), n(14, 3)]])
    await caso(`alReves-${nom}`, 1, { x0: 340, pasos: [...ida, ...vuelta] }, 2);
  for (const [nom, ida, vuelta] of [["cancela", n(-8, 7), n(8, 4)], ["cancelaRapido", n(-6, 6), n(12, 3)]]) await caso(`alReves-${nom}`, 1, { x0: 340, pasos: [...ida, ...vuelta] }, 1);
  // última pestaña, tirando hacia fuera
  for (const [nom, p] of [["lento", n(-4, 30)], ["medio", n(-10, 14)], ["rapido", n(-22, 9)], ["corto", n(-12, 4)], ["frena", [...n(-14, 10), -6, -3, -1]], ["quieto", n(-8, 15)]])
    await caso(`bordeFin-${nom}`, 3, { x0: 340, pasos: p, quieto: nom === "quieto" ? 8 : 0 }, 3);
  // primera pestaña: llegar a ella lanzado y pasarse
  for (const [v, k] of [[10, 39], [25, 16], [8, 45]]) await caso(`bordeIni ${v}x${k}`, 1, { x0: 2, pasos: n(v, k) }, 0);
  await caso("bordeIni-izqYvuelta", 0, { x0: 200, pasos: [...n(-10, 6), ...n(14, 8)] }, 0);
});

test("D: distancia 0, velocidad 0, fotograma perdido y tocar en marcha", async ({ page }) => {
  await abre(page);
  const caso = async (nom, desde, o, t) => {
    await ir(page, desde);
    const a = await dedo(page, o), e = await estado(page), aj = /^aj/.test(nom);
    sale("D", { g: nom, ...mide(a, aj ? (v) => v.aj : (v) => v.tr[t ?? e.act]), ok: (t == null || e.act === t) && e.pagX === 0 && e.park && !e.drag && e.ajEstilo === "" && (e.ajOpen ? Math.abs(e.ajX) < 0.5 : Math.abs(e.ajX + W) < 0.5), e: corto(e) });
  };
  await caso("distancia0", 1, { x0: 200, pasos: [...n(-10, 8), ...n(10, 8)], quieto: 8 }, 1);
  await caso("velocidad0-poco", 1, { x0: 300, pasos: n(-5, 10), quieto: 12 }, 1);
  await caso("velocidad0-mucho", 1, { x0: 340, pasos: n(-10, 20), quieto: 12 }, 2);
  await caso("ajDistancia0", 0, { x0: 10, pasos: n(25, 18) }, 0);
  await caso("ajDistancia0-quieto", 0, { x0: 10, pasos: n(20, 24), quieto: 8 }, 0);
  await caso("ajVelocidad0", 0, { x0: 20, pasos: n(6, 40), quieto: 12 }, 0);
  for (const s of [100, 500]) {
    await caso(`salto${s}ms`, 1, { x0: 340, pasos: [-5, -12, -16, -16, -16], salto: s }, 2);
    await caso(`aj-salto${s}ms`, 0, { x0: 20, pasos: [5, 12, 16, 16, 16, 15, 12], salto: s }, 0);
  }
  for (const k of [1, 5, 12, 25]) await caso(`tocaEn${k}`, 1, { x0: 340, pasos: [-5, -12, -16, -16, -16], tocaEn: k, sigue: 130 }, 2);
});

test("C: cambia el ancho a medio asiento", async ({ page }) => {
  await abre(page);
  for (const vp of [{ width: 412, height: 915 }, { width: 320, height: 700 }, { width: 792, height: 360 }]) for (const cuando of [0, 6, 20]) for (const que of ["pasa", "ajEntra", "ajSale"]) {
    await ir(page, 0);
    if (que === "ajSale") await dedo(page, { x0: 20, pasos: n(12, 20) });
    const o = que === "pasa" ? { x0: 340, pasos: [-5, -12, -16, -16, -16] } : que === "ajEntra" ? { x0: 20, pasos: [5, 12, 16, 16, 16] } : { x0: 340, pasos: [-5, -12, -16, -16, -16] };
    await dedo(page, { ...o, sigue: cuando });
    const antes = await estado(page);
    await page.setViewportSize(vp);
    await page.waitForTimeout(250);
    const justo = await estado(page);
    await espera(page, 1); const f1 = await estado(page);
    await espera(page, 110);
    const e = await estado(page), aj = que !== "pasa";
    const sel = (q) => aj ? q.ajX / q.ajW : q.pagX / q.W;
    sale("C", { g: `${que} ${vp.width} f${cuando}`, antes: r2(aj ? antes.ajX : antes.pagX), justo: r2(aj ? justo.ajX : justo.pagX), f1: r2(aj ? f1.ajX : f1.pagX), saltoFrac: r2(sel(f1) - sel(antes)), fin: corto(e) });
    await page.setViewportSize({ width: 360, height: 792 });
    await page.waitForTimeout(250); await espera(page, 40);
    const v = await estado(page);
    sale("Cv", { g: `${que} ${vp.width} f${cuando} vuelta a 360`, fin: corto(v) });
  }
});
