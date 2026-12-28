import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";
import { seedLoggedInDashboard } from "./fixtures.mjs";

/* SPLASH DE ENTRADA — que exista NO es que se vea.
 *
 * En la 4.10.0 el splash estaba dentro de `#root`, y `ReactDOM.createRoot()` VACÍA su contenedor
 * en el primer render: React se lo llevaba por delante en cuanto montaba. Encima, React, ReactDOM
 * y supabase-js iban en el `<head>`, así que el navegador ni siquiera llegaba al `<body>` —no
 * tenía nada que pintar— hasta haberlos ejecutado enteros. Resultado en el móvil del usuario:
 * pantalla negra y ningún splash (vídeo 2026-07-25). Y nada fallaba: el elemento existía en el
 * HTML, así que un grep lo habría dado por bueno.
 *
 * Esto comprueba las tres cosas que tienen que cumplirse para que se VEA.
 */
test("el splash es hermano de #root (React no puede llevárselo)", async ({ page }) => {
  await seedLoggedInDashboard(page);
  await page.goto("/");
  const dentro = await page.evaluate(() => {
    const l = document.getElementById("mc-load");
    return { existe: !!l, dentroDeRoot: !!(l && l.closest("#root")) };
  });
  expect(dentro.existe).toBe(true);
  expect(dentro.dentroDeRoot).toBe(false);
});

test("los scripts pesados van DESPUÉS del splash, no en el <head>", async ({ page }) => {
  const html = await (await page.request.get("/index.html")).text();
  const splash = html.indexOf('id="mc-load"');
  const cabeza = html.indexOf("</head>");
  expect(splash, "el splash tiene que existir").toBeGreaterThan(0);
  // Si React vuelve a la cabecera, el navegador no pinta nada hasta ejecutarlo entero. Se busca código suyo
  // y no el comentario que lo anuncia: el minificado se lleva los comentarios.
  for (const [quien, marca] of [["React", "__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED"],
    ["ReactDOM", "__reactContainer$"], ["Supabase", "vendor/supabase.min.js"]]) {
    const pos = html.indexOf(marca);
    expect(pos, `${quien} tiene que ir después del splash`).toBeGreaterThan(splash);
    expect(pos, `${quien} no puede estar en el <head>`).toBeGreaterThan(cabeza);
  }
});

test("se ve de verdad: sigue en pantalla después de que React monte, y luego se va", async ({ page }) => {
  await seedLoggedInDashboard(page);
  await page.goto("/", { waitUntil: "commit" });

  const splash = page.locator("#mc-load");
  // Montado React (#root con contenido) y el splash TODAVÍA encima: eso es lo que fallaba.
  await expect(page.locator("#root > *").first()).toBeAttached({ timeout: 15_000 });
  await expect(splash).toBeVisible();
  await expect(splash.locator(".ard-cuerpo")).toBeVisible();
  await expect(splash.locator(".mcl-name")).toBeVisible();

  // Y no se queda para siempre. La ardilla sale de la cortina para acabar su salto: también se va.
  await expect(splash).toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator(".mcl-tapa")).toHaveCount(0);
});

/* LA ARDILLA QUE SALTA (22/12, aprobada en vídeo): sale por detrás de «Fuvy» mientras lo que tenga que
 * cargar ocurre DETRÁS, para que al entrar nada vaya a tirones. Lo que no se ve leyendo el diff:
 *   · que sin una línea de JS, o con «reducir movimiento», ya esté puesta y quieta,
 *   · que solo mueva lo que anima el compositor (el hilo principal está ocupado justo entonces),
 *   · que si la app está lista a mitad del salto, ella acabe de caer sobre la carga y no sobre Inicio,
 *   · y que al levantarse la cortina las cuatro pestañas estén ya montadas.
 */
/* Fondo y palabra de cada tema (#1185, 22/12): hasta entonces era verde oscura para todos. */
const TEMAS = {
  green: { fondo: "rgb(11, 20, 15)", palabra: "rgb(232, 238, 236)" }, dark: { fondo: "rgb(10, 10, 12)", palabra: "rgb(236, 236, 239)" },
  light: { fondo: "rgb(242, 246, 242)", palabra: "rgb(20, 31, 24)" }, blue: { fondo: "rgb(10, 19, 32)", palabra: "rgb(230, 238, 248)" },
  cyber: { fondo: "rgb(10, 6, 18)", palabra: "rgb(244, 240, 255)" },
};

