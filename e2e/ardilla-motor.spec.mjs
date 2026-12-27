import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";
import { seedLoggedInDashboard } from "./fixtures.mjs";

/* i312 (22/12/2026): el motor de la ardilla (src/lazy/ardilla.js). Al final, dentro de la app; antes, en una página propia: la
   figura como la deja la carga (fuera de `#mc-load`, en `.mcl-tapa`) y el botón dentro de una página de
   `.track`, que se aparca con las mismas clases. El reloj lo mueve la prueba: `vivos` son los
   temporizadores pendientes y `salta()` dispara el único que haya.
   También vale en WebKit: MC_IOS_TESTDIR=e2e npx playwright test --config=playwright.ios.config.mjs ardilla-motor */
const DIBUJO = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 9 9'%3E%3Cpath fill='%23fff' d='M1 1h7v7H1z'/%3E%3C/svg%3E";
const ARD = `<span class="ard"><span class="ard-salto"><span class="ard-hueco"><span class="ard-cola"><span class="ard-mece"><img alt="" src="${DIBUJO}"></span></span></span><img class="ard-cuerpo" alt="" src="${DIBUJO}"><i class="ard-ojo"></i></span></span>`;
const HTML = (zoom) => `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>
  html,body{margin:0;height:100%;overflow:hidden} .page{position:fixed;inset:0;overflow:auto} .largo{height:3000px}
  .track.scroll-host-park .page:not(.page-scroll-host){visibility:hidden;pointer-events:none}
  .ardilla{position:absolute;left:300px;top:30px;width:48px;height:48px;border:0;padding:0;border-radius:50%;background:#17171B}
  .ardilla .ard{position:absolute;left:5px;top:7px;width:36px;height:36px}
  #mc-load,.tapa{position:fixed;inset:0;background:#0B140F} .mcl-tapa{position:fixed;left:60px;top:260px;pointer-events:none}
  .ard{position:relative;display:block;width:116px;height:116px} .ard-salto,.ard-cola,.ard-mece,.ard img{position:absolute;inset:0;width:100%;height:100%;display:block}
  .ard-salto{transform-origin:50% 93.26%} .ard-hueco{position:absolute;inset:-45%} .ard-cola,.ard-mece{transform-origin:55.263% 70%}
  .ard-ojo{position:absolute;left:26.184%;top:29.809%;width:4.056%;height:8.975%;border-radius:99px;background:#0A0A0C;transform:rotate(-13.45deg)}
</style><body style="zoom:${zoom}"><div class="track scroll-host-park"><div class="page page-scroll-host"><div class="cab">
  <button class="ardilla">${ARD}</button></div><div class="largo"></div></div><div class="page"></div></div>
<div id="mc-load"></div><div class="mcl-tapa">${ARD}</div><script>
  var vivos=new Map(), adelanto=0, usadas=new Set(), dobles=[], $=function(s){ return document.querySelector(s); };
  (function(){
    var n=0, ya=performance.now.bind(performance), anima=Element.prototype.animate;
    window.setTimeout=function(f,ms){ vivos.set(++n,{f:f,ms:ms}); return n; }; window.clearTimeout=function(id){ vivos.delete(id); };
    performance.now=function(){ return ya()+adelanto; };
    window.salta=function(){ var e=[...vivos][0]; vivos.delete(e[0]); adelanto+=e[1].ms; e[1].f(); };
    Element.prototype.animate=function(p,o){ var a=anima.call(this,p,o), giros=0;
      a.effect.getKeyframes().forEach(function(k){ Object.keys(k).forEach(function(c){ usadas.add(c); }); });
      this.getAnimations().forEach(function(x){ if(x.playState==="running"&&"transform" in x.effect.getKeyframes()[0]) giros++; });
      if(giros>1) dobles.push(this.className); return a; };
  })();
  var boton=$(".ardilla"), suya=boton.firstElementChild, figura=$(".mcl-tapa .ard");
  function caja(el){ var r=el.getBoundingClientRect(); return [r.left,r.top,r.right,r.bottom]; }
  function lejos(a,b){ return Math.max.apply(null,a.map(function(x,i){ return Math.abs(x-b[i]); })); }
  function congela(ms){ document.getAnimations().forEach(function(a){ a.pause(); a.currentTime=ms; }); }
  function sigue(){ document.getAnimations().forEach(function(a){ a.play(); }); }
  function ve(el){ return +getComputedStyle(el).opacity; }
  function m(el){ return new DOMMatrix(getComputedStyle(el).transform); }
</script><script src="/ardilla.js"></script></body>`;

