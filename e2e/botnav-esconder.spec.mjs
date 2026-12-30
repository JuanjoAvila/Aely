/* LA BARRA DE ABAJO SE ESCONDE AL BAJAR — CON EL DEDO, QUE ES COMO SE ROMPIÓ.
 *
 * Bug suyo del 11/9: «el esconderse la barra de abajo ya no lo hace apenas nunca». Y lo peor:
 * la suite estaba VERDE. Ningún test bajaba con un dedo de verdad — se miraba la barra tras
 * mover `scrollTop` por JS, y por ahí funcionaba perfectamente.
 *
 * La causa, medida antes de tocar nada: `onPageScroll` abría con `if(dragging.current) return;`
 * y `dragging` se pone en el `touchstart` de CUALQUIER gesto, no solo el de cambiar de pestaña.
 * Con el dedo puesto se tiraban TODOS los eventos de scroll, así que la barra solo podía
 * esconderse con el momentum de después de soltar: con manotazo sí, con scroll lento nunca.
 * Números de aquel día: arrastre de 369 px en Inicio → la barra ni se movió; `scrollTop = 200`
 * por JS → escondida al instante.
 *
 * Por eso este fichero usa `Input.dispatchTouchEvent` (CDP) y NO `page.mouse` ni `scrollTop`:
 * un test que mueve el scroll por JS aquí no vale de nada, se queda verde con el fallo puesto.
 */
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedLoggedInDashboard , GASTO_VIEJO } from "./fixtures.mjs";

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

/** El splash (`#mc-load`) es `position:fixed` con `z-index:9999` sobre TODA la pantalla: sin
 *  esperar a que se vaya, el dedo no llega a la pestaña y el test mide otra cosa. */
async function appLista(page) {
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  const news = page.getByRole("button", { name: /Entendido|Got it/i });
  if (await news.count()) await news.first().click();
}

const escondida = (page) =>
  page.evaluate(() => document.querySelector(".botnav").classList.contains("botnav-hidden"));

const alturaScroll = (page) =>
  page.evaluate(() => {
    const h = document.querySelector(".track-nativo, .page.page-scroll-host");
    return h ? { y: h.scrollTop, max: h.scrollHeight - h.clientHeight } : { y: 0, max: 0 };
  });

/** Arrastre vertical con el dedo. `paso` pequeño y con pausa = scroll LENTO y controlado, que es
 *  el que fallaba; el rápido siempre funcionó (ver [[feedback-el-ojo-suyo-gana-a-mis-medidas]]). */
async function arrastrar(cdp, page, { desde = 600, paso = 16, pasos = 24, espera = 16 } = {}) {
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 187, y: desde }] });
  for (let i = 1; i <= pasos; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 187, y: desde - i * paso }] });
    await page.waitForTimeout(espera);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

test("bajando DESPACIO con el dedo, la barra se esconde", async ({ page }) => {
  await seedLoggedInDashboard(page, { expenses: [GASTO_VIEJO] });
  await page.goto("/");
  await appLista(page);
  const cdp = await page.context().newCDPSession(page);

  const antes = await alturaScroll(page);
  expect(antes.max, "la pestaña tiene que tener algo que scrollear, si no el test no mide nada").toBeGreaterThan(60);
  expect(await escondida(page), "en reposo la barra está a la vista").toBe(false);

  await arrastrar(cdp, page);

  const despues = await alturaScroll(page);
  expect(despues.y, "el dedo tiene que haber movido la pestaña de verdad").toBeGreaterThan(40);
  await expect.poll(() => escondida(page), { timeout: 2_000 }).toBe(true);
});

test("y se esconde PRONTO, no al segundo siguiente", async ({ page }) => {
  await seedLoggedInDashboard(page, { expenses: [GASTO_VIEJO] });
  await page.goto("/");
  await appLista(page);
  const cdp = await page.context().newCDPSession(page);

  await arrastrar(cdp, page, { pasos: 10 });
  /* Sin espera ninguna tras soltar: «ocúltala antes, en cuanto baje» (suyo, 11/9). Antes había
     550 ms de retraso y el pin de 1 s del cambio de pestaña por encima. */
  expect(await escondida(page)).toBe(true);
});

test("al volver a subir, la barra reaparece", async ({ page }) => {
  await seedLoggedInDashboard(page, { expenses: [GASTO_VIEJO] });
  await page.goto("/");
  await appLista(page);
  const cdp = await page.context().newCDPSession(page);

  await arrastrar(cdp, page);
  await expect.poll(() => escondida(page), { timeout: 2_000 }).toBe(true);

  /* Subir = arrastrar hacia abajo (el dedo va al revés que el contenido). */
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 187, y: 260 }] });
  for (let i = 1; i <= 16; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 187, y: 260 + i * 18 }] });
    await page.waitForTimeout(16);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

  await expect.poll(() => escondida(page), { timeout: 2_000 }).toBe(false);
});