/** Apunta la salida fotograma a fotograma. Dónde pilla a la ardilla depende de lo que tarde en arrancar este
 *  ordenador, así que se fija: con `ms` antes de aterrizar (657), el salto se para ahí y sigue al empezar la
 *  salida; con `ms` después, ya está en el suelo. `vuela` es lo que contesta el motor de la voltereta (sin
 *  él no hay motor), y va con `set` vacío para que el de verdad no pise este. También lleva `vive`: el botón
 *  de Inicio lo llama al montarse, y sin él la app se caía a mitad de la prueba. */
async function apuntaSalida(page, { ms, vuela } = {}) {
  await page.addInitScript(({ ms, vuela }) => {
    const v = window.__salida = { anims: [], vuelos: [], fotos: [], vivas: null, antes: null };
    const q = (s) => document.querySelector(s), opaca = (s) => { const n = q(s); return n ? +getComputedStyle(n).opacity : 0; }; // 0 también si ya no está
    const alto = () => { const n = q(".mcl-tapa .ard-salto"); return n ? new DOMMatrix(getComputedStyle(n).transform).f : null; };
    Object.defineProperty(window, "mcArdilla", { configurable: true, set() {}, get: () => vuela === undefined ? undefined : { vuela(figura) {
      v.vuelos.push({ figura: figura.className, en: figura.parentNode.parentNode.nodeName, palabra: opaca(".mcl-name") });
      if (vuela) { figura.getAnimations({ subtree: true }).forEach((a) => a.cancel()); document.body.appendChild(figura); } // se la lleva, como el de verdad
      return vuela;
    }, vive: () => () => {} } });
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...a) {
      const x = animate.apply(this, a);
      if (this.closest(".mcl-tapa")) v.anims.push(x);
      if (ms !== undefined && this.closest("#mc-load")) { if (ms < 657) x.pause(); x.currentTime = ms; } // aquí y no al leer el HTML: sale cuando llegan sus imágenes
      return x;
    };
    window.addEventListener("mc-splash-gone", () => { v.vivas = document.querySelectorAll(".track > .page-live").length; });
    const mira = () => {
      const n = q(".mcl-tapa .ard"), r = n && n.getBoundingClientRect(), debajo = r && document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
      v.fotos.push({ palabra: opaca(".mcl-name"), fondo: opaca("#mc-load"), ardilla: opaca(".mcl-tapa"), alto: alto(), toca: !!(debajo && debajo.closest("#root")) });
      if (q("#mc-load") || n) requestAnimationFrame(mira);
    };
    new MutationObserver((_, ojo) => {
      if (!q("#mc-load") || document.documentElement.classList.contains("mc-cargando")) return;
      ojo.disconnect(); v.anims.forEach((a) => { if (a.playState === "paused") a.play(); }); requestAnimationFrame(mira);
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["class"] });
    new MutationObserver((_, ojo) => {
      if (q("#root")) { // el guion del salto va justo antes de #root: ya ha corrido
        ojo.disconnect();
        v.antes = { ardilla: opaca(".mcl-tapa"), palabra: opaca(".mcl-name"), alto: alto(), animando: document.getAnimations().filter((a) => a.effect.target.closest("#mc-load")).length };
      }
    }).observe(document, { subtree: true, childList: true });
  }, { ms, vuela });
}
/** Entra y espera a que no quede nada de la carga. Un vaivén sin fin sigue gastando batería aunque su nodo ya
 *  no esté en la página, y mirando el DOM no se entera nadie: por eso se preguntan las animaciones una a una. */
async function entra(page, estado = {}) {
  await seedLoggedInDashboard(page, estado);
  // La app no arranca hasta que la ardilla ha salido: con el ordenador cargado sus imágenes llegaban después (22/12).
  await page.route("**/vendor/supabase.min.js", async (r) => {
    // Su guion le pone la clase y, al decidir, le quita `mcl-espera`: sin movimiento no salta, y no por eso se espera.
    await page.waitForFunction(() => { const l = document.getElementById("mc-load"); return !!l && l.hasAttribute("class") && !l.classList.contains("mcl-espera"); }, null, { timeout: 5_000 }).catch(() => {});
    await r.continue();
  });
  await page.goto("/");
  await expect(page.locator("#mc-load")).toHaveCount(0, { timeout: 15_000 });
  await expect(page.locator(".mcl-tapa")).toHaveCount(0, { timeout: 6_000 });
  await expect(page.locator(".botnav"), "la app abre").toBeVisible();
  const visto = await page.evaluate(() => ({ ...window.__salida, anims: window.__salida.anims.map((a) => a.playState) }));
  expect(visto.anims.filter((e) => e !== "idle" && e !== "finished"), "animaciones de la carga que siguen vivas").toEqual([]);
  return visto;
}