async function abre(page, zoom = 1) {
  await page.route("**/ardilla-prueba.html", (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: HTML(zoom) }));
  await page.goto("/ardilla-prueba.html");
}
const activas = (page) => page.evaluate(() => document.getAnimations().length);
const relojes = (page) => page.evaluate(() => [...vivos.values()].map((v) => v.ms));
/* Con el botón ya vigilado y la cortina fuera, que es como lo deja la carga. */
async function vive(page) {
  await abre(page);
  await page.evaluate(() => { $("#mc-load").remove(); $(".mcl-tapa").remove(); window.fin = mcArdilla.vive(boton); });
  await expect.poll(() => relojes(page)).toHaveLength(1);
}
const gesto = (page, i) => page.evaluate((i) => { Math.random = () => i / 4 + 0.01; salta(); }, i);

for (const zoom of [1, 0.92]) test(`se agacha, da la voltereta y aterriza sobre la del botón (zoom ${zoom})`, async ({ page }) => {
  await abre(page, zoom);
  const v = await page.evaluate(() => {
    const antes = caja(figura), r = { va: mcArdilla.vuela(figura) }, meta = caja(suya);
    r.toca = document.elementsFromPoint((antes[0] + antes[2]) / 2, (antes[1] + antes[3]) / 2).includes(figura);
    congela(0); r.salida = lejos(caja(figura), antes);
    congela(133); r.agachada = m(figura.querySelector(".ard-salto")).d; r.quieta = lejos(caja(figura), antes);
    congela(370); r.media = m(figura).a; r.alta = caja(figura)[1];
    congela(599.9); r.llega = lejos(caja(figura), meta); r.vuelta = m(figura); r.vuelta = [r.vuelta.b, r.vuelta.a > 0]; r.antes = [ve(figura), ve(suya)];
    congela(600.1); r.luego = [ve(figura), ve(suya)]; r.bota = 0;
    congela(680); r.bota = m(boton).a; r.crece = suya.getBoundingClientRect().width - (meta[2] - meta[0]);
    sigue(); return r;
  });
  expect(v.va).toBe(true);
  expect(v.toca, "la figura no puede tapar los toques").toBe(false);
  expect(v.salida).toBeLessThan(0.5);
  expect(v.agachada).toBeCloseTo(0.83, 2);
  expect(v.quieta).toBeLessThan(0.5);
  expect(v.media).toBeLessThan(0);
  expect(v.llega).toBeLessThanOrEqual(0.5);
  expect(v.vuelta).toEqual([expect.closeTo(0, 3), true]);
  expect(v.antes).toEqual([1, 0]);
  expect(v.luego).toEqual([0, 1]);
  expect(v.bota).toBeGreaterThan(1.05);
  expect(Math.abs(v.crece)).toBeLessThan(0.5);
  await expect.poll(() => activas(page)).toBe(0);
  expect(await page.evaluate(() => [document.querySelectorAll(".ard").length, figura.isConnected, suya.style.opacity])).toEqual([1, false, ""]);
});