test("360x800: escondida se queda quieta, y al subir vuelve y se puede tocar", async ({ page }) => {
  /* Rojo de la 4.26.315 (22/12/2026): parecía que la barra no paraba de moverse. Aquí se mira de verdad:
     ni bucle de esconder y enseñar, ni el documento desplazándose y llevándosela fuera de la pantalla. */
  await page.setViewportSize({ width: 360, height: 800 });
  await seedLoggedInDashboard(page, { expenses: [GASTO_VIEJO] });
  await page.goto("/");
  await appLista(page);
  const cdp = await page.context().newCDPSession(page);
  const gastos = page.locator('.botnav-tab[data-tour="gastos"]');

  await arrastrar(cdp, page, { pasos: 10 });
  await expect.poll(() => escondida(page), { timeout: 2_000 }).toBe(true);
  await page.waitForTimeout(900);
  const alturas = await gastos.evaluate(async (el) => {
    const vistas = new Set();
    for (let i = 0; i < 60; i++) { await new Promise(requestAnimationFrame); vistas.add(Math.round(el.getBoundingClientRect().top)); }
    return vistas.size;
  });
  expect(alturas, "escondida no se mueve").toBe(1);

  // Subida corta, sin llegar arriba del todo: allí la barra vuelve por otro camino y taparía el fallo.
  await arrastrar(cdp, page, { desde: 300, paso: -16, pasos: 4 });
  await expect.poll(() => escondida(page), { timeout: 2_000 }).toBe(false);
  expect((await alturaScroll(page)).y, "sigue a mitad de página").toBeGreaterThan(8);
  expect(await page.evaluate(() => { scrollTo(0, 9999); return scrollY; }), "el documento no se desplaza").toBe(0);
  await gastos.click({ timeout: 5_000 });
  await expect(gastos).toHaveClass(/\bactive\b/);
});

