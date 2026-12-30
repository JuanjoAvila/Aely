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
test.use({ viewport: { width: 360, height: 792 }, deviceScaleFactor: DPR });

async function abre(page, letra, estado = {}) {
  await installFixtureClock(page);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, letra ? { ...estado, settings: { autoPrices: false, theme: "green", budgetCycle: true, textSize: letra } } : {});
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
      async pinta(intervalo = F, retraso = 0) {
        // El sello de la animación puede preceder a la entrega de rAF.
        T += intervalo; const sello=T, c=cola; T+=retraso; cola=new Map(); c.forEach((f)=>f(sello));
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
  const av = serie.slice(1).map((v, i) => (v - serie[i]) * sentido * DPR), tras = av.slice(k), dedo = av[k - 1];
  // La máxima del gesto, sin el fotograma en que la página sale de donde estaba aparcada: son 2.800 puntos que no se ven.
  const pico = Math.max(dedo, ...av.slice(Math.max(0, k - 4)).map(Math.abs)), quedan = serie.slice(k).map((v) => Math.abs(serie.at(-1) - v));
  let bache = 1, minimo = Infinity, acel = 0, cambio = 0, cinta = 0;
  tras.forEach((v, i) => {
    const previo = i ? tras[i - 1] : dedo;
    if (v > minimo * 1.03 + 0.2) bache = Math.min(bache, minimo / dedo);   // bajó y luego volvió a subir
    minimo = Math.min(minimo, v);
    if (v > MIN_ARRANQUE) acel = Math.max(acel, v / Math.max(MIN_ARRANQUE / 1.3, previo));
    cambio = Math.max(cambio, Math.abs(v - previo) / pico);
    // Fotogramas seguidos a la misma velocidad, un 4 % arriba o abajo; a menos de 4 px por fotograma no se nota.
    for (let j = tras.length; j > i + cinta; j--) {
      const w = tras.slice(i, j).sort((a, b) => a - b), medio = w[w.length >> 1];
      if (w[0] > 4 * DPR && w[0] >= medio * 0.96 && w.at(-1) <= medio * 1.04) cinta = j - i;
    }
  });
  return { dedo, bache, acel, cambio, cinta, ms99: quedan.findIndex((q) => q <= quedan[0] * 0.01) * F,
    ultimo: Math.abs(av.filter((v) => Math.abs(v) > 0.02).at(-1)), av };
}
/** Lo que se le pide a cualquier gesto al levantar el dedo. `cabe`: le queda camino para frenar; `para`: se la ve llegar. */
function exige(m, quien, { cabe = true, para = true, acel = 1.32, ultimo = 1.02 } = {}) {
  expect.soft(m.cinta, quien + ": afloja sola, sin tramo a velocidad fija").toBeLessThanOrEqual(8);
  expect.soft(m.acel, quien + ": coge velocidad poco a poco").toBeLessThanOrEqual(acel);
  if (cabe) expect.soft(m.cambio, quien + ": la velocidad no cambia de golpe").toBeLessThanOrEqual(0.25);
  if (cabe) expect.soft(m.bache, quien + ": no se frena para volver a acelerar").toBeGreaterThanOrEqual(0.85);
  if (!para) return;
  expect.soft(m.ms99, quien + ": no tarda en llegar").toBeLessThanOrEqual(520);
  expect.soft(m.ultimo, quien + ": llega sin salto").toBeLessThanOrEqual(ultimo);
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
const cuenta = (que, m, k) => { if (process.env.VER_MEDIDAS) console.log(que, "dedo", m.dedo.toFixed(0), "cinta", m.cinta, "cambio", m.cambio.toFixed(2), "ms99", m.ms99.toFixed(0), "bache", m.bache.toFixed(2), "acel", m.acel.toFixed(2), "ultimo", m.ultimo.toFixed(2), m.av.slice(Math.max(0, k - 5), k).map(Math.round).join(" "), "|", m.av.slice(k, k + 24).map(Math.round).join(" ")); };
const cajon = (page) => page.evaluate(() => { const e = document.querySelector(".aj-cajon"); return { x: e.getBoundingClientRect().left, open: e.classList.contains("open"), dragging: e.classList.contains("dragging"), estilo: e.style.transform + e.style.transition + e.style.clipPath }; });

const GESTOS = {
  despacio: { pasos: n(2.2, 70), resto: 1 },
  normal: { pasos: [3, 6, ...n(8, 16), 7], resto: 3 },
  rapido: { pasos: [5, 12, 16, 16, 16, 15, 12], resto: 5 },
};
for (const [que, g] of Object.entries(GESTOS)) test(`pasar de pestaña y volver: ${que}`, async ({ page }) => {
  await abre(page);
  for (const [sentido, x0, tab] of [[-1, 330, 1], [1, 40, 0]]) {
    const a = await gesto(page, { ...g, pasos: g.pasos.map((v) => v * sentido), resto: g.resto * sentido, x0 });
    const m = mira(a.x.map((v) => v.tr[tab]), a.k, sentido), quien = (sentido < 0 ? "pasa " : "vuelve ") + que;
    cuenta(quien, m, a.k);
    exige(m, quien);
    expect(await page.evaluate((t) => [window.__g.activa(), window.__g.parado(), window.__g.x.at(-1).tr[t]], tab)).toEqual([tab, true, 0]);
  }
});

function pruebaSueltaAjustes(compositor = false) {
  for (const [que, g] of Object.entries(GESTOS)) test(`Ajustes entra y sale sin pararse al soltar: ${que}`, async ({ page }) => {
    await abre(page);
    for (const [sentido, x0, fin] of [[1, 60, 0], [-1, 330, -360]]) {
      const a = await gesto(page, { ...g, pasos: g.pasos.map((v) => v * sentido), resto: g.resto * sentido, x0 });
      const m = mira(a.x.map((v) => v.aj), a.k, sentido), quien = (sentido > 0 ? "entra " : "sale ") + que;
      cuenta(quien, m, a.k);
      if (compositor) expect.soft(Math.abs(m.av[a.k] - m.dedo), quien + ": primer avance al ritmo del dedo").toBeLessThanOrEqual(1);
      exige(m, quien);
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
      if (compositor) expect.soft(Math.abs(m.av[a.k] - m.dedo), quien + ": primer avance al ritmo del dedo").toBeLessThanOrEqual(1);
      exige(m, quien, { acel: 1.35, ultimo: 1.3 });
      const c = await cajon(page);
      expect(Math.abs(c.x - fin), quien + ": acaba en su sitio").toBeLessThan(0.5);
      expect({ ...c, x: 0 }).toEqual({ x: 0, open: sentido > 0, dragging: false, estilo: "" });
    }
  });
}
pruebaSueltaAjustes();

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
    // Si el dedo la deja encima de su sitio, o ya pasada, no se puede frenar a un cuarto por fotograma (0,75 + 0,5 + 0,25).
    exige(m, `gesto ${i}`, { cabe: -a.x[a.k].tr[tab] * dir * DPR >= 1.5 * m.dedo, para: i === 39 });
    expect(await page.evaluate(() => window.__g.activa()), `gesto ${i}`).toBe(tab);
  }
  if (process.env.VER_MEDIDAS) console.log("baches", baches, "de 40");
  expect(baches, "gestos con bache, de 40").toBeLessThanOrEqual(1);
  expect(await page.evaluate((t) => [window.__g.parado(), window.__g.x.at(-1).tr[t]], tab)).toEqual([true, 0]);
});