test("a medio rebote y con la cabecera entrando: ni salto al soltarla ni aterrizaje torcido", async ({ page }) => {
  await abre(page);
  const v = await page.evaluate(() => {
    const cuerpo = figura.querySelector(".ard-cuerpo"), cola = figura.querySelector(".ard-cola img");
    const carga = [figura.querySelector(".ard-salto").animate([{ transform: "translate(0,-6%) scale(1.1,.8)" }, { transform: "none" }], 1300),
      figura.querySelector(".ard-cola").animate([{ transform: "rotate(14deg)" }, { transform: "none" }], 1300)];
    carga.forEach((a) => { a.pause(); a.currentTime = 300; });
    $(".cab").animate([{ transform: "translateY(14px)" }, { transform: "none" }], 320);
    const antes = [caja(cuerpo), caja(cola)], va = mcArdilla.vuela(figura);
    carga.forEach((a) => a.cancel()); // lo hace la carga en cuanto se la quedan
    figura.getAnimations({ subtree: true }).forEach((a) => { a.pause(); a.currentTime = 0; });
    const r = { va, cuerpo: lejos(caja(cuerpo), antes[0]), cola: lejos(caja(cola), antes[1]) };
    figura.getAnimations({ subtree: true }).forEach((a) => a.play());
    return r;
  });
  expect(v.va).toBe(true);
  expect(v.cuerpo).toBeLessThan(0.5);
  expect(v.cola).toBeLessThan(0.5);
  await page.waitForFunction(() => figura.getAnimations().length > 1);
  expect(await page.evaluate(() => { congela(599.9); const d = lejos(caja(figura), caja(suya)); sigue(); return d; })).toBeLessThanOrEqual(0.5);
  await expect.poll(() => page.evaluate(() => figura.isConnected)).toBe(false);
  expect(await page.evaluate(() => dobles)).toEqual([]);
});

/* En el tema claro la de la carga es oscura y la de su botón, blanca (#1185, 22/12). Cambiada de golpe al llegar parpadea. */
test("en claro sale oscura y llega blanca: se aclara al final, encima de sí misma", async ({ page }) => {
  await abre(page);
  const v = await page.evaluate(() => {
    figura.querySelector(".ard-ojo").classList.add("ard-osc");
    const piezas = () => [...figura.querySelectorAll("img,.ard-ojo")], suyas = piezas(), r = { va: mcArdilla.vuela(figura) };
    const blancas = piezas().filter((n) => !suyas.includes(n));
    r.encima = blancas.map((n) => suyas.indexOf(n.previousElementSibling)); r.ojo = blancas.at(-1).className;
    r.ven = [0, 490, 550, 599.9].map((ms) => { congela(ms); return [blancas.map(ve), suyas.map(ve)]; });
    sigue(); return r;
  });
  const sin = [0, 0, 0], con = [1, 1, 1], casi = (n) => Array(3).fill(expect.closeTo(n, 2));
  expect(v).toEqual({ va: true, encima: [0, 1, 2], ojo: "ard-ojo", ven: [[sin, con], [sin, con], [casi(0.5), con], [casi(1), con]] });
  await expect.poll(() => activas(page)).toBe(0);
  expect(await page.evaluate(() => [figura.isConnected, document.querySelectorAll(".ard img").length, document.querySelectorAll(".ard-ojo").length])).toEqual([false, 2, 1]);
});

test("solo transform y opacity, y un giro por pieza", async ({ page }) => {
  await abre(page);
  await page.evaluate(() => { $("#mc-load").remove(); mcArdilla.vuela(figura); });
  await expect.poll(() => activas(page)).toBe(0);
  await page.evaluate(() => mcArdilla.vive(boton));
  await expect.poll(() => relojes(page)).toHaveLength(1);
  for (let i = 0; i < 4; i++) { await gesto(page, i); expect(await activas(page)).toBeGreaterThan(0); await expect.poll(() => activas(page)).toBe(0); }
  await page.locator(".ardilla").click();
  const v = await page.evaluate(() => ({ usadas: [...usadas].sort(), dobles }));
  expect(v).toEqual({ usadas: ["composite", "computedOffset", "easing", "offset", "opacity", "transform"], dobles: [] });
});