test("el scroll de una página inactiva no oculta la navegación de la activa",async({page})=>{
  await seedLoggedInDashboard(page, { expenses: [GASTO_VIEJO] });
  await page.goto("/");await appLista(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  const gastos=page.locator(".track > .page").nth(1);
  await expect(gastos).toHaveClass(/\bpage-scroll-host\b/);
  // Un cambio de alto en una pantalla premontada reproduce la recolocación del navegador.
  await gastos.evaluate(el=>{const space=document.createElement("div");space.style.height="1200px";el.appendChild(space);});
  await page.locator('.botnav-tab[data-tour="inicio"]').click();
  await expect(page.locator(".track > .page").nth(0)).toHaveClass(/\bpage-scroll-host\b/);
  await page.waitForTimeout(1100);
  await gastos.evaluate(el=>{window.__inactiveScrollSeen=0;el.addEventListener("scroll",()=>window.__inactiveScrollSeen++);el.scrollTop=100;});
  await expect.poll(()=>page.evaluate(()=>window.__inactiveScrollSeen)).toBeGreaterThan(0);
  await expect.poll(()=>gastos.evaluate(el=>el.scrollTop)).toBe(100);
  // El ocultado se agenda a 550 ms: comprobar antes dejaría pasar el fallo.
  await page.waitForTimeout(700);
  expect((await alturaScroll(page)).y).toBe(0);
  expect(await escondida(page)).toBe(false);
});

test("la pantalla recolocándose sola no esconde la barra", async ({ page }) => {
  await seedLoggedInDashboard(page, { expenses: [GASTO_VIEJO] });
  await page.goto("/");
  await appLista(page);

  /* Esto me mordió haciendo el arreglo de arriba: al esconderla en el acto, la barra también se
     iba cuando la pantalla se recolocaba sola. El caso real es este — en Cartera, «Editar» y
     tocar un chip de rol estira o encoge la tarjeta, el navegador ajusta el `scrollTop` y
     dispara un `scroll` que nadie ha pedido. La barra desaparecía sin haber bajado nada, y justo
     debajo del dedo que iba a tocar una pestaña.
     Ojo con el criterio: NO vale mirar si hay un dedo puesto, porque tocar el chip TAMBIÉN es un
     dedo. Lo que separa los dos casos es que aquí cambia `scrollHeight` y bajando no. */
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  /* Abrir la ficha y tocar un rol: estira/encoge el sheet y mueve scrollHeight sin bajar con el dedo. */
  await page.locator(".v4-card-list button.v4-mov").first().click();
  await expect(page.locator(".v4-sheet")).toBeVisible();
  expect(await escondida(page), "abrir la ficha no puede esconder la barra").toBe(false);

  await page.locator(".v4-sheet .v4-ficha-op").nth(1).click();
  await page.waitForTimeout(900);
  expect(await escondida(page), "cambiar el rol de una cuenta tampoco").toBe(false);
});

test("si Android CANCELA el scroll vertical, la barra sigue oculta y el estado queda coherente", async ({ page }) => {
  /* Android entrega el scroll al WebView con `touchcancel` (174 de 185 gestos medidos). En el
     fondo, ese cancel debe conservar la barra como estaba: revelarla aquí era exactamente el
     segundo paso del rechazo 4.25.1.1. El estado de React se reconcilia después del stretch, pero
     cualquier render intermedio también debe respetar la ref visual. */
  await seedLoggedInDashboard(page, { expenses: [GASTO_VIEJO] });
  await page.goto("/");
  await appLista(page);
  const cdp = await page.context().newCDPSession(page);

  const y0 = 600;
  // En este fixture la nota de Inicio añade 18 px de recorrido: el gesto fijo dejaba 22 px
  // sin bajar y nunca probaba el cancel en el borde (CI 8/10/2026). Se llega con el dedo,
  // midiendo el borde real; el límite de 4 px y las comprobaciones posteriores no cambian.
  expect((await alturaScroll(page)).max, "el escenario necesita un recorrido real").toBeGreaterThan(60);
  let bordeAlcanzado = false;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 187, y: y0 }] });
  for (let i = 1; i <= Math.floor((y0 - 40) / 16); i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 187, y: y0 - i * 16 }] });
    await page.waitForTimeout(16);
    const s = await alturaScroll(page);
    if (s.max > 0 && s.max - s.y <= 4) { bordeAlcanzado = true; break; }
  }
  // El navegador se lleva el gesto: nada de touchEnd.
  await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
  expect(bordeAlcanzado, "el dedo debe alcanzar el borde antes del touchcancel").toBe(true);
  await expect.poll(async () => {
    const s = await alturaScroll(page);
    return s.max - s.y;
  }, { message: "el caso solo vale si el dedo llegó al borde inferior" }).toBeLessThanOrEqual(4);
  await page.waitForTimeout(800);

  const tras = await page.evaluate(() => {
    const n = document.querySelector(".botnav");
    const p = document.querySelector(".page.page-scroll-host");
    return {
      clase: n.className,
      oculta: n.classList.contains("botnav-hidden"),
      t: getComputedStyle(n).transform,
      bottom: parseFloat(getComputedStyle(n).bottom),
      rectBottom: n.getBoundingClientRect().bottom,
      viewport: window.innerHeight,
      host: !!(p && p.classList.contains("page-scroll-host") &&
        (!p.parentElement.classList.contains("track-nativo") || p.hasAttribute("data-raiz")))
    };
  });
  expect(tras.oculta, "touchcancel vertical no equivale a subir contenido").toBe(true);
  expect(tras.host, "el cancel vertical no desmonta el host que permite la ola nativa").toBe(true);
  expect(tras.t, "la barra transformada encima del borde corta el stretch del WebView").toBe("none");
  expect(tras.bottom, "la caja oculta permanece anclada al borde, no debajo del viewport").toBe(0);
  expect(tras.rectBottom, "ninguna parte de la caja puede crear overflow bajo la pantalla").toBeLessThanOrEqual(tras.viewport + 1);

  /* Éste era el agujero real que los gestos anteriores no tocaban: un setState cualquiera hacía
     que React reescribiera `className` y borrara las clases añadidas a mano por enterScrollHost. */
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await expect.poll(() => page.evaluate(() => ({
    shell:document.querySelector(".app-shell")?.classList.contains("scroll-host-on"),
    viewport:document.querySelector(".viewport")?.classList.contains("scroll-host-open"),
    transform:getComputedStyle(document.querySelector(".botnav")).transform
  })), { message:"un re-render no puede desmontar el host de la ola" }).toEqual({shell:true,viewport:true,transform:"none"});

  // La app sigue viva y un cambio de pestaña sí la revela, como siempre.
  await page.evaluate(() => {
    const b = [...document.querySelectorAll(".botnav-tab")].find((x) => x.getAttribute("data-tour") === "gastos");
    if (b) b.click();
  });
  await page.waitForTimeout(500);
  expect(await escondida(page), "cambiar de pestaña devuelve la barra").toBe(false);
});

