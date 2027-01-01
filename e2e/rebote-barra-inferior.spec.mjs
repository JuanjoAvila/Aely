/* El rebote de abajo es el rubber-band NATIVO de Android. La barra de la app no debe intentar
 * ayudar: si estaba visible sigue visible; si se ocultó leyendo, sigue oculta. Solo una subida
 * real de contenido puede enseñarla. El WebView necesita además touch-action/overscroll en auto. */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

function historico(n) {
  const out = [];
  const ahora = Date.now();
  for (let i = 0; i < n; i++) {
    out.push({ id: "x" + i, date: new Date(ahora - i * 3600_000 * 5).toISOString(),
      amount: (i % 7) + 1.5, merchant: ["Mercadona", "Bar Paco", "Repsol", "Amazon", "Bizum a Ana"][i % 5],
      category: ["super", "bares", "transporte", "compras", "otros"][i % 5], source: "manual" });
  }
  return out;
}

async function appLista(page) {
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}

// En Android la misma raíz desplaza la pestaña en Y y el conjunto en X.
// El contenido sigue viviendo en la página, también al hacer crecer la lista.
async function scrollear(page, scrollTop) {
  await page.evaluate((st) => {
    const idx = Array.from(document.querySelectorAll(".botnav-tab")).findIndex((b) => b.classList.contains("active"));
    const live = document.querySelector(".track-nativo, .page.page-scroll-host") || document.querySelectorAll(".page")[idx];
    live.scrollTop = st;
    live.dispatchEvent(new Event("scroll", { bubbles: true }));
    live.dispatchEvent(new Event("scrollend", { bubbles: true }));
  }, scrollTop);
}

const alturaMax = (page) => page.evaluate(() => {
  const idx = Array.from(document.querySelectorAll(".botnav-tab")).findIndex((b) => b.classList.contains("active"));
  const live = document.querySelector(".track-nativo, .page.page-scroll-host") || document.querySelectorAll(".page")[idx];
  return live.scrollHeight - live.clientHeight;
});

async function irAlFondo(page) {
  for (let i = 0; i < 12; i++) {
    await scrollear(page, await alturaMax(page));
    await page.waitForTimeout(100);
    const queda = await page.evaluate(() => {
      const h = document.querySelector(".track-nativo, .page.page-scroll-host");
      return h ? (h.scrollHeight - h.clientHeight - h.scrollTop) : 9999;
    });
    if (queda <= 2) return;
  }
  throw new Error("la lista incremental no llegó a su fondo real");
}

async function estado(page) {
  return page.evaluate(() => {
    const nav = document.querySelector(".botnav");
    const idx = Array.from(document.querySelectorAll(".botnav-tab")).findIndex((b) => b.classList.contains("active"));
    const live = document.querySelector(".track-nativo, .page.page-scroll-host") || document.querySelectorAll(".page")[idx];
    const css = getComputedStyle(live);
    return { hidden: nav.classList.contains("botnav-hidden"), host: live.classList.contains("track-nativo") ?
      !!live.querySelector(":scope > .page-scroll-host[data-raiz]") : live.classList.contains("page-scroll-host"),
      touchAction: css.touchAction, overscrollY: css.overscrollBehaviorY };
  });
}

async function irAGastosConTodo(page) {
  await page.evaluate(() => document.querySelector('.botnav-tab[data-tour="gastos"]').click());
  await expect.poll(() => page.evaluate(() => document.querySelector(".botnav-tab.active")?.getAttribute("data-tour"))).toBe("gastos");
  // Gastos v5: la vista de entrada ya es el histórico entero, mes a mes (antes había que pedir «Todo»).
  await expect(page.locator("button.v4-mov").first()).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.track.scroll-host-park > .page-scroll-host[data-pag="gastos"]')).toHaveCount(1);
  await expect.poll(() => alturaMax(page), { timeout: 15_000 }).toBeGreaterThan(300);
}