// El reloj permite separar el último movimiento del compositor y la suelta.
// El arrastre real y los filtros se comprueban con CDP en carrusel-al-dedo.
test.describe("WebView Android con reloj rápido", () => {
  test.beforeEach(async ({page}) => {
    await page.addInitScript(() => {
      window.Capacitor = { getPlatform: () => "android", isNativePlatform: () => true, Plugins: {} };
    });
  });
  // El scroll de página cambia en Android. El cajón sigue obedeciendo al dedo
  // y debe pasar con compositor los mismos límites de aceleración y llegada.
  pruebaSueltaAjustes(true);

  for(const letra of ["small","huge"]) test("una pausa al tomar ritmo no reinicia la llegada ya confiada al carril con letra "+letra, async ({page})=>{
    await abre(page,letra);
    const r=await page.evaluate(async ()=>{
      const g=window.__g, t=document.querySelector(".track-nativo"), ordenes=[];
      const antes=t.scrollTo;
      t.scrollTo=function(arg){
        ordenes.push([arg.left,arg.behavior]);
        return antes.apply(this,arguments);
      };
      try {
        g.toca("touchstart",280,1);
        for(let i=0;i<8;i++)await g.pinta();
        g.toca("touchmove",269,2);
        await g.pinta();
        g.toca("touchmove",262,2);
        const corte=t.mcImpulso();
        // Imponer solo las posiciones del compositor, sin que el anclaje
        // real de este navegador recoloque las escrituras sintéticas.
        t.style.scrollSnapType="none";
        t.scrollLeft=11;
        await g.pinta(25);
        t.scrollLeft=38;
        await g.pinta(1000/60);
        t.scrollLeft=55;
        g.toca("touchmove",207,2);
        g.toca("touchend",null,3);
        t.style.scrollSnapType="none";
        t.scrollLeft=70;
        const x1=t.scrollLeft;
        t.dispatchEvent(new Event("scroll"));
        t.scrollLeft=68;
        const x2=t.scrollLeft;
        t.dispatchEvent(new Event("scroll"));
        for(let i=0;i<50;i++)await g.pinta();
        return {corte,x1,x2,ordenes,fin:g.x.at(-1).tr[1],barra:g.activa(),parada:g.parado()};
      } finally {delete t.scrollTo;}
    });
    expect(r.corte).toBe(2);
    expect(r.x1-r.x2).toBeGreaterThan(1);
    expect(r.ordenes[0]?.[1]).toBe("instant");
    expect(r.ordenes[0][0]).toBeGreaterThan(70);
    expect(r.ordenes.length).toBeGreaterThan(10);
    expect(r.ordenes.every(([x,tipo],i,l)=>tipo==="instant"&&(!i||x>=l[i-1][0]))).toBe(true);
    expect(Math.abs(r.fin)).toBeLessThan(.5);
    expect(r.barra).toBe(1);
    expect(r.parada).toBe(true);
  });

  for(const letra of ["small","huge"]) test("una pausa de cinco refrescos en plena llegada no arranca de cero con letra "+letra,async ({page})=>{
    await abre(page,letra);
    const r=await page.evaluate(async ()=>{
      const g=window.__g, t=document.querySelector(".track-nativo"), ordenes=[];
      const antes=t.scrollTo;
      t.scrollTo=function(arg){
        ordenes.push([arg.left,arg.behavior]);
        return antes.apply(this,arguments);
      };
      try {
        g.toca("touchstart",280,1);
        for(let i=0;i<6;i++)await g.pinta();
        g.toca("touchmove",266,2);
        await g.pinta();
        g.toca("touchmove",255,2);
        t.style.scrollSnapType="none";
        t.scrollLeft=22;
        for(let i=0;i<6;i++)await g.pinta();
        t.scrollLeft=51;
        g.toca("touchmove",196,2);
        g.toca("touchend",null,3);
        for(let i=0;i<14;i++)await g.pinta();
        const n=ordenes.length;
        await g.pinta(41.5);
        for(let i=0;i<50;i++)await g.pinta();
        return {n,ordenes,fin:g.x.at(-1).tr[1],barra:g.activa(),parada:g.parado()};
      } finally {delete t.scrollTo;}
    });
    expect(r.n).toBe(14);
    expect(r.ordenes[r.n]?.[1]).toBe("instant");
    const avance=i=>r.ordenes[i][0]-r.ordenes[i-1][0];
    expect(avance(r.n)).toBeGreaterThan(2);
    expect(avance(r.n)).toBeLessThan(avance(r.n-1)*1.25);
    expect(r.ordenes.every(([x,tipo],i,l)=>tipo==="instant"&&(!i||x>=l[i-1][0]))).toBe(true);
    expect(Math.abs(r.fin)).toBeLessThan(.5);
    expect(r.barra).toBe(1);
    expect(r.parada).toBe(true);
  });

  for(const letra of ["small","huge"]) test("un segundo impulso durante la llegada se corta sin soltar la altura con letra "+letra,async ({page})=>{
    await abre(page,letra);
    const r=await page.evaluate(async ()=>{
      const g=window.__g, t=document.querySelector(".track-nativo"), origen=t.querySelector("[data-raiz]");
      // Al dejar de ser la raíz, el exceso debe quedar dentro de la
      // columna. Aumentar el alto de la propia columna impediría conservar Y.
      const relleno=document.createElement("div");
      relleno.style.height="2900px";
      origen.append(relleno);
      t.scrollTop=1375;
      for(let i=0;i<3;i++)await g.pinta();
      const y=t.scrollTop, ancho=parseFloat(getComputedStyle(t).width);
      const antes=window.getComputedStyle;
      let recortes=0;
      window.getComputedStyle=function(el){
        if(el===t&&el.style.overflow==="clip") recortes++;
        return antes.apply(this,arguments);
      };
      try {
        g.toca("touchstart",280,1);
        for(let i=0;i<6;i++)await g.pinta();
        g.toca("touchmove",266,2);
        await g.pinta();
        g.toca("touchmove",255,2);
        t.style.scrollSnapType="none";
        t.scrollLeft=22;
        for(let i=0;i<6;i++)await g.pinta();
        t.scrollLeft=74;
        g.toca("touchmove",196,2);
        g.toca("touchend",null,3);
        await g.pinta();await g.pinta();
        const inicio=recortes, puntos=[];
        // Repetir los incrementos de la inercia residual hasta que el
        // controlador la descarte. En cada cuadro se lee la caja real.
        for(const extra of [36.9,32.75,40.42,45.01,45.32,40.65,0,57.14,57.61]){
          if(!recortes)t.scrollLeft+=extra;
          const x=t.scrollLeft;
          await g.pinta();
          puntos.push([x,t.scrollLeft,t.scrollTop,recortes]);
        }
        for(let i=0;i<50;i++)await g.pinta();
        return {ancho,inicio,puntos,recortes,y,guarda:origen.scrollTop,fin:g.x.at(-1).tr[1],barra:g.activa(),parada:g.parado()};
      } finally {window.getComputedStyle=antes;}
    });
    expect(r.inicio).toBe(0);
    expect(r.y).toBeGreaterThan(1300);
    expect(r.puntos.every(([x])=>x<=r.ancho+1)).toBe(true);
    expect(r.puntos[0][3]).toBe(1);
    expect(r.puntos[0][1]-r.puntos[0][0]).toBeGreaterThan(1);
    expect(r.puntos[0][1]-r.puntos[0][0]).toBeLessThan(20);
    expect(r.puntos.every(([x,siguiente,y])=>siguiente>=x-.5&&Math.abs(y-r.y)<.5)).toBe(true);
    expect(r.recortes).toBe(1);
    expect(Math.abs(r.guarda-r.y)).toBeLessThan(.5);
    expect(Math.abs(r.fin)).toBeLessThan(.5);
    expect(r.barra).toBe(1);
    expect(r.parada).toBe(true);
  });

  for(const letra of ["small","huge"]) test("una primera posición atrasada no devuelve la página al origen con letra "+letra, async ({page})=>{
    await abre(page,letra);
    const r=await page.evaluate(async ()=>{
      const g=window.__g, t=document.querySelector(".track-nativo");
      const antes=t.scrollTo,ordenes=[];
      t.scrollTo=function(arg){
        if(arg?.behavior==="instant")ordenes.push(arg.left);
        return antes.apply(this,arguments);
      };
      try {
        g.toca("touchstart",287,1);
        for(let i=0;i<6;i++)await g.pinta();
        g.toca("touchmove",272,2);
        t.scrollLeft=15;
        await g.pinta();
        g.toca("touchmove",259,2);
        for(let i=0;i<5;i++)await g.pinta();
        t.scrollLeft=74;
        g.toca("touchmove",193,3);
        g.toca("touchend",null,3.2);
        t.scrollLeft=114;
        await g.pinta();
        const primero=t.scrollLeft;
        // Reproducción de la lectura de la WebView tras la primera orden.
        t.scrollLeft=14;
        await g.pinta();
        const segundo=t.scrollLeft;
        for(let i=0;i<48;i++) await g.pinta();
        return {primero,segundo,ordenes,fin:g.x.at(-1).tr[1],barra:g.activa(),parada:g.parado()};
      } finally {delete t.scrollTo;}
    });
    expect(r.primero).toBeGreaterThan(114);
    expect(r.segundo).toBeGreaterThan(r.primero);
    expect(r.segundo-r.primero).toBeLessThan(30);
    expect(r.ordenes.length).toBeGreaterThan(10);
    expect(r.ordenes.every((x,i,l)=>i===0||x>=l[i-1])).toBe(true);
    expect(Math.abs(r.fin)).toBeLessThan(.5);
    expect(r.barra).toBe(1);
    expect(r.parada).toBe(true);
  });

  for(const letra of ["small","huge"]) test("el corte de Android distingue el carril de los controles interiores con letra "+letra, async ({page})=>{
    await abre(page,letra);
    const r=await page.evaluate(async ()=>{
      const g=window.__g, t=document.querySelector(".track-nativo");
      const lee=()=>t.mcImpulso?.()||0, salida=[];
      for(const clase of ["chips","gx-meses","v4-chips","v4-goals","v4-bankpick","v4-ficha-subs","noswipe",""]){
        const interior=document.createElement("div"), nodo=document.createElement("span");
        if(clase==="noswipe") interior.dataset.noswipe="1";
        else interior.className=clase;
        interior.append(nodo);
        t.querySelector(".page[data-raiz]").append(interior);
        const emite=tipo=>{
          const p=new Touch({identifier:1,target:nodo,clientX:240,clientY:200});
          const e=new TouchEvent(tipo,{bubbles:true,touches:tipo==="touchstart"?[p]:[],changedTouches:[p]});
          Object.defineProperty(e,"timeStamp",{value:performance.now()});
          nodo.dispatchEvent(e);
        };
        emite("touchstart");
        const a=lee();
        for(let i=0;i<6;i++) await g.pinta();
        const b=lee();
        emite("touchcancel");
        salida.push([a,b,lee()]);
        interior.remove();
        await g.pinta();
      }
      return {salida,x:t.scrollLeft};
    });
    expect(r.salida.slice(0,-1)).toEqual(Array(7).fill([0,0,0]));
    expect(r.salida.at(-1)).toEqual([0,2,0]);
    expect(r.x).toBe(0);
  });

  for(const [edad,retraso] of [[24.01,12.7],[31.8,12.9]]) test("con aviso de "+edad+" ms entregado tarde, Inicio sale sin esperar el rescate",async ({page})=>{
    await abre(page,"small");
    const r=await page.evaluate(async ({edad,retraso})=>{
      const g=window.__g, t=document.querySelector(".track-nativo"), ordenes=[];
      const original=t.scrollTo;
      t.scrollTo=function(arg){
        ordenes.push([arg.left,arg.behavior,performance.now()]);
        return original.apply(this,arguments);
      };
      try{
        g.toca("touchstart",280,1);
        for(let i=0;i<6;i++)await g.pinta(8.3);
        g.toca("touchmove",263,1);
        await g.pinta(8.3);
        g.toca("touchmove",250,1);
        t.style.scrollSnapType="none";
        t.scrollLeft=24.46;
        const corte=t.mcImpulso();
        await g.pinta(8.3,retraso);
        const hastaFin=edad-retraso;
        g.toca("touchmove",211,hastaFin-7.9);
        g.toca("touchend",null,hastaFin);
        t.scrollLeft=67.39;
        const x=t.scrollLeft;
        const fin=performance.now()+hastaFin;
        await g.pinta(hastaFin+8.3);
        const primero=t.scrollLeft;
        for(let i=0;i<50;i++)await g.pinta();
        return {ordenes,corte,x,primero,fin,final:g.x.at(-1).tr[1],barra:g.activa(),parada:g.parado()};
      }finally{ delete t.scrollTo; }
    },{edad,retraso});
    expect(r.corte).toBe(2);
    expect(r.x).toBeGreaterThan(65);
    expect(r.primero).toBeGreaterThan(r.x+1);
    expect(r.ordenes[0][2]-r.fin).toBeLessThan(9);
    expect(r.ordenes.every(([x,tipo],i,l)=>tipo==="instant"&&(!i||x>=l[i-1][0]))).toBe(true);
    expect(Math.abs(r.final)).toBeLessThan(.5);
    expect(r.barra).toBe(1);
    expect(r.parada).toBe(true);
  });

  for(const letra of ["small","huge"]) test("de Plan a Gastos con tres turnos dobles se llega sin reiniciar con letra "+letra,async ({page})=>{
    await abre(page,letra);
    const r=await page.evaluate(async ()=>{
      const g=window.__g, t=document.querySelector(".track-nativo"), lista=t.children[1];
      const espacio=document.createElement("div"), original=t.scrollTo, ordenes=[];
      espacio.style.height="10240px";
      lista.appendChild(espacio);
      const paso=async (signo,horas=[])=>{
        const desde=signo>0?287:72, origen=t.scrollLeft;
        g.toca("touchstart",desde,1);
        for(let i=0;i<6;i++)await g.pinta();
        g.toca("touchmove",desde-signo*14,2);
        await g.pinta();
        g.toca("touchmove",desde-signo*26,2);
        t.style.scrollSnapType="none";
        for(let i=0;i<6;i++){
          t.scrollLeft=origen+signo*(22+i*10);
          await g.pinta();
        }
        g.toca("touchmove",desde-signo*88,2);
        g.toca("touchend",null,3);
        for(let i=0;i<44;i++) await g.pinta(horas[i]);
      };
      try{
        await paso(1);
        t.scrollTop=3331;
        for(let i=0;i<4;i++)await g.pinta();
        const y=t.scrollTop;
        await paso(1);
        const plan=g.activa(), guardada=lista.scrollTop;
        t.scrollTo=function(arg){
          ordenes.push([arg.left,arg.behavior,performance.now()]);
          return original.apply(this,arguments);
        };
        // La vuelta del teléfono entregó el octavo aviso a los 89 ms,
        // después de tres turnos seguidos con dos refrescos en cada uno.
        await paso(-1,[5.2,7,8.4,8.9,8.8,16.5,16.5,17.4]);
        return {ordenes,plan,y,guardada,recuperada:t.scrollTop,fin:g.x.at(-1).tr[1],barra:g.activa(),parada:g.parado()};
      }finally{ delete t.scrollTo; espacio.remove(); }
    });
    expect(r.plan).toBe(2);
    expect(r.y).toBeGreaterThan(3300);
    expect(Math.abs(r.guardada-r.y)).toBeLessThan(.5);
    expect(r.ordenes.length).toBeGreaterThan(12);
    expect(r.ordenes.every(([x,tipo],i,l)=>tipo==="instant"&&(!i||x<=l[i-1][0]))).toBe(true);
    expect(r.ordenes.at(-1)[2]-r.ordenes[0][2]).toBeLessThan(330);
    expect(r.barra).toBe(1);
    expect(r.parada).toBe(true);
    expect(Math.abs(r.fin)).toBeLessThan(.5);
    expect(Math.abs(r.recuperada-r.y)).toBeLessThan(.5);
  });

  for(const letra of ["small","huge"]) test("una sola frenada tras bajar por Gastos con letra "+letra, async ({page})=>{
    await abre(page, letra);
    const r=await page.evaluate(async ()=>{
      const g=window.__g, t=document.querySelector(".track-nativo");
      const desliza=async ()=>{
        g.toca("touchstart",287,1);
        for(let i=0;i<6;i++) await g.pinta();
        g.toca("touchmove",272,2);
        await g.pinta();
        g.toca("touchmove",260,2);
        for(let i=0;i<5;i++) await g.pinta();
        g.toca("touchmove",195,3);
        g.toca("touchend",null,3.2);
      };
      await desliza();
      for(let i=0;i<50;i++) await g.pinta();
      const lista=t.querySelector('.page[data-pag="gastos"]');
      lista.style.minHeight="2800px";
      t.scrollTop=1240;
      for(let i=0;i<3;i++) await g.pinta();
      const x=t.scrollLeft, y=t.scrollTop;
      await desliza();
      // Aún no se ha dibujado un solo paso. Si la X nativa sigue abierta
      // se suman el primer impulso de Chromium y la frenada de la página.
      const alSoltar=[t.scrollLeft,t.scrollTop,getComputedStyle(t).overflowX];
      const alturas=[];
      for(let i=0;i<12;i++){
        await g.pinta();
        alturas.push(t.scrollTop);
      }
      const parcial=t.scrollLeft;
      g.toca("touchstart",175,1);
      const alTocar=t.scrollLeft;
      g.toca("touchmove",208,2);
      return {x,y,alSoltar,alturas,parcial,alTocar,libre:getComputedStyle(t).overflowX};
    });
    expect(r.x).toBeGreaterThan(200);
    expect(r.y).toBeGreaterThan(1200);
    expect(r.alSoltar).toEqual([r.x,r.y,"hidden"]);
    expect(r.alturas.every(y=>Math.abs(y-r.y)<.5)).toBe(true);
    expect(r.parcial).toBeGreaterThan(r.x+15);
    expect(r.parcial).toBeLessThan(2*r.x-15);
    expect(r.alTocar).toBe(r.parcial);
    expect(r.libre).toBe("auto");
  });

  for(const letra of ["small","huge"]) test("reabrir Ajustes en plena salida conserva la parte visible con letra "+letra, async ({page})=>{
    await abre(page,letra);
    const r=await page.evaluate(async ()=>{
      const g=window.__g, t=document.querySelector(".track-nativo"), aj=document.querySelector(".aj-cajon");
      const borde=()=>aj.getBoundingClientRect().right;
      const mueve=async(x,s)=>{
        g.toca("touchstart",x,1);
        for(const a of [12,24,43,61,79,96]){
          await g.pinta();
          g.toca("touchmove",x+a*s,2);
        }
        g.toca("touchend",null,3);
      };
      await mueve(68,1);
      for(let j=0;j<52;j++)await g.pinta();
      const abre=borde();
      await mueve(143,-1);
      for(let j=0;j<7;j++)await g.pinta();
      // Nuevo contacto en la franja de Inicio, antes de ocultarse el cajón.
      const origen=242;
      const tocaInicio=!!document.elementFromPoint(origen,200).closest(".track-nativo");
      g.toca("touchstart",origen,1);
      for(const d of [12,25]){g.toca("touchmove",origen+d,2);await g.pinta();}
      const antes=borde();
      g.toca("touchmove",origen+43,2);
      const alCoger=borde();
      await g.pinta();
      g.toca("touchmove",origen+62,2);
      const sigue=borde();
      await g.pinta();
      g.toca("touchmove",origen+91,2);
      g.toca("touchend",null,3);
      for(let j=0;j<55;j++)await g.pinta();
      return {abre,tocaInicio,antes,alCoger,sigue,fin:borde(),fondo:t.scrollLeft};
    });
    expect(r.abre).toBeCloseTo(360,0);
    expect(r.tocaInicio).toBe(true);
    expect(r.antes).toBeGreaterThan(30);
    expect(Math.abs(r.alCoger-r.antes)).toBeLessThan(2);
    expect(r.sigue-r.alCoger).toBeCloseTo(19,0);
    expect(r.fin).toBeCloseTo(360,0);
    expect(r.fondo).toBe(0);
  });

  test("el velo de Perfil no cambia de filtro al soltar en un móvil Android",async ({page})=>{
    await abre(page,"small");
    const r=await page.evaluate(async ()=>{
      const g=window.__g, t=document.querySelector(".track-nativo"), velo=document.querySelector(".profile-dim-layer");
      const el=document.elementFromPoint(140,200);
      const filtro=()=>getComputedStyle(velo).backdropFilter;
      const tira=(tipo,d)=>{
        const p=new Touch({identifier:1,target:el,clientX:140+d*.15,clientY:200+d});
        const e=new TouchEvent(tipo,{bubbles:true,cancelable:true,touches:tipo==="touchend"?[]:[p],changedTouches:[p]});
        Object.defineProperty(e,"timeStamp",{value:performance.now()+1});
        el.dispatchEvent(e);
      };
      tira("touchstart",0);
      for(const d of [14,31,49,68,88,113]){
        await g.pinta();
        tira("touchmove",d);
      }
      await g.pinta();
      const antes=filtro();
      tira("touchend",113);
      const estado=[filtro()];
      for(let i=0;i<5;i++){await g.pinta();estado.push(filtro());}
      return {antes,estado,velo:velo.classList.contains("on"),
        abierto:!!document.querySelector(".profile-pull.open"),fondo:[t.scrollLeft,t.scrollTop]};
    });
    expect(r.abierto).toBe(true);
    expect(r.velo).toBe(true);
    expect(r.antes).toBe("none");
    expect(r.estado.every(x=>x===r.antes)).toBe(true);
    expect(r.fondo).toEqual([0,0]);
  });

  // En el teléfono llegó un toque al carril con Ajustes aún entrando.
  // El siguiente cierre reveló que había pasado a Gastos por debajo.
  for(const origen of ["fondo","franja","panel"]) test("volver de Ajustes sin pasar a Gastos desde "+origen, async ({page})=>{
    await abre(page, "small");
    const r=await page.evaluate(async origen=>{
      const g=window.__g, t=document.querySelector(".track-nativo"), aj=document.querySelector(".aj-cajon");
      g.toca("touchstart",68,1);
      for(const d of [11,21,34,48,59,76,88,102]){
        await g.pinta();
        g.toca("touchmove",68+d,2);
      }
      g.toca("touchend",null,3);
      for(let i=0;i<8;i++) await g.pinta();
      const p=aj.getBoundingClientRect(), xs=[];
      const abierta=document.documentElement.classList.contains("settings-open");
      const x=origen==="panel"?Math.min(149,p.right-15):338;
      const dentro=!!document.elementFromPoint(x,200).closest(".aj-cajon");
      function mueve(tipo,dx){
        if(origen!=="fondo"){ g.toca(tipo,x-dx,2); return; }
        // Imitar la entrega del evento con destino ya asignado a la página.
        const toque=new Touch({identifier:1,target:t,clientX:x-dx,clientY:200});
        const e=new TouchEvent(tipo,{bubbles:true,touches:tipo==="touchend"?[]:[toque],changedTouches:[toque]});
        Object.defineProperty(e,"timeStamp",{value:performance.now()+2});
        t.dispatchEvent(e);
      }
      mueve("touchstart",0);
      for(let i=0;i<3;i++)await g.pinta();
      const antes=aj.getBoundingClientRect().left;
      mueve("touchmove",14);
      const despues=aj.getBoundingClientRect().left;
      for(const dx of [26,39,55,74,89,101]){
        await g.pinta();
        mueve("touchmove",dx);
        xs.push(t.scrollLeft);
      }
      mueve("touchend",101);
      for(let i=0;i<55;i++){await g.pinta();xs.push(t.scrollLeft);}
      return {abierta,dentro,antes,despues,x,fin:aj.getBoundingClientRect().left,
        mayor:Math.max(...xs),barra:g.activa()};
    },origen);
    expect(r.abierta).toBe(true);
    expect(r.dentro).toBe(origen==="panel");
    expect(r.mayor).toBeLessThan(1);
    expect(r.antes).toBeLessThan(-25);
    expect(Math.abs(r.despues-r.antes+14)).toBeLessThan(2);
    expect(r.fin).toBeLessThan(-359);
    expect(r.barra).toBe(0);
  });

  test("al encadenar la vuelta desde Gastos hay que pasar por Inicio antes de Ajustes", async ({page}) => {
    await abre(page, "small");
    await expect(page.locator(".track-nativo")).toHaveCount(1);
    // El WebView agrupa el último movimiento con la suelta. Todavía no ha
    // entregado la X a la página. La barra sí puede señalar el destino.
    const pasa = async (x, dir, cuadros) => page.evaluate(async ({x, dir, cuadros}) => {
      const g = window.__g;
      g.toca("touchstart", x, 1);
      for (let i=0; i<6; i++) await g.pinta();
      g.toca("touchmove", x+dir*15, 2);
      await g.pinta();
      g.toca("touchmove", x+dir*27, 2);
      for (let i=0; i<5; i++) await g.pinta();
      g.toca("touchmove", x+dir*84, 3);
      g.toca("touchend", null, 3.2);
      for (let i=0; i<cuadros; i++) await g.pinta();
      return { barra:g.activa(), parada:g.parado(), posiciones:g.x.at(-1).tr,
        abierta:document.documentElement.classList.contains("settings-open") };
    }, {x,dir,cuadros});
    const enMarcha = await pasa(292,-1,24);
    expect(enMarcha.barra).toBe(1);
    expect(enMarcha.parada).toBe(false);
    expect(enMarcha.posiciones[1]).toBeGreaterThan(0);
    expect(enMarcha.posiciones[1]).toBeLessThan(160);
    const vuelve = await pasa(176,1,48);
    expect(vuelve.barra).toBe(0);
    expect(vuelve.parada).toBe(true);
    expect(vuelve.abierta).toBe(false);
    expect(Math.abs(vuelve.posiciones[0])).toBeLessThan(.5);
    expect((await pasa(92,1,48)).abierta).toBe(true);
  });

  test("interrumpir la llegada a Inicio a mitad de camino no deja la lista bajo Ajustes", async ({page})=>{
    await abre(page, "small");
    const a=await page.evaluate(async ()=>{
      const g=window.__g;
      const pasa=async (desde,dir,n)=>{
        g.toca("touchstart",desde,1);
        for(let i=0;i<5;i++)await g.pinta();
        g.toca("touchmove",desde+dir*15,2);
        await g.pinta();
        g.toca("touchmove",desde+dir*28,2);
        for(let i=0;i<6;i++)await g.pinta();
        g.toca("touchmove",desde+dir*96,2);
        g.toca("touchend",null,3);
        for(let i=0;i<n;i++)await g.pinta();
      };
      await pasa(292,-1,50);
      await pasa(90,1,16);
      const antes=g.x.at(-1).tr[0];
      await pasa(90,1,48);
      return {antes,fin:g.x.at(-1),barra:g.activa(),parada:g.parado()};
    });
    expect(a.antes).toBeLessThan(-30);
    expect(a.antes).toBeGreaterThan(-180);
    expect(a.fin.aj).toBe(-360);
    expect(Math.abs(a.fin.tr[0])).toBeLessThan(.5);
    expect(a.barra).toBe(0);
    expect(a.parada).toBe(true);
  });

  for (const letra of ["small","huge"]) test("Ajustes llega en 320 ms al abrir y cerrar con letra "+letra, async ({page}) => {
    await abre(page, letra);
    for(const dir of [1,-1]){
      const pasos = [5,12,16,16,16,15,12].map(n=>n*dir);
      const a = await gesto(page, {x0:dir>0?60:320,pasos,sigue:39});
      const pos = a.x.slice(a.k).map(x=>x.aj);
      expect(Math.abs(pos.at(-1)-(dir>0?0:-360))).toBeLessThan(.5);
      expect(pos.slice(1).every((x,i)=>(x-pos[i])*dir>=-.5)).toBe(true);
      expect((await cajon(page)).open).toBe(dir>0);
    }
  });

  test("Atrás a medio abrir Ajustes parte del lugar visible", async ({page}) => {
    await abre(page);
    await gesto(page, {pasos:GESTOS.rapido.pasos, x0:60, sigue:10});
    const antes=(await cajon(page)).x;
    expect(antes).toBeLessThan(-20);
    expect(antes).toBeGreaterThan(-300);
    await page.evaluate(async ()=>{
      document.querySelector(".aj-cajon .back").click(); await window.__g.pinta();
    });
    expect(Math.abs((await cajon(page)).x-antes)).toBeLessThan(20);
    await page.evaluate(async ()=>{for(let i=0;i<70;i++) await window.__g.pinta();});
    expect(await cajon(page)).toEqual({ x:-360,open:false,dragging:false,estilo:"" });
  });

  for(const letra of ["small","huge"]) test("de Perfil a Ajustes conserva el fondo y protege el botón de Inicio con letra "+letra,async ({page})=>{
    await abre(page,letra,{accounts:[],obAccounts:[],investments:[],assets:[],debts:[],expenses:[]});
    const r=await page.evaluate(async ()=>{
      const g=window.__g, tr=document.querySelector(".track-nativo"),
        boton=tr.querySelector('[data-pag="dash"] [data-testid="hero-first-acc"] button'),
        perfil=document.querySelector(".profile-pull"), cajon=document.querySelector(".aj-cajon");
      const css=new Map(), filas=[], tapas=[], finales=[];
      const foto=()=>{
        const b=boton.getBoundingClientRect();
        return [boton.isConnected,b.left,b.top,b.width,b.height,getComputedStyle(boton).pointerEvents,
          getComputedStyle(tr).overflow,tr.scrollLeft,tr.scrollTop];
      };
      const base=foto(), fase=async n=>{
        for(let i=0;i<n;i++){
          await g.pinta();
          // Al comenzar Ajustes aún se está retirando el velo del perfil.
          for(const el of [perfil,document.querySelector(".profile-dim-layer")]){
            for(const a of el.getAnimations()){
              if(!css.has(a)){a.pause();css.set(a,performance.now());}
              const ms=performance.now()-css.get(a);
              if(ms>=a.effect.getComputedTiming().endTime)a.finish();
              else a.currentTime=ms;
            }
          }
          filas.push(foto());
        }
      };
      const tira=async (x,dx,dy,espera,cancela=false)=>{
        const el=document.elementFromPoint(x,160);
        const emite=(tipo,f)=>{
          const p=new Touch({identifier:1,target:el,clientX:x+dx*f,clientY:160+dy*f});
          const e=new TouchEvent(tipo,{bubbles:true,cancelable:true,touches:/end|cancel/.test(tipo)?[]:[p],changedTouches:[p]});
          Object.defineProperty(e,"timeStamp",{value:performance.now()+1});
          el.dispatchEvent(e);
        };
        emite("touchstart",0);await fase(6);
        for(let j=1;j<=6;j++){emite("touchmove",j/6);await fase(1);}
        // A la derecha aún asoma Inicio. Un segundo dedo no puede tocarlo.
        tapas.push(!document.elementFromPoint(324,185).closest(".app-shell"));
        emite(cancela?"touchcancel":"touchend",1);
        await fase(espera);
        finales.push([perfil.classList.contains("open"),cajon.classList.contains("open")]);
      };
      await tira(132,5,85,46);
      await tira(132,14,84,35);
      await tira(58,81,8,50);
      await tira(245,-90,3,50);
      await tira(58,81,8,50,true);
      const b=boton.getBoundingClientRect();
      return {base,tapas,finales,cambios:filas.filter(f=>f.some((v,i)=>v!==base[i])).slice(0,2),
        libre:document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)===boton};
    });
    expect(r.finales).toEqual([[true,false],[false,false],[false,true],[false,false],[false,false]]);
    expect(r.libre).toBe(true);
    expect(r.tapas).toEqual([true,true,true,true,true]);
    expect(r.cambios).toEqual([]);
  });
});