test("si no puede volar devuelve false y no toca nada", async ({ page }) => {
  await abre(page);
  const prueba = (pon, quita) => page.evaluate(([pon, quita]) => {
    const deja = new Function(pon)(), antes = document.body.innerHTML, va = mcArdilla.vuela(figura);
    const r = [va, antes === document.body.innerHTML, document.getAnimations().length]; new Function("deja", quita)(deja); return r;
  }, [pon, quita]);
  const no = [false, true, 0];
  expect(await prueba("document.documentElement.className='reduce-motion'", "document.documentElement.className=''"), "ajuste").toEqual(no);
  expect(await prueba("boton.className=''", "boton.className='ardilla'"), "sin botón").toEqual(no);
  expect(await prueba("suya.remove()", "boton.append(suya)"), "botón sin ardilla").toEqual(no);
  expect(await prueba("document.body.insertAdjacentHTML('beforeend','<div class=tapa></div>')", "$('.tapa').remove()"), "candado encima").toEqual(no);
  expect(await prueba("$('.page').scrollTop=40", "$('.page').scrollTop=0"), "a medias").toEqual(no);
  expect(await prueba("$('.page').className='page'", "$('.page').className='page page-scroll-host'"), "aparcada").toEqual(no);
  expect(await prueba("var a=Element.prototype.animate; delete Element.prototype.animate; return a", "Element.prototype.animate=deja"), "sin animate").toEqual(no);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await prueba("", ""), "sistema").toEqual(no);
  await page.evaluate(() => mcArdilla.vive(boton));
  await page.waitForTimeout(200);
  expect([await relojes(page), await activas(page)]).toEqual([[], 0]);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  expect(await page.evaluate(() => mcArdilla.vuela(figura)), "y con todo en su sitio, vuela").toBe(true);
});

test("un gesto cada 15 a 20 s; entre gestos, nada activo y un temporizador", async ({ page }) => {
  await vive(page);
  const [ms] = await relojes(page);
  expect(ms).toBeGreaterThanOrEqual(15000);
  expect(ms).toBeLessThanOrEqual(20000);
  expect(await activas(page)).toBe(0);
  await gesto(page, 0);
  expect(await activas(page)).toBe(1);
  await expect.poll(() => activas(page)).toBe(0);
  // Un toque cualquiera, también al acabar un arrastre (`touchend`), pide 10 s de calma.
  for (const tipo of ["pointerdown", "touchend"]) {
    await page.evaluate((tipo) => { const e = [...vivos.values()][0]; adelanto += e.ms - 4000; e.ms = 4000; dispatchEvent(new Event(tipo)); salta(); }, tipo);
    expect(await activas(page), tipo).toBe(0);
    const falta = await relojes(page);
    expect(falta).toEqual([expect.closeTo(6000, -2)]);
    await page.evaluate(() => { const [e] = vivos.values(); salta(); });
    expect(await activas(page), tipo).toBeGreaterThan(0);
    await expect.poll(() => activas(page)).toBe(0);
    expect(await relojes(page)).toHaveLength(1);
  }
});

test("al tocar: a medio gesto, saltito y quieta; quieta, nada; a ella, saltito sin retrasar su acción", async ({ page }) => {
  await vive(page);
  const bota = () => page.evaluate(() => boton.getAnimations().length);
  await page.mouse.click(60, 500);
  expect(await activas(page)).toBe(0);
  await page.evaluate(() => { adelanto += 1e4; });
  await gesto(page, 0);
  expect(await bota()).toBe(0);
  await page.mouse.click(60, 500);
  expect(await bota()).toBe(1);
  await expect.poll(() => activas(page)).toBe(0);
  await page.evaluate(() => boton.addEventListener("click", () => { window.alAbrir = document.getAnimations().length; }));
  await page.locator(".ardilla").click();
  expect(await page.evaluate(() => window.alAbrir)).toBeGreaterThan(0);
  await expect.poll(() => activas(page)).toBe(0);
  expect(await relojes(page)).toHaveLength(1);
});

test("aparcada, con una hoja encima, fuera de la vista o en segundo plano: ni gestos ni temporizador", async ({ page }) => {
  await vive(page);
  const casos = {
    aparcada: ["$('.page').classList.remove('page-scroll-host')", "$('.page').classList.add('page-scroll-host')", true],
    hoja: ["document.body.insertAdjacentHTML('beforeend','<div class=tapa></div>')", "$('.tapa').remove()", false],
    "hoja de dentro": ["$('.largo').innerHTML='<div class=tapa></div>'; document.documentElement.className='sheet-open'", "$('.largo').innerHTML=''; document.documentElement.className=''", false],
    "fuera de la vista": ["$('.page').scrollTop=400", "$('.page').scrollTop=0", true],
    "segundo plano": ["Object.defineProperty(document,'hidden',{value:true,configurable:true}); document.dispatchEvent(new Event('visibilitychange'))", "delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))", true],
    "reducir movimiento": ["document.documentElement.className='reduce-motion'", "document.documentElement.className=''", false],
  };
  for (const [caso, [pon, quita, corta]] of Object.entries(casos)) {
    await gesto(page, 0);
    expect(await activas(page), caso).toBe(1);
    await page.evaluate(pon);
    await expect.poll(() => relojes(page), { message: caso }).toEqual([]);
    if (corta) expect(await activas(page), caso + ": se corta").toBe(0); else await expect.poll(() => activas(page)).toBe(0);
    await page.evaluate(quita);
    await expect.poll(() => relojes(page), { message: caso + ": vuelve" }).toHaveLength(1);
  }
});