test("llegar abajo con la barra visible no la cambia y deja libre la ola nativa", async ({ page }) => {
  await seedLoggedInDashboard(page, { expenses: historico(200) });
  await page.goto("/");
  await appLista(page);
  await irAGastosConTodo(page);
  await scrollear(page, 0);
  await page.waitForTimeout(400);

  await irAlFondo(page);
  await irAlFondo(page);
  const s = await estado(page);
  const barra = await page.evaluate(() => {
    const nav = document.querySelector(".botnav");
    const fab = document.querySelector(".botnav-fab");
    return { alto:nav.getBoundingClientRect().height, overflow:getComputedStyle(nav).overflow,
      fabAlto:fab.getBoundingClientRect().height };
  });
  expect(s.hidden, "tirar hacia abajo en el borde no puede esconder la barra").toBe(false);
  expect(["auto", "pan-y"], "Android necesita pan-y/auto para dibujar el rubber-band").toContain(s.touchAction);
  expect(s.overscrollY, "contain/none mata la ola nativa").toBe("auto");
  expect(barra.alto, "la zona segura no puede aplastar la barra visible").toBeGreaterThan(68);
  expect(barra.overflow, "el FAB visible debe poder sobresalir por arriba").toBe("visible");
  expect(barra.fabAlto, "el FAB debe conservar su tamaño completo").toBeGreaterThan(50);
});

test("seguir tirando abajo no revela la barra oculta; subir contenido sí", async ({ page }) => {
  await seedLoggedInDashboard(page, { expenses: historico(200) });
  await page.goto("/");
  await appLista(page);
  await irAGastosConTodo(page);
  await scrollear(page, 0);
  await page.waitForTimeout(1100);

  let max = await alturaMax(page);
  await scrollear(page, Math.round(max * 0.45));
  await expect.poll(async () => (await estado(page)).hidden).toBe(true);

  await irAlFondo(page);
  max = await alturaMax(page);
  await scrollear(page, max - 40); // oscilación típica del rubber-band de Android
  await scrollear(page, max);
  expect((await estado(page)).hidden, "el rebote de abajo no es una subida de contenido").toBe(true);

  /* Una subida REAL necesita dirección de dedo, no solo fabricar un scrollTop menor: justo esa
     diferencia es la que separa la intención de la devolución elástica de Android. */
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 187, y: 260 }] });
  for (let i = 1; i <= 14; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 187, y: 260 + i * 18 }] });
    await page.waitForTimeout(12);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(async () => (await estado(page)).hidden, {
    message: "al subir de verdad, la barra sí vuelve",
  }).toBe(false);
});

/* Gastos pagina por scroll: al crecer la lista el motor recoloca `scrollTop` unas decenas de px
   hacia arriba. Eso no es una subida del dedo y no puede devolver la barra escondida (en CI, con la
   CPU justa, el test anterior caía por esto mismo). Aquí se fabrica ese salto de forma determinista. */
test("la lista que crece y recoloca el scroll hacia arriba no devuelve la barra escondida", async ({ page }) => {
  await seedLoggedInDashboard(page, { expenses: historico(200) });
  await page.goto("/");
  await appLista(page);
  await irAGastosConTodo(page);
  await scrollear(page, 0);
  await page.waitForTimeout(1100);
  await scrollear(page, 1200);
  await expect.poll(async () => (await estado(page)).hidden).toBe(true);
  await page.waitForTimeout(400);

  await page.evaluate(() => {
    const h = document.querySelector(".track-nativo, .page.page-scroll-host");
    const y = h.scrollTop;
    const relleno = document.createElement("div");
    relleno.style.cssText = "height:900px";
    (h.querySelector(":scope > [data-raiz]") || h).appendChild(relleno);          // el contenido crece...
    h.scrollTop = y - 96;            // ...y el motor recoloca el scroll hacia arriba
    h.dispatchEvent(new Event("scroll", { bubbles: true }));
  });
  await page.waitForTimeout(300);
  expect((await estado(page)).hidden, "el crecimiento de la lista no es una subida del dedo").toBe(true);
});

/* Regresión 4.26.97→4.26.132 (14/10/2026): el margen de clip de la barra escondida (30 px para que
   el + salga entero) hacía desplazable el `<html>`. Un fling real hasta el fondo saltaba del host a
   la raíz, la subía 30 px y se paraba en seco: sin ola nativa y con media barra asomando abajo.
   Con `scrollTop` puesto por JS no pasa nada: hace falta el gesto de verdad, que es el que encadena. */