/* La letra es el `zoom` del body. Hasta el 24/12 su clase la ponía React al arrancar: la palabra salía a un
   tamaño y encogía de golpe con la ardilla en el aire (medido en un vídeo suyo, 249 → 231 px). */
for (const [letra, zoom] of [["small", 0.92], ["big", 1.12], ["huge", 1.26]]) {
  test(`con la letra «${letra}» la carga sale ya a su tamaño y no cambia`, async ({ page }) => {
    await seedLoggedInDashboard(page, { settings: { autoPrices: false, theme: "green", lang: "es", textSize: letra } });
    await page.addInitScript(() => {
      window.__anchos = [];
      const mira = () => {
        const n = document.querySelector("#mc-load .mcl-name");
        if (n && !document.documentElement.classList.contains("mc-cargando")) return; // ya se va: la salida sí la encoge
        if (n) window.__anchos.push(+n.getBoundingClientRect().width.toFixed(1));
        requestAnimationFrame(mira);
      };
      requestAnimationFrame(mira);
    });
    await page.goto("/");
    await expect(page.locator("#mc-load")).toHaveCount(0, { timeout: 15_000 });
    expect([...new Set(await page.evaluate(() => window.__anchos))]).toEqual([+(90 * zoom).toFixed(1)]);
  });
}

test("sin JavaScript la ardilla y «Fuvy» se ven enteras y quietas", async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto("/");
  await expect(page.locator("#mc-load .ard-cuerpo")).toBeVisible();
  const visto = await page.evaluate(() => {
    const caja = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map((x) => x * devicePixelRatio); };
    return { animando: document.getAnimations().filter((a) => a.effect.target.closest("#mc-load")).length, ardilla: caja(".mcl-tapa .ard"), palabra: caja("#mc-load .mcl-name") };
  });
  expect(visto.animando).toBe(0);
  // En píxeles y no en cajas: con la máscara de la cola rota, la caja sigue midiendo lo mismo y no se ve nada.
  const png = PNG.sync.read(await page.screenshot());
  const claros = ([x0, y0, x1, y1]) => {
    let n = 0, total = 0;
    for (let y = Math.round(y0); y < y1; y++) for (let x = Math.round(x0); x < x1; x++) { const i = (y * png.width + x) * 4; total++; if (Math.min(png.data[i], png.data[i + 1], png.data[i + 2]) > 150) n++; }
    return n / total;
  };
  const [x0, y0, x1, y1] = visto.ardilla, w = x1 - x0, h = y1 - y0;
  expect(claros([x0 + .2 * w, y0 + .5 * h, x0 + .5 * w, y0 + .9 * h]), "el cuerpo").toBeGreaterThan(0.6);
  expect(claros([x0 + .62 * w, y0 + .1 * h, x0 + .86 * w, y0 + .7 * h]), "la cola").toBeGreaterThan(0.6);
  expect(claros(visto.palabra), "«Fuvy»").toBeGreaterThan(0.1);
  expect(claros([0, 0, png.width, y0]), "y nada claro por encima").toBe(0);
  await ctx.close();
});