test("★ al soltar se reconcilia; en el borde no se agenda un render tardío", () => {
  /* Esto NO se puede probar con un gesto sintético, y por eso va como guardián de fuente: en
     Playwright el gesto siempre acaba limpio, así que los cinco casos de arriba pasaban con el
     agujero puesto. Lo cazó Cursor leyendo el código, con el dato que lo cierra: **en su móvil
     174 de 185 gestos acaban en `touchcancel`**, no en `touchend`. Mi primera versión (4.19.69)
     solo volcaba en `onEnd`, así que en su mano casi nunca habría corrido — y lo que quedaba era
     PEOR que no aplazar nada: DOM con la clase, refs en `true`, React creyendo que la barra está
     a la vista, y el siguiente re-render quitándole la clase. */
  const src = readFileSync(new URL("../src/modules/11-app-main.js", import.meta.url), "utf8");
  expect(src.includes("navFlushTimer"), "no puede quedar el timer que repintaba a mitad de ola").toBe(false);
  expect(src.includes("deferNavHideFlush"), "no puede quedar el diferido de 700 ms").toBe(false);
  const end=src.slice(src.indexOf("const onEnd="),src.indexOf("const onCancel=function()"));
  expect(end.includes("discardNavHideFlush()"), "onEnd en el borde debe dejar al navegador pintar la ola").toBe(true);
  expect(end.includes("flushNavHide()"), "onEnd fuera del borde debe reconciliar React").toBe(true);
  const cancel=src.slice(src.indexOf("const cancelSwipe=function("),src.indexOf("useEffect(function(){",src.indexOf("const cancelSwipe=function(")));
  expect(cancel.includes("discardNavHideFlush()"), "touchcancel en el borde no debe programar un render").toBe(true);
  expect(cancel.includes("flushNavHide()"), "touchcancel normal sí debe reconciliar React").toBe(true);
});

test("la animación sigue siendo suave: la barra se va con transición, no de golpe", async ({ page }) => {
  await seedLoggedInDashboard(page, { expenses: [GASTO_VIEJO] });
  await page.goto("/");
  await appLista(page);

  /* Él pidió las dos cosas juntas: «ocúltala antes… SIN quitarme la animación suave». Lo que da
     la suavidad es la transición CSS, no el retraso que se ha quitado. */
  const t = await page.evaluate(() => {
    const n = document.querySelector(".botnav");
    const cs = getComputedStyle(n);
    return { dur: cs.transitionDuration, prop: cs.transitionProperty };
  });
  const segundos = String(t.dur).split(",").map((s) => parseFloat(s)).filter((n) => !isNaN(n));
  expect(Math.max(...segundos), "la barra tiene que tener transición (si no, desaparece de golpe)").toBeGreaterThan(0.2);
});

for (const [donde, viewport] of [["móvil", { width: 375, height: 812 }], ["iPad", { width: 834, height: 1194 }]]) {
  test(`Plan, ${donde}: tras tocar el fondo, la barra vuelve en cuanto se sube`, async ({ page }) => {
    /* Medido el 22/12/2026: solo volvía arriba del todo. Plan corta el touchmove de su scroll antes
       del `.viewport`, y sin saber hacia dónde va el dedo la subida parecía el rebote del fondo. */
    await page.setViewportSize(viewport);
    await seedLoggedInDashboard(page, { expenses: [GASTO_VIEJO] });
    await page.goto("/");
    await appLista(page);
    await page.locator('.botnav-tab[data-tour="plan"]').click();
    const plan = page.locator(".track > .page").nth(2);
    await expect(plan).toHaveClass(/\bpage-scroll-host\b/);
    await plan.evaluate((el) => { const r = document.createElement("div"); r.style.cssText = "height:1500px;flex:none"; el.appendChild(r); });
    await page.waitForTimeout(1_500);   // la barra se queda fijada un momento al cambiar de pestaña
    const cdp = await page.context().newCDPSession(page);

    const falta = async () => { const s = await alturaScroll(page); return s.max - s.y; };
    expect(await falta(), "hace falta recorrido de verdad").toBeGreaterThan(600);
    for (let i = 0; i < 12 && (await falta()) > 4; i++) { await arrastrar(cdp, page); await page.waitForTimeout(300); }
    expect(await falta(), "el dedo tiene que llegar al fondo").toBeLessThanOrEqual(4);
    expect(await escondida(page), "bajando se escondió").toBe(true);

    await arrastrar(cdp, page, { desde: 300, paso: -16, pasos: 10 });
    await expect.poll(() => escondida(page), { timeout: 2_000 }).toBe(false);
    expect(await falta(), "ha subido con el dedo").toBeGreaterThan(40);
    expect((await alturaScroll(page)).y, "y sigue lejos de arriba, donde vuelve por otro camino").toBeGreaterThan(200);
  });
}