test("un fling hasta el fondo con la barra escondida no desplaza la página entera", async ({ page }) => {
  await seedLoggedInDashboard(page, { expenses: historico(45) });
  await page.goto("/");
  await appLista(page);
  await irAGastosConTodo(page);
  await scrollear(page, 0);
  await page.waitForTimeout(500);

  const cdp = await page.context().newCDPSession(page);
  const arrastre = async (y0, y1, pasos, ms) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 190, y: y0 }] });
    for (let i = 1; i <= pasos; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 190, y: Math.round(y0 + (y1 - y0) * i / pasos) }] });
      if (ms) await page.waitForTimeout(ms);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  await arrastre(500, 380, 8, 16);
  await expect.poll(async () => (await estado(page)).hidden).toBe(true);
  await irAlFondo(page);
  await scrollear(page, (await alturaMax(page)) - 700);
  await page.waitForTimeout(300);
  const navAntes = await page.evaluate(() => Math.round(document.querySelector(".botnav").getBoundingClientRect().bottom));
  for (let k = 0; k < 6; k++) { await arrastre(650, 150, 5, 0); await page.waitForTimeout(250); }
  await page.waitForTimeout(1200);

  const fin = await page.evaluate(() => {
    const h = document.querySelector(".track-nativo, .page.page-scroll-host");
    return { quedan: h.scrollHeight - h.clientHeight - h.scrollTop, raiz: document.scrollingElement.scrollTop,
      raizMax: document.scrollingElement.scrollHeight - document.scrollingElement.clientHeight,
      navAbajo: Math.round(document.querySelector(".botnav").getBoundingClientRect().bottom) };
  });
  expect(fin.quedan, "el fling tiene que llegar al fondo real del host").toBeLessThanOrEqual(2);
  expect((await estado(page)).hidden, "llegar al fondo no muestra la barra").toBe(true);
  expect(fin.raizMax, "con la barra escondida el documento no puede tener nada que desplazar").toBe(0);
  expect(fin.raiz, "el fling no puede encadenar a la raíz (stopper sin ola)").toBe(0);
  expect(fin.navAbajo, "la barra no puede subir y asomar a medias").toBe(navAntes);
});

test("el rebote grande con el dedo aún empujando abajo no revela la barra", async ({ page }) => {
  await seedLoggedInDashboard(page, { expenses: historico(200) });
  await page.goto("/");
  await appLista(page);
  await irAGastosConTodo(page);
  await scrollear(page, 0);
  await page.waitForTimeout(500);

  let max = await alturaMax(page);
  await scrollear(page, Math.round(max * 0.45));
  await expect.poll(async () => (await estado(page)).hidden).toBe(true);
  await irAlFondo(page);

  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 187, y: 600 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 187, y: 550 }] });
  /* Android llega a devolver más de 160 px de scrollTop durante el stretch. Sin mirar la
     dirección del dedo, ese dy negativo se confundía con subir y sacaba la barra. */
  await page.evaluate(() => {
    const h = document.querySelector(".track-nativo, .page.page-scroll-host");
    const m = h.scrollHeight - h.clientHeight;
    h.scrollTop = Math.max(0, m - 220);
    h.dispatchEvent(new Event("scroll", { bubbles: true }));
  });
  expect((await estado(page)).hidden, "el stretch no es una orden de mostrar navegación").toBe(true);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
});

test("una deriva lateral del pulgar en el borde sigue siendo ola y no abre la barra", async ({ page }) => {
  await seedLoggedInDashboard(page, { expenses: historico(200) });
  await page.goto("/");
  await appLista(page);
  await irAGastosConTodo(page);
  await scrollear(page, 0);
  await page.waitForTimeout(500);

  let max = await alturaMax(page);
  await scrollear(page, Math.round(max * 0.45));
  await expect.poll(async () => (await estado(page)).hidden).toBe(true);
  await irAlFondo(page);

  /* Un pulgar real no baja en una vertical perfecta. Este primer tramo era suficientemente
     horizontal para que el carrusel robara el gesto, llamara a `pinNavVisible` y desmontara el
     host: justo el segundo tirón del vídeo del Oppo. En el borde manda siempre el WebView. */
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 300, y: 600 }] });
  expect((await estado(page)).hidden, "apoyar el dedo en el fondo no muestra la barra").toBe(true);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 245, y: 590 }] });
  expect((await estado(page)).hidden, "la primera deriva lateral no pertenece al carrusel").toBe(true);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 245, y: 540 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

  const s = await estado(page);
  expect(s.hidden, "el arco del pulgar no puede resucitar la barra en el fondo").toBe(true);
  expect(s.host, "el arco del pulgar no puede desmontar el host de la ola").toBe(true);
  expect(await page.evaluate(() => document.querySelector(".botnav-tab.active")?.getAttribute("data-tour"))).toBe("gastos");
  await expect(page.locator('.track.scroll-host-park > [data-pag="gastos"].page-scroll-host')).toHaveCount(1);
});