test("el salto solo mueve lo que anima el compositor, y acaba en la pose del dibujo", async ({ page }) => {
  await page.route("**/vendor/supabase.min.js", () => {}); // retenido: la carga se queda puesta
  await page.goto("/", { waitUntil: "commit" });
  await page.waitForFunction(() => { const l = document.getElementById("mc-load"); return !!(l && l.mcArd); });
  const visto = await page.evaluate(() => {
    const suyas = document.getElementById("mc-load").mcArd.anims, props = new Set();
    const todas = new Set([...suyas, ...document.getAnimations().filter((a) => a.effect.target.closest("#mc-load"))]);
    for (const a of todas) for (const k of a.effect.getKeyframes()) {
      for (const p of Object.keys(k)) if (!["offset", "easing", "composite", "computedOffset"].includes(p)) props.add(p);
    }
    const salto = suyas[0].effect.getKeyframes().map((k) => k.transform);
    return { cuantas: todas.size, nodos: new Set([...todas].map((a) => a.effect.target)).size, props: [...props], primera: salto[0], ultima: salto.at(-1), sinFin: suyas.at(-1).playState };
  });
  // Un `stroke-dashoffset`, un `box-shadow` o un `background` animados se quedan clavados
  // mientras se evalúa el bundle: justo cuando se está mirando esta pantalla.
  expect(visto.props.filter((p) => p !== "transform" && p !== "opacity"), "el splash solo puede animar lo que mueve el compositor").toEqual([]);
  expect(visto.cuantas, "salto, cola, parpadeo y vaivén").toBe(4);
  expect(visto.nodos, "dos animaciones de `transform` en el mismo elemento salen del compositor").toBe(4);
  expect(visto.sinFin, "la cola se mece mientras se espera").toBe("running");
  expect(parseFloat(visto.primera.match(/,\s*([\d.-]+)%/)[1]), "empieza escondida detrás de la palabra: " + visto.primera).toBeGreaterThan(100);
  // Al terminar, la animación se quita sola: si no acaba en cero, se ve un brinco.
  expect(new Set(visto.ultima.match(/-?[\d.]+/g).map(Number)), "última pose: " + visto.ultima).toEqual(new Set([0, 1]));
});

for (const [quien, sistema, ajustes] of [["el móvil", true, {}], ["los Ajustes de la app", false, { settings: { reduceMotion: true } }]]) {
  test(`con «reducir movimiento» en ${quien} la ardilla está puesta y nada se mueve`, async ({ page }) => {
    if (sistema) await page.emulateMedia({ reducedMotion: "reduce" });
    await apuntaSalida(page);
    const visto = await entra(page, ajustes);
    expect(visto.anims, "ninguna animación de la carga, tampoco al irse").toEqual([]);
    expect(visto.antes, "y tiene que verse igualmente").toEqual({ ardilla: 1, palabra: 1, alto: 0, animando: 0 });
  });
}

test("al levantarse la cortina las cuatro pestañas ya están montadas, y la marca se va antes que el fondo", async ({ page }) => {
  await apuntaSalida(page, { ms: 1300 });
  const { vivas, fotos } = await entra(page);
  // Si las pestañas se montan después, el primer deslizamiento paga el montaje dentro del gesto.
  expect(vivas, "pestañas montadas en el momento de levantarse la cortina").toBe(4);
  // Con el logo todavía opaco sobre un fondo ya medio transparente se ven las dos pantallas a
  // la vez (su vídeo del 1/8). Tiene que haber un momento con el logo casi ido y el fondo entero.
  const antes = fotos.some((f) => f.palabra < 0.5 && f.ardilla < 0.5 && f.fondo > 0.95);
  expect(antes, "la marca no se desvanece antes que el fondo: " + JSON.stringify(fotos.slice(0, 12))).toBe(true);
  expect(fotos.filter((f) => f.fondo < 0.95 && f.ardilla > 0.05), "la ardilla del suelo no se queda encima de Inicio").toEqual([]);
});

/* Se enseñaba Inicio con ella en el aire y aterrizaba encima: en la app de iPhone, siempre (22/12). */
test("si la app está lista a mitad del salto, la carga aguanta entera hasta que ella aterriza, e Inicio ya se puede tocar", async ({ page }) => {
  await apuntaSalida(page, { ms: 130 });
  const { fotos } = await entra(page);
  const aire = fotos.filter((f) => f.ardilla && Math.abs(f.alto) > 5);
  expect(aire.length, "se la ve caer").toBeGreaterThan(0);
  expect(aire.filter((f) => f.fondo < 1 || f.palabra < 1), "con ella en el aire, ni el fondo ni la palabra se van").toEqual([]);
  expect(aire.at(-1).toca, "y debajo ya se puede tocar").toBe(true);
  expect(fotos.filter((f) => f.fondo < 0.95 && f.ardilla > 0.05), "no se queda encima de Inicio").toEqual([]);
  const seVa = fotos.find((f) => f.ardilla < 1);
  expect(Math.abs(seVa.alto), "no se va hasta que aterriza").toBeLessThan(1);
});