test("un solo juego, y al desconectar no queda nada", async ({ page }) => {
  await page.addInitScript(() => { window.oyentes = 0;
    for (const [f, n] of [["addEventListener", 1], ["removeEventListener", -1]]) { const de = EventTarget.prototype[f];
      EventTarget.prototype[f] = function (t, g, o) { if (/^(pointerdown|touchend|visibilitychange)$/.test(t)) { window.oyentes += n; if (n > 0 && !o.passive) window.pesados = 1; } return de.call(this, t, g, o); }; } });
  await vive(page);
  expect(await page.evaluate(() => [mcArdilla.vive(boton) === fin, vivos.size, oyentes, window.pesados])).toEqual([true, 1, 3, undefined]);
  await gesto(page, 0);
  await page.evaluate(() => fin());
  expect([await activas(page), await relojes(page), await page.evaluate(() => oyentes)]).toEqual([0, [], 0]);
  await page.locator(".ardilla").click();
  await page.evaluate(() => { document.documentElement.className = "x"; });
  await page.waitForTimeout(150);
  expect([await activas(page), await relojes(page)]).toEqual([0, []]);
});

/* DENTRO DE LA APP, con las capas, los estilos y la pantalla de carga de verdad. Se apunta en cada fotograma qué ardilla
   se ve (`una` es la de la carga; `otra`, la del botón, que con la cortina entera no se ve) y, justo antes de que la
   primera se quite, cuánto se aparta de la segunda. `ms` fija dónde pilla al salto el final de la carga, que depende de
   lo que tarde este ordenador: con 1300 ya está en el suelo y con 130 va por el aire. Por lo mismo la cortina no se
   levanta hasta que ella ha salido: en el iPhone sale después de montar React, y aquí se le podía adelantar. */