test("un gesto que empieza lateral y gira hacia arriba sigue siendo ola", async ({ page }) => {
  await seedLoggedInDashboard(page, { expenses: historico(200) });
  await page.goto("/");
  await appLista(page);
  await irAGastosConTodo(page);
  await irAlFondo(page);

  const cdp = await page.context().newCDPSession(page);
  const x0 = 300, y0 = 200;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y: y0 }] });
  /* Aunque una muestra aislada parezca casi recta y cruce 36 px, con 3 px de deriva el giro
     posterior debe conservar la ola. Es la frontera que señaló la revisión externa. */
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 - 38, y: y0 - 3 }] });
  expect((await estado(page)).host, "una sola muestra a 38/3 todavía pertenece al scroll nativo").toBe(true);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 - 45, y: y0 - 6 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 - 55, y: y0 - 10 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 - 55, y: y0 - 60 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

  expect((await estado(page)).host, "el giro vertical no puede desmontar el host de la ola").toBe(true);
  expect(await page.evaluate(() => document.querySelector(".botnav-tab.active")?.getAttribute("data-tour"))).toBe("gastos");
  await expect(page.locator('.track.scroll-host-park > [data-pag="gastos"].page-scroll-host')).toHaveCount(1);
});

test("en el fondo un gesto horizontal claro cambia de pantalla sin tener que subir antes", async ({ page }) => {
  await seedLoggedInDashboard(page, { expenses: historico(200) });
  await page.goto("/");
  await appLista(page);
  await irAGastosConTodo(page);
  await irAlFondo(page);

  const cdp = await page.context().newCDPSession(page);
  /* y=200 evita los scrollers propios de Gastos; el gesto pertenece al carrusel. */
  const y = 200, x0 = 300;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y }] });
  /* El borde espera a distinguir el horizontal del arco de la ola: el primer tramo ya tiene
     72 px y cero deriva vertical, como un swipe deliberado entre pestañas. */
  for (let i = 3; i <= 12; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 - i * 20, y }] });
    await page.waitForTimeout(12);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

  await expect.poll(() => page.evaluate(() => document.querySelector(".botnav-tab.active")?.getAttribute("data-tour")))
    .toBe("plan");
});

test("en el fondo reclama pronto un horizontal corto y recto, sin esperar varios intentos", async ({ page }) => {
  await seedLoggedInDashboard(page, { expenses: historico(200) });
  await page.goto("/");
  await appLista(page);
  await irAGastosConTodo(page);
  await irAlFondo(page);

  const cdp = await page.context().newCDPSession(page);
  const y = 200, x0 = 300;
  const carril = page.locator(".track-nativo");
  const inicio = await carril.count() ? await carril.evaluate(h => h.scrollLeft) : null;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 - 38, y: y - 1 }] });
  if (inicio !== null) {
    // Un movimiento de 38 px avanzó 23 px tras el umbral nativo.
    // Exigir recorrido material, no solo el primer píxel, sin pasarse.
    const avance = () => carril.evaluate((h, x) => h.scrollLeft - x, inicio);
    await expect.poll(avance, { timeout: 500 }).toBeGreaterThanOrEqual(12);
    expect(await avance()).toBeLessThanOrEqual(38);
    await expect(page.locator('.botnav-tab.active[data-tour="gastos"]')).toHaveCount(1);
  } else {
    expect((await estado(page)).host, "un horizontal recto debe reclamarse antes de que Android cancele").toBe(false);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 - 110, y: y - 3 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

  await expect.poll(() => page.evaluate(() => document.querySelector(".botnav-tab.active")?.getAttribute("data-tour")))
    .toBe("plan");
});

test("las pantallas y Ajustes conservan scroll pero no dibujan la barra lateral", async ({ page }) => {
  await seedLoggedInDashboard(page, { expenses: historico(200) });
  await page.goto("/");
  await appLista(page);
  await irAGastosConTodo(page);
  // Comprobar cada superficie cuando está activa. Con el cajón desplegado
  // el carril del fondo se bloquea a propósito para evitar mover lo de detrás.
  const superficie = (el) => {
    const css = getComputedStyle(el), bar = getComputedStyle(el, "::-webkit-scrollbar");
    return { overflowY:css.overflowY, ancho:css.scrollbarWidth, display:bar.display };
  };
  const contenido = await page.locator(".track-nativo, .track:not(.track-nativo) > .page.page-scroll-host").evaluate(superficie);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
  await expect(page.locator(".settings-push.open")).toBeVisible();

  const ajustes = await page.locator(".settings-push.open").evaluate(superficie);
  for (const s of [contenido, ajustes]) {
    expect(["auto", "scroll"]).toContain(s.overflowY);
    expect(s.ancho).toBe("none");
    expect(s.display).toBe("none");
  }
});