test("la voltereta se queda la figura al empezar la salida, y si no la quiere se va con la palabra", async ({ page, context }) => {
  await apuntaSalida(page, { ms: 1300, vuela: true });
  const si = await entra(page);
  // Se le da al empezar y no 130 ms después: se agacha a la vez que la palabra se va.
  expect(si.vuelos).toEqual([{ figura: "ard", en: "BODY", palabra: 1 }]);
  // El vuelo de verdad, dentro de la app, lo mira e2e/ardilla-motor.spec.mjs.
  expect(await page.locator("body > .ard").evaluate((f) => [getComputedStyle(f).opacity, f.getAttribute("style")]), "la figura es suya: la carga no la vuelve a tocar").toEqual(["1", null]);

  const otra = await context.newPage();
  await apuntaSalida(otra, { ms: 1300, vuela: false });
  const no = await entra(otra);
  expect(no.vuelos.length).toBe(1);
  expect(no.fotos.filter((f) => f.fondo < 0.95 && f.ardilla > 0.05)).toEqual([]);
});

/* EN EL iPHONE EL SALTO ESPERA A QUE SE VEA LA PÁGINA (22/12). Medido en simulador, nueve tomas: hasta después de montar
 * React no se ve nada, y ella ya había saltado. Allí sale en el tercer fotograma desde que `#root` tiene su primer hijo;
 * en Android y en la web, con la página, como siempre. Y la cortina no la espera en ningún sitio. */
/** Carga la app en ese teléfono con React retenido (devuelve cómo soltarlo) y apunta en qué fotograma monta, salta ella,
 *  asoma y empieza a irse la palabra. Con `prisa` la cortina se levanta lo antes que puede: su vigilante mira cada
 *  60 ms, y aquí se le llama en cuanto React monta. */
async function carga(page, plataforma, prisa = false) {
  let suelta;
  const react = new Promise((r) => { suelta = r; });
  await page.route("**/vendor/supabase.min.js", (r) => react.then(() => r.continue()));
  await page.addInitScript(({ plataforma, prisa }) => {
    if (plataforma !== "web") window.Capacitor = { getPlatform: () => plataforma, isNativePlatform: () => true, Plugins: {} };
    const v = window.__carga = { n: 0, monta: null, salta: null, pose: null, asoma: null, seVa: null, anims: [] };
    const q = (s) => document.querySelector(s);
    // Cuánto le falta para subir a su sitio, en partes de ella: desde 1 la palabra la tapa entera. `null` si no se ve.
    const bajada = () => { const n = q(".mcl-tapa .ard-salto"), c = n && getComputedStyle(n); return c && c.visibility === "visible" ? new DOMMatrix(c.transform).f / n.offsetHeight : null; };
    const cuenta = () => { const b = bajada(); v.n++; if (v.asoma === null && b !== null && b < 1) v.asoma = v.n; requestAnimationFrame(cuenta); };
    requestAnimationFrame(cuenta);
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...a) {
      const x = animate.apply(this, a);
      if (this.closest(".mcl-tapa")) v.anims.push(x);
      if (v.salta === null && this.matches(".mcl-tapa .ard-salto")) { v.salta = v.n; queueMicrotask(() => { v.pose = bajada(); }); }
      return x;
    };
    let levanta = () => {};
    if (prisa) {
      let mira = null, reloj = 0;
      const para = window.clearInterval; // cuando el vigilante se para es que ha dado el paso: en qué vuelta
      window.clearInterval = (id) => { if (id && id === reloj && v.abre === undefined) v.abre = v.vueltas; return para(id); };
      const cada = window.setInterval, manda = MessagePort.prototype.postMessage, cola = [];
      window.setInterval = (fn, ms, ...a) => { if (ms === 60) { mira = fn; cola.forEach((f) => f()); return (reloj = cada(fn, ms, ...a)); } return cada(fn, ms, ...a); };
      // React monta en una tarea aparte, que unas veces le gana al vigilante (va detrás en el HTML) y otras no: aquí, nunca.
      MessagePort.prototype.postMessage = function (...a) { if (mira) manda.apply(this, a); else cola.push(() => manda.apply(this, a)); };
      levanta = () => { // como si su mínimo ya hubiera pasado, la nube hubiera contestado y el hilo estuviera libre: tres vueltas, la segunda y la tercera a su hora (en la segunda cierra el paso y en la tercera se va)
        const ahora = Date.now, lista = window.__mcBootReady, ocioso = window.requestIdleCallback, ya = ahora() + 1_000;
        window.__mcBootReady = true;
        window.requestIdleCallback = (f) => { f(); return 1; }; // el hilo libre: las tres vueltas van seguidas y el de verdad no llegaría a llamar
        for (const ms of [0, 60, 120]) { Date.now = () => ya + ms; v.vueltas = (v.vueltas || 0) + 1; mira(); }
        Date.now = ahora; window.__mcBootReady = lista; window.requestIdleCallback = ocioso;
      };
    }
    new MutationObserver(() => {
      const r = q("#root"), palabra = q(".mcl-name");
      if (v.monta === null && r && r.firstChild) { v.monta = v.n; levanta(); }
      if (v.seVa === null && palabra && palabra.style.opacity === "0") v.seVa = v.n;
    }).observe(document, { subtree: true, childList: true, attributeFilter: ["style"] });
  }, { plataforma, prisa });
  return suelta;
}
/** Con sus dos imágenes en casa y dadas las cuatro vueltas de 100 ms del guion: si no ha salido, es que espera a React. */
async function sinReact(page) {
  await page.waitForFunction(() => { const i = [...document.querySelectorAll("#mc-load img")]; return i.length === 2 && i.every((x) => x.complete && x.naturalWidth); });
  await page.waitForTimeout(600);
  return page.evaluate(() => ({ salta: window.__carga.salta, asoma: window.__carga.asoma, vivas: document.getAnimations().filter((a) => a.effect.target.closest("#mc-load")).length }));
}
async function hastaElFinal(page) {
  await expect(page.locator("#mc-load")).toHaveCount(0, { timeout: 15_000 });
  await expect(page.locator(".mcl-tapa, body > .ard"), "no queda ninguna ardilla suelta encima de Inicio").toHaveCount(0, { timeout: 6_000 });
  expect(await page.locator(".ardilla .ard").evaluate((n) => getComputedStyle(n).opacity), "y la de su botón se ve").toBe("1");
  const v = await page.evaluate(() => ({ ...window.__carga, anims: window.__carga.anims.map((a) => a.playState) }));
  expect(v.anims.filter((e) => e !== "idle" && e !== "finished"), "animaciones de la carga que siguen vivas").toEqual([]);
  return v;
}