const IPAD = [[820, 1180], [1180, 820]];
async function arranca(page, { ms = 1300, dentro = true, candado = false, plataforma = "web", pantalla, ...estado } = {}) {
  if (pantalla) await page.setViewportSize({ width: pantalla[0], height: pantalla[1] });
  await page.addInitScript(({ ms, plataforma }) => {
    if (plataforma !== "web") window.Capacitor = { getPlatform: () => plataforma, isNativePlatform: () => true, Plugins: {} };
    const v = window.__v = { vuelos: [], fotos: [], vive: 0, fin: 0, lejos: null }, q = (s) => document.querySelector(s), parados = [], saltos = window.__saltos = [];
    const caja = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
    const ve = (e) => { let o = e ? 1 : 0; for (; e && e.nodeType === 1; e = e.parentNode) o *= getComputedStyle(e).opacity; return o; };
    const animate = Element.prototype.animate, quita = Element.prototype.remove, cada = window.setInterval;
    Element.prototype.animate = function (...a) {
      const x = animate.apply(this, a);
      if (this.closest("#mc-load")) { saltos.push(x); if (ms < 657) { x.pause(); parados.push(x); } x.currentTime = ms; }
      return x;
    };
    window.setInterval = (f, ms, ...a) => cada(ms === 60 ? () => { if (!q("#mc-load.mcl-espera")) f(); } : f, ms, ...a); // el vigilante de la carga
    new MutationObserver((_, ojo) => { // el salto sigue en cuanto la carga empieza a irse
      if (!q("#mc-load") || document.documentElement.classList.contains("mc-cargando")) return;
      ojo.disconnect(); parados.splice(0).forEach((x) => x.play());
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["class"] });
    let motor;
    Object.defineProperty(window, "mcArdilla", { configurable: true, get: () => motor, set(m) {
      motor = { ...m, vuela(figura) {
        v.salto = saltos[0] && saltos[0].currentTime; v.entera = ["#mc-load", ".mcl-name"].map((s) => ve(q(s)));
        const va = m.vuela(figura); v.vuelos.push(va);
        if (va) figura.remove = function () { const suya = caja(q(".ardilla .ard")); v.lejos = Math.max(...caja(this).map((x, i) => Math.abs(x - suya[i]))); quita.call(this); };
        return va;
      }, vive(boton) { v.vive++; const fin = m.vive(boton); return () => { v.fin++; fin(); }; } };
    } });
    const mira = () => {
      const l = q("#mc-load"), una = q("body>.ard") || q(".mcl-tapa .ard"), telon = l ? +getComputedStyle(l).opacity : 0, fuvy = q(".mcl-name");
      const foto = { telon, una: ve(una), otra: telon < 1 ? ve(q(".ardilla .ard")) : 0, palabra: ve(fuvy), seVa: !!fuvy && fuvy.style.opacity === "0" };
      if (una) {
        const [x0, y0, x1, y1] = caja(una), debajo = document.elementFromPoint((x0 + x1) / 2, (y0 + y1) / 2);
        Object.assign(foto, { boca: new DOMMatrix(getComputedStyle(una).transform).a < 0, tapa: !(debajo && debajo.closest("#root")) });
      }
      if (l || una || q(".ardilla")) v.fotos.push(foto);
      requestAnimationFrame(mira);
    };
    requestAnimationFrame(mira);
  }, { ms, plataforma });
  if (dentro) await seedLoggedInDashboard(page, { accounts: [{ id: "c1", ent: "caixabank", name: "Cuenta sintética", value: 1234.56 }], ...estado,
    settings: { autoPrices: false, theme: "green", lang: "es", globito: true, ...estado.settings } });
  if (candado) await page.addInitScript(() => localStorage.setItem("bio_cred", "1"));
  await page.goto("/", { waitUntil: "commit" }); // sin esperar a `load`, que con el motor retenido no llega
}
/* La carga ya se ha ido entera, con o sin voltereta. */
const acabada = (page) => page.waitForFunction(() => window.__v.fotos.length && !document.querySelector("#mc-load,.mcl-tapa,body>.ard"), null, { timeout: 30_000 });
/* Tocarla da su saltito y abre «Pregúntame»: es que el motor está enganchado a este botón. */
async function salta(page) {
  const boton = page.locator(".page-live .ardilla");
  await boton.evaluate((el) => el.addEventListener("click", () => { window.__v.salta = el.getAnimations().length; }, { once: true }));
  await boton.click();
  expect(await page.evaluate(() => window.__v.salta), "da su saltito al tocarla").toBeGreaterThan(0);
  await expect(page.getByRole("dialog", { name: "Pregúntame" })).toBeVisible();
}

for (const [como, ms] of [["con ella en el suelo", 1300], ["con ella aún en el aire", 130]]) for (const pantalla of [undefined, ...IPAD]) {
  test(`en la app${pantalla ? ` del iPad (${pantalla.join("x")})` : ""}, ${como}: voltereta de la carga a su botón, sin dos a la vez y sin tapar toques`, async ({ page }) => {
    await arranca(page, { ms, pantalla, plataforma: pantalla ? "ios" : "web" });
    await acabada(page);
    const v = await page.evaluate(() => window.__v);
    expect(v.vuelos).toEqual([true]);
    // Aterriza a los 657, pero aquí el salto se reanuda algún fotograma tarde: basta con que no salga desde los 130.
    expect(v.salto, "antes de la voltereta, aterriza").toBeGreaterThan(400);
    expect(v.lejos, "se posa encima de la de su botón").toBeLessThan(1);
    expect(v.fotos.some((f) => f.boca), "da la vuelta entera").toBe(true);
    expect(v.fotos.filter((f) => f.una > 0.02 && f.otra > 0.02), "dos ardillas a la vez").toEqual([]);
    // Desde que ella sale: con el móvil frenado, la cortina se pinta uno o dos fotogramas antes que la ardilla.
    expect(v.fotos.slice(v.fotos.findIndex((f) => f.una > 0.02)).filter((f) => f.una <= 0.02 && f.otra <= 0.02), "ninguna").toEqual([]);
    expect(v.fotos.filter((f) => f.telon < 1 && f.tapa), "debajo de ella se puede tocar").toEqual([]);
    expect(v.entera, "al ir a volar, la carga y la palabra siguen enteras").toEqual([1, 1]);
    await expect.poll(() => page.evaluate(() => document.querySelector(".ardilla").getAnimations({ subtree: true }).length), "quieta, nada activo").toBe(0);
    expect(v.vive, "un solo juego").toBe(1);
    await salta(page);
  });
}