test("en el iPhone el salto sale en el tercer fotograma desde que monta React, y hasta entonces ella está quieta y escondida", async ({ page }) => {
  await seedLoggedInDashboard(page);
  const suelta = await carga(page, "ios");
  await page.goto("/", { waitUntil: "commit" });
  expect(await sinReact(page)).toEqual({ salta: null, asoma: null, vivas: 0 });
  await expect(page.locator(".mcl-tapa:visible, .mcl-trazo:visible"), "ni ella ni su silueta").toHaveCount(0);
  suelta();
  const v = await hastaElFinal(page);
  expect(v.salta - v.monta, "fotogramas desde el primer hijo de `#root`").toBe(3);
  expect(v.pose, "arranca con la palabra tapándola entera").toBeCloseTo(1.12, 2);
  expect(v.asoma, "y antes de saltar no se la ve ni un fotograma").toBeGreaterThan(v.salta);
});

for (const [donde, plataforma, que] of [
  ["el iPhone", "ios", "si la cortina se levanta antes, ella se va con la palabra sin saltar"],
  ["Android", "android", "ella salta con la página, sin esperar a React"],
  ["la web", "web", "ella salta con la página, sin esperar a React"],
]) {
  test(`en ${donde} ${que}, y la cortina no la espera`, async ({ page }) => {
    await seedLoggedInDashboard(page);
    const suelta = await carga(page, plataforma, true);
    await page.goto("/", { waitUntil: "commit" });
    expect((await sinReact(page)).salta === null, "sigue escondida").toBe(plataforma === "ios");
    suelta();
    const v = await hastaElFinal(page);
    expect(v.seVa - v.monta, "fotogramas desde que monta React hasta que la palabra empieza a irse").toBe(2);
    expect(v.abre, "vueltas de 60 ms que da con todo listo: una para ver el hilo libre, otra para cerrar el paso y se va").toBe(3);
    if (plataforma === "ios") expect([v.salta, v.anims], "ni salto a medias ni vaivén sin dueño").toEqual([null, []]);
  });
}

for (const [caso, prepara, clase] of [
  ["con «reducir movimiento» en el móvil", (page) => page.emulateMedia({ reducedMotion: "reduce" }), ""],
  ["con «reducir movimiento» en los Ajustes de la app", (page) => seedLoggedInDashboard(page, { settings: { reduceMotion: true } }), ""],
  ["sin `animate`", (page) => page.addInitScript(() => { Element.prototype.animate = undefined; }), ""],
  ["si sus imágenes fallan", (page) => page.route("**/ardilla-*.webp", (r) => r.abort()), "mcl-plana"],
]) {
  test(`en el iPhone, ${caso}, está puesta y quieta sin esperar a React`, async ({ page }) => {
    await carga(page, "ios"); // y no se suelta: React no llega nunca
    await prepara(page);
    await page.goto("/", { waitUntil: "commit" });
    await page.waitForFunction(() => { const l = document.getElementById("mc-load"); return !!l && l.hasAttribute("class") && !l.classList.contains("mcl-espera"); });
    // Las acabadas no cuentan: con el ajuste, WebKit aún apunta las transiciones de 0,001 ms en que la app deja las suyas.
    expect(await page.evaluate(() => ({ clase: document.getElementById("mc-load").className, vivas: document.getAnimations().filter((a) => a.playState !== "finished").length })), "y quieta").toEqual({ clase, vivas: 0 });
    await expect(page.locator(clase ? "#mc-load .mcl-trazo" : "#mc-load .mcl-tapa"), "puesta").toBeVisible();
  });
}

test("es del color de cada tema, también antes de que haya cortina", async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem("micartera_v3")) localStorage.setItem("micartera_v3", JSON.stringify({ settings: { theme: "light" } })); });
  const fondo = () => page.evaluate(() => [document.documentElement, document.body].map((n) => { const c = getComputedStyle(n); return c.backgroundColor + " " + c.backgroundImage; }));
  // Lo peor que puede pasar con una red lenta: que el navegador pinte con el HTML llegado solo hasta `<body>`.
  const html = await (await page.request.get("/index.html")).text(), corte = html.indexOf("<body>", html.indexOf("</head>")) + 6;
  const soloCabeza = (u) => u.pathname === "/";
  await page.route(soloCabeza, (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: html.slice(0, corte) }));
  await page.goto("/");
  await expect(page.locator("#mc-load")).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(await fondo(), "antes de la cortina").toEqual([TEMAS.light.fondo + " none", TEMAS.light.fondo + " none"]);

  await page.unroute(soloCabeza);
  await page.route("**/vendor/supabase.min.js", () => {});
  await page.goto("/", { waitUntil: "commit" });
  await expect(page.locator("#mc-load .mcl-name")).toBeVisible();
  for (const [tema, colores] of Object.entries(TEMAS)) {
    const visto = await page.evaluate((t) => {
      document.documentElement.setAttribute("data-theme", t);
      const color = (s, k) => getComputedStyle(document.querySelector(s))[k];
      return { fondo: color("#mc-load", "backgroundColor"), palabra: color("#mc-load .mcl-name", "fill") };
    }, tema);
    expect(visto, "en " + tema).toEqual(colores);
  }
});

test("al levantarse la cortina la página recupera el fondo de su tema", async ({ page }) => {
  await seedLoggedInDashboard(page, { settings: { theme: "light" } });
  await page.goto("/");
  await expect(page.locator("#mc-load")).toHaveCount(0, { timeout: 15_000 });
  await expect(page.locator("html")).not.toHaveClass(/mc-cargando/);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)).toBe("rgb(242, 246, 242)");
});

test("el tope retira la cortina aunque la nube no conteste", async ({ page }) => {
  await page.addInitScript(() => {
    window.addEventListener("mc-splash-gone", () => { window.__alLevantar = { nube: window.__mcBootReady === true, vencida: window.__mcSplashTimedOut === true }; });
  });
  // Un pull que tarda un minuto: `__mcBootReady` no llega, y aun así hay que entrar.
  await seedLoggedInDashboard(page, { __cloudDelays: { app_state: 60_000 } });
  await page.goto("/");
  await expect(page.locator("#mc-load")).toHaveCount(0, { timeout: 12_000 });
  const visto = await page.evaluate(() => window.__alLevantar);
  expect(visto, "la cortina se levantó por el tope, no porque la nube contestara").toEqual({ nube: false, vencida: true });
  await expect(page.locator(".botnav")).toBeVisible();
});