/* Al aterrizar la app aún está arrancando: si el relevo lo diera el hilo principal, con él ocupado no habría ninguna
   ardilla hasta que acabase. Mientras dura, el DOM no contesta: se miran los fotogramas que pinta el compositor. */
test("en la app, con el hilo ocupado al aterrizar: la de su botón sale igual", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "los fotogramas salen por CDP");
  await page.addInitScript(() => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...a) {
      if (!window.__atasco && window.mcArdilla && this.parentNode === document.body && a[0].opacity) {
        window.__atasco = 1;
        setTimeout(() => { const t = Date.now(); window.__atasco = [t + 250, t + 450]; while (Date.now() < t + 500); }, 450); // ella aterriza a los 600
      }
      return animate.apply(this, a);
    };
  });
  const cdp = await page.context().newCDPSession(page), pelicula = [];
  cdp.on("Page.screencastFrame", (f) => { pelicula.push(f); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); });
  await arranca(page);
  await cdp.send("Page.startScreencast", { format: "png", maxWidth: 393, maxHeight: 851 });
  await acabada(page);
  await cdp.send("Page.stopScreencast");
  const { de, a, x, y, ancho } = await page.evaluate(() => { const r = document.querySelector(".page-live .ardilla").getBoundingClientRect(), [de, a] = window.__atasco;
    return { de, a, x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, ancho: innerWidth }; });
  const claros = pelicula.filter((f) => f.metadata.timestamp * 1000 > de && f.metadata.timestamp * 1000 < a).map((f) => {
    const png = PNG.sync.read(Buffer.from(f.data, "base64")), k = png.width / ancho; let n = 0;
    for (let j = -15; j < 15; j++) for (let i = -15; i < 15; i++) if (png.data[(Math.round((y + j) * k) * png.width + Math.round((x + i) * k)) * 4] > 190) n++;
    return n;
  });
  expect(claros.length, "se pinta con el hilo ocupado").toBeGreaterThan(3);
  expect(Math.min(...claros), "la ardilla, en su botón: " + claros).toBeGreaterThan(200);
});

for (const [donde, como] of [["con candado", { candado: true }], ["en la bienvenida", { dentro: false }],
  ["con «reducir movimiento» en el móvil", { sistema: true }], ["con «reducir movimiento» en Ajustes", { settings: { reduceMotion: true } }]]) for (const pantalla of [undefined, ...IPAD]) {
  test(`en la app${pantalla ? ` del iPad (${pantalla.join("x")})` : ""} no vuela ${donde}: se va con la pantalla de carga`, async ({ page }) => {
    const { sistema, ...estado } = como;
    if (sistema) await page.emulateMedia({ reducedMotion: "reduce" });
    await arranca(page, { ...estado, pantalla, plataforma: pantalla ? "ios" : "web" });
    await acabada(page);
    const v = await page.evaluate(() => window.__v);
    expect(v.vuelos, "se le ofrece y no la quiere").toEqual([false]);
    expect(v.fotos.filter((f) => f.telon < 0.95 && f.una > 0.05), "no se queda encima de lo que haya debajo").toEqual([]);
    expect(await page.locator(".ardilla").count(), "solo hay botón si lo que sale es Inicio").toBe(estado.candado || estado.dentro === false ? 0 : 1);
    if (await page.locator(".ardilla").count()) await expect(page.locator(".page-live .ardilla .ard")).toHaveCSS("opacity", "1");
  });
}

/* Con ella en el aire, `quitar()` la dejaba aterrizar antes de preguntar si había voltereta: en el iPad, más de medio
   segundo encima del texto de la bienvenida (simulador, 22/12). Sin su botón debajo se va con la palabra, y desde que
   la palabra empieza a irse no se la ve nunca más que a ella. */
for (const [donde, estado, sale] of [["en la bienvenida", { dentro: false }, ".v4-ob-lockup-badge"], ["con candado", { candado: true }, "role=button[name=/^Desbloquear/]"]])
  for (const plataforma of ["ios", "android", "web"]) for (const pantalla of [[390, 844], ...IPAD])
    test(`en la app, aún en el aire y ${donde}: no espera a aterrizar (${plataforma}, ${pantalla.join("x")})`, async ({ page }) => {
      await arranca(page, { ms: 130, plataforma, pantalla, ...estado });
      await acabada(page);
      const { fotos, vuelos } = await page.evaluate(() => window.__v), de = fotos.findIndex((f) => f.seVa);
      expect(de, "se ve cómo se va la palabra").toBeGreaterThan(-1);
      expect(fotos.slice(de).filter((f) => f.una > f.palabra + 0.05).map((f) => [f.una, f.palabra, f.telon]), "se la ve más que a la palabra").toEqual([]);
      expect(vuelos, "no hay voltereta").not.toContain(true);
      expect(await page.evaluate(() => window.__saltos.map((a) => a.playState)), "había salido, y no queda nada moviéndose").toEqual(Array(4).fill("idle"));
      await expect(page.locator(".ardilla")).toHaveCount(0);
      await expect(page.locator(sale)).toBeVisible();
    });

/* Al aterrizar también puede decir que no: Inicio ya se puede tocar con ella en el aire, y si te vas a otra pestaña se
   apaga donde cae, sobre la carga. Al volver, la de su botón tiene que estar. */
test("en la app, si te vas a otra pestaña con ella en el aire: se apaga al caer, y al volver la de su botón está", async ({ page }) => {
  await page.addInitScript(() => new MutationObserver((_, o) => {
    const l = document.getElementById("mc-load");
    if (!l || l.style.pointerEvents !== "none") return; // ya se le ha dicho que la espera su botón
    o.disconnect(); document.querySelector('.botnav-tab[data-tour="gastos"]').click();
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ["style"] }));
  await arranca(page, { ms: 130 });
  await acabada(page);
  const { fotos, vuelos, salto } = await page.evaluate(() => window.__v);
  expect(vuelos, "se le ofrece al caer y no la quiere").toEqual([false]);
  expect(salto, "y no antes de caer").toBeGreaterThan(400);
  expect(fotos.filter((f) => f.telon < 0.95 && f.una > 0.05), "no se queda encima de la app").toEqual([]);
  expect(fotos.filter((f) => f.una > 0.02 && f.otra > 0.02), "dos ardillas a la vez").toEqual([]);
  await page.locator('.botnav-tab[data-tour="inicio"]').click();
  await expect(page.locator(".page-live .ardilla .ard")).toHaveCSS("opacity", "1");
  await salta(page);
});

test("en la app, si el motor llega tarde: la carga no lo espera, el botón se engancha igual y al desmontarse lo suelta", async ({ page }) => {
  let llega; const tarde = new Promise((ok) => { llega = ok; });
  await page.route("**/ardilla.js", async (r) => { await tarde; await r.continue(); });
  await arranca(page);
  await acabada(page);
  await expect(page.locator(".page-live .ardilla")).toBeVisible();
  expect(await page.evaluate(() => [window.__v.vuelos, window.__v.vive])).toEqual([[], 0]);
  llega();
  await expect.poll(() => page.evaluate(() => window.__v.vive)).toBe(1);
  await salta(page);
  // Inicio no se desmonta ni al cerrar sesión: solo si la app se cae.
  await page.evaluate(() => { window.HelpAssistant = () => { throw new Error("de la prueba"); }; dispatchEvent(new Event("mc-open-help")); });
  await expect(page.locator(".ardilla")).toHaveCount(0);
  expect(await page.evaluate(() => [window.__v.vive, window.__v.fin])).toEqual([1, 1]);
});