/* SUS DOS CAPAS SON FICHEROS (22/12): pueden fallar, tardar o faltar en la copia sin conexión, y nada de eso puede
 * dejar la carga sin ardilla ni a la app esperando. */
/** Caja de lo claro que hay por encima de la palabra, en px. Por CDP: la captura de Playwright espera a las fuentes y,
 *  con supabase retenido, no acaba nunca. */
async function cajaArdilla(page) {
  const cdp = await page.context().newCDPSession(page), { data } = await cdp.send("Page.captureScreenshot", { format: "png" });
  const { k, pie } = await page.evaluate(() => ({ k: devicePixelRatio, pie: document.querySelector("#mc-load .mcl-name").getBoundingClientRect().top }));
  const png = PNG.sync.read(Buffer.from(data, "base64")), caja = [Infinity, Infinity, -1, -1];
  for (let y = 0; y < pie * k; y++) for (let x = 0; x < png.width; x++) {
    const i = (y * png.width + x) * 4;
    if (Math.min(png.data[i], png.data[i + 1], png.data[i + 2]) > 150) { caja[0] = Math.min(caja[0], x); caja[1] = Math.min(caja[1], y); caja[2] = Math.max(caja[2], x); caja[3] = Math.max(caja[3], y); }
  }
  return caja.map((v) => v / k);
}

for (const [como, ruta] of [["fallan", (r) => r.abort()], ["no contestan", () => {}]]) {
  test(`si las imágenes ${como} sale la ardilla plana, quieta y en el mismo sitio, y la app abre igual`, async ({ page }) => {
    await page.route("**/vendor/supabase.min.js", () => {}); // retenido: la carga se queda puesta
    await page.goto("/", { waitUntil: "commit" });
    await page.waitForFunction(() => { const l = document.getElementById("mc-load"); return !!(l && l.mcArd); });
    await page.evaluate(() => document.getElementById("mc-load").mcArd.anims.forEach((a) => { a.pause(); a.currentTime = 1300; }));
    const buena = await cajaArdilla(page);

    await page.route("**/ardilla-*.webp", ruta);
    await page.goto("/", { waitUntil: "commit" });
    await expect(page.locator("#mc-load .mcl-trazo")).toBeVisible();
    await expect(page.locator("#mc-load .mcl-tapa")).toBeHidden();
    expect(await page.evaluate(() => document.getAnimations().filter((a) => a.effect.target.closest("#mc-load")).length), "quieta").toBe(0);
    const plana = await cajaArdilla(page);
    plana.forEach((v, i) => expect(Math.abs(v - buena[i]), `lado ${i}: ${plana} contra ${buena}`).toBeLessThan(1.5));

    await page.unroute("**/vendor/supabase.min.js");
    await apuntaSalida(page, { vuela: true });
    await seedLoggedInDashboard(page);
    await page.goto("/", { waitUntil: "commit" }); // sin esperar a `load`, que con una imagen que no contesta no llega
    await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
    await expect(page.locator("#mc-load")).toHaveCount(0, { timeout: 15_000 });
    await expect(page.locator(".mcl-tapa")).toHaveCount(0);
    await expect(page.locator(".botnav"), "y sigue abierta").toBeVisible();
    expect(await page.evaluate(() => [window.__salida.vuelos.length, window.__salida.anims.length]), "sin figura no hay voltereta").toEqual([0, 0]);
  });
}

test("sin conexión, tras una primera visita, sale la que salta", async ({ page, context }) => {
  await seedLoggedInDashboard(page);
  await page.goto("/");
  await expect(page.locator("#mc-load")).toHaveCount(0, { timeout: 15_000 });
  await expect.poll(() => page.evaluate(async () => {
    if (!navigator.serviceWorker.controller) return false;
    for (const u of ["./index.html", "./ardilla-cuerpo.webp", "./ardilla-cola.webp"]) if (!(await caches.match(u))) return false;
    return true;
  }), { timeout: 30_000 }).toBe(true);
  await context.setOffline(true);
  await apuntaSalida(page);
  await page.addInitScript(() => window.addEventListener("mc-splash-gone", () => { window.__clase = document.getElementById("mc-load").className; }));
  await page.reload();
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator("#mc-load")).toHaveCount(0, { timeout: 15_000 });
  expect(await page.evaluate(() => ({ clase: window.__clase, anims: window.__salida.anims.length }))).toEqual({ clase: "", anims: 4 });
  await context.setOffline(false);
});
