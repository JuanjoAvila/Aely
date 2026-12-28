import { test, expect } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { seedLoggedInDashboard } from "./fixtures.mjs";

/* LA PRIMERA APERTURA TRAS ACTUALIZAR (22/12/2026). «Novedades», la respuesta de la nube y lo que la app deja para un
 * hueco caían justo mientras la ardilla volaba a su botón: la hoja le salía debajo, o antes que ella y entonces ni
 * volaba. Aquí se fija el orden, no los tiempos: mientras ella está en el aire no entra nada pesado; cuando se posa
 * entra todo, y si no hay ardilla, no llega o no aterriza nunca, también. */
const NUBE = 77_777; // el retardo con el que se reconoce una respuesta de la nube, para soltarla con ella ya en el aire
const enVuelo = (page) => page.evaluate(() => window.__n);

/** `ms`: dónde pilla la salida al salto (657 aterriza, 1.300 acaba el rebote). `atasco`: lo que se queda ocupado el hilo justo al soltarla.
 *  `piden`: direcciones que contestan con ella en el aire. `cola`: tareas de 100 ms que le quedan a React al acabar de pintar la app.
 *  `sinHueco`: como en el iPhone, sin `requestIdleCallback`: la app tira de su cola, que a los 6 s se abre aunque siga la carga.
 *  `atasca`: "pause" o "cancel", lo que le pasa en pleno vuelo a la animación que la retira al llegar.
 *  `justo`: los huecos que caen en el último instante antes de que la carga cierre el paso, con React aún por pintarlos.
 *  `monta`: el hueco en que se montan Ajustes y Perfil cae entre que la carga empieza a irse y que ella despega. */
async function arranca(page, { ms = 1300, vista = "4.22.0", atasco = 0, dentro = true, candado = false, piden = [], cola = 0, monta = false, sinHueco = false, justo = false, atasca = "", ...estado } = {}) {
  await page.addInitScript(({ ms, atasco, piden, cola, monta, sinHueco, justo, atasca, NUBE }) => {
    if (sinHueco) window.requestIdleCallback = undefined;
    const q = (s) => document.querySelector(s), quietos = [], nube = [], huecos = [], aire = () => !!q("body>.mcl-tapa,body>.ard");
    const v = window.__n = { vuelos: [], encima: [], pinta: [], pedidas: [], sello: null, glifos: false, vacias: false, fotos: 0, atras: 0, agacha: null, abre: null, toca: null, espera: null };
    const { animate } = Element.prototype, { setItem } = Storage.prototype, { json } = Response.prototype, { digest } = SubtleCrypto.prototype, { parse } = JSON;
    const cada = window.setInterval, luego = window.setTimeout, hueco = window.requestIdleCallback, pide = window.fetch;
    Element.prototype.animate = function (...a) {
      const x = animate.apply(this, a);
      if (this.closest("#mc-load")) { x.pause(); x.currentTime = ms; quietos.push(x); }
      // El relevo de ella en su botón, que es lo que la quita de encima de Inicio: aquí se para o se corta a medias.
      if (atasca && this.matches("body>.ard") && a[0].opacity) luego(() => x[atasca](), 200);
      return x;
    };
    // Lo que React repinta desde que la carga empieza a irse hasta que ella se posa, componente a componente. Con la app en segundo plano no cuenta: no lo ve nadie.
    const saliendo = () => !document.hidden && window.__mcVuelo !== 2 && !document.documentElement.classList.contains("mc-cargando") && !!q("#mc-load,.mcl-tapa,body>.ard");
    const apunta = (f) => {
      if (typeof f.type === "function" && f.flags & 1) v.pinta.push(f.type.name);
      if (!f.alternate || f.child !== f.alternate.child) for (let h = f.child; h; h = h.sibling) apunta(h);
    };
    // Con la carga puesta: las veces que React acaba un pintado con Gastos ya montado (`fotos`) y en cuántas su lista queda por detrás
    // del estado (`atras`), que es que React se ha guardado un segundo pase de la pestaña entera para más tarde.
    const esFoto = (x) => x && typeof x === "object" && "obAbsorbedPending" in x;
    const cuenta = (f) => {
      if (window.__mcVuelo === 2 || !q("#mc-load")) return;
      if (typeof f.type !== "function" || f.type.name !== "Expenses") { for (let h = f.child; h; h = h.sibling) cuenta(h); return; }
      let ahora, luego;
      for (let x = f.memoizedState; x; x = x.next) if (Array.isArray(x.memoizedState) && esFoto(x.memoizedState[0])) ahora = x.memoizedState[0]; else if (esFoto(x.memoizedState)) luego = x.memoizedState;
      v.fotos++; if (luego && luego !== ahora) v.atras++;
    };
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { supportsFiber: true, inject: () => 1, onCommitFiberUnmount() {}, onCommitFiberRoot(_, raiz) { cuenta(raiz.current); if (saliendo()) apunta(raiz.current); } };
    // La cortina no se levanta hasta que la ardilla ha salido (con el ordenador cargado sus imágenes llegan después) ni hasta que el caso está servido.
    const canal = new MessageChannel(), ocupa = () => {
      for (const t = performance.now(); performance.now() < t + 100;);
      if (aire()) v.encima.push("cola");
      if (--cola > 0 && q("#mc-load")) canal.port2.postMessage(0);
    };
    const ultimos = []; let vuelo;
    if (justo) Object.defineProperty(window, "__mcVuelo", { configurable: true, get: () => vuelo, set(x) {
      if (!vuelo) { v.justo = ultimos.length; ultimos.splice(0).forEach((f) => f({ didTimeout: true, timeRemaining: () => 0 })); }
      vuelo = x;
    } });
    let ajustes = null, encolada = !cola;
    canal.port1.onmessage = ocupa;
    window.setInterval = (f, t, ...a) => {
      const desde = performance.now();
      return cada(t !== 60 ? f : () => {
        if (q("#mc-load.mcl-espera") || piden.some((x) => !v.pedidas.includes(x)) || (monta && !ajustes)) return;
        if (!encolada && window.__mcBootReady && performance.now() - desde > 600) { encolada = true; canal.port2.postMessage(0); return; }
        f();
      }, t, ...a);
    };
    if (monta) new MutationObserver((_, ojo) => {
      if (!ajustes || document.documentElement.classList.contains("mc-cargando")) return;
      ojo.disconnect(); ajustes({ didTimeout: true, timeRemaining: () => 0 });
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["class"] });
    // La nube contesta y el hueco de los glifos (el que espera hasta 6 s) cae en pleno vuelo.
    window.setTimeout = (f, t, ...a) => (t === NUBE ? (v.vuelos.length ? luego(f, 30) : nube.push(f)) : luego(f, t, ...a));
    if (hueco) window.requestIdleCallback = (f, o) => { // en Safari no existe, y la app tira de su reloj
      if (monta && !ajustes && o && o.timeout === 1400) { ajustes = f; return 0; }
      if (justo && !vuelo && o && o.timeout === 4000) return ultimos.push(f); // entre ellos, lo caro de Gastos
      return o && o.timeout === 6000 && !v.vuelos.length ? huecos.push(f) : hueco(f, o);
    };
    window.fetch = (u, ...a) => {
      const cual = piden.find((x) => String(u).includes(x)), r = pide(u, ...a);
      if (!cual) return r;
      v.pedidas.push(cual);
      return r.then((x) => (v.vuelos.length ? x : new Promise((ok) => huecos.push(() => ok(x)))));
    };
    // Leer y comprobar las notas de la versión, 700 KB, es lo más largo de la primera apertura.
    const notas = () => { if (aire()) v.encima.push("notas"); };
    JSON.parse = function (x) { if (x && x.length > 3e5) notas(); return parse.apply(this, arguments); };
    Response.prototype.json = function () { if (this.url.includes("release-notes")) notas(); return json.call(this); };
    SubtleCrypto.prototype.digest = function () { notas(); return digest.apply(this, arguments); };
    Storage.prototype.setItem = function (k, x) { if (k === "_seenVersion" && x === "dev" && q("#root")) v.sello = aire(); return setItem.apply(this, arguments); };
    let puestos = false; // con la cola del iPhone los glifos pueden entrar con la carga aún puesta: eso no es en el aire
    const mira = () => {
      const glifos = !!q("body>[aria-hidden] .v4-ficha-cat-icon");
      if (glifos) v.glifos = true;
      if (q(".wn-panel") && q(".wn-panel").textContent.includes("No se han podido comprobar las novedades")) v.vacias = true;
      if (!aire()) { puestos = glifos; return; }
      if (q(".wn-panel")) v.encima.push("novedades");
      if (glifos && !puestos) v.encima.push("glifos");
      if (q("#root") && q("#root").textContent.includes("Cuenta de la nube")) v.encima.push("nube");
    };
    const yendose = () => !!q("#mc-load") && !document.documentElement.classList.contains("mc-cargando"); // la carga ya ha empezado a irse
    new MutationObserver((_, ojo) => {
      if (!yendose()) return;
      ojo.disconnect(); quietos.splice(0).forEach((x) => { if (x.currentTime < x.effect.getComputedTiming().endTime) x.play(); else x.finish(); }); // y desde ahí el salto sigue; al que ya ha acabado, `play` lo empezaría otra vez
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["class"] });
    new MutationObserver(mira).observe(document, { subtree: true, childList: true, characterData: true });
    const foto = () => {
      const l = q("#mc-load"), ella = q("body>.ard"), empieza = (n, que) => Math.min(...n.getAnimations().filter((x) => x.startTime !== null && que(x)).map((x) => x.startTime + (x.transitionProperty ? x.effect.getTiming().delay : 0)));
      if (yendose() && !v.vuelos.length) v.espera = getComputedStyle(l).pointerEvents;
      if (l && v.vuelos.length && v.toca === null) v.toca = getComputedStyle(l).pointerEvents;
      if (ella && v.agacha === null) { const t = empieza(ella, () => true); if (t < Infinity) v.agacha = t; }
      if (l && v.abre === null) { const t = empieza(l, (x) => x.transitionProperty === "opacity"); if (t < Infinity) v.abre = t; }
      mira(); requestAnimationFrame(foto);
    };
    requestAnimationFrame(foto);
    let motor;
    Object.defineProperty(window, "mcArdilla", { configurable: true, get: () => motor, set(m) {
      motor = { ...m, vuela(figura) {
        const va = m.vuela(figura); v.vuelos.push(va);
        luego(() => { nube.splice(0).forEach((f) => f()); huecos.splice(0).forEach((f) => f({ didTimeout: true, timeRemaining: () => 0 })); }, 30);
        // En una microtarea: con lo de la carga ya hecho y antes del fotograma en que arrancan las animaciones.
        if (va && atasco) queueMicrotask(() => { const t = performance.now(); while (performance.now() < t + atasco); });
        return va;
      } };
    } });
  }, { ms, atasco, piden, cola, monta, sinHueco, justo, atasca, NUBE });
  if (dentro) await seedLoggedInDashboard(page, { __seenVersion: vista, accounts: [{ id: "c1", ent: "caixabank", name: "Cuenta sintética", value: 1234.56 }], ...estado,
    settings: { autoPrices: false, theme: "green", lang: "es", globito: true, ...estado.settings } });
  if (candado) await page.addInitScript(() => localStorage.setItem("bio_cred", "1"));
  await page.goto("/", { waitUntil: "commit" }); // sin esperar a `load`, que con el motor retenido no llega
}
const novedades = (page) => page.locator(".wn-panel");
/** Ya no queda nada de la carga: ni la cortina ni ella. */
const posada = (page) => page.waitForFunction(() => window.__n.vuelos.length && !document.querySelector("#mc-load,.mcl-tapa,body>.ard"), null, { timeout: 30_000 });
/** Ella vuela, y ni le sale nada debajo ni React repinta nada desde que la carga empieza a irse hasta que se posa. */
const limpio = async (page) => {
  const v = await enVuelo(page);
  expect(v.vuelos, "vuela: nada le tapa el botón").toEqual([true]);
  expect(v.encima, "con ella en el aire").toEqual([]);
  expect(v.pinta, "lo que repinta React con ella en el aire").toEqual([]);
  return v;
};

// Aún en el aire tarda medio segundo más en posarse, y ahí cae también el acuse de lo que la app sube tras leer la nube.
for (const [como, ms] of [["en el suelo", 1300], ["aún en el aire", 130]]) {
  test(`tras actualizar, con ella ${como}: vuela a su botón y «Novedades» sale cuando se ha posado`, async ({ page }) => {
    await arranca(page, { ms });
    await expect(novedades(page)).toBeVisible({ timeout: 30_000 });
    const v = await limpio(page);
    expect(v.sello, "se da por vista con ella ya posada: si se cierra la app antes, sale la próxima vez").toBe(false);
  });
}

test("si la nube contesta con ella en el aire, sus datos entran al posarse", async ({ page }) => {
  const cuenta = { id: "c1", ent: "caixabank", name: "Cuenta de la nube", value: 1200 }, ahora = Date.now();
  await arranca(page, { vista: "dev", __cloudDelays: { app_state: NUBE }, __cloudRows: { app_state: [{ user_id: "e2e-user", updated_at: new Date(ahora).toISOString(), data: {
    _dataVer: 6, onboarded: true, tourSeen: true, budget: 500, monthStartNet: 1200, accounts: [cuenta], investments: [], assets: [], debts: [], fixed: [], flows: [], oneoffs: [], goals: [], history: [],
    settings: { autoPrices: false, theme: "green", lang: "es", globito: true }, expenses: [], _savedAt: ahora + 600_000 } }] } });
  await posada(page);
  await expect(page.locator("#root"), "y no se pierden").toContainText("Cuenta de la nube", { timeout: 10_000 });
  await limpio(page);
});

test("lo que la app deja para un hueco no cae con ella en el aire, y se hace después", async ({ page }) => {
  await arranca(page, { vista: "dev" });
  await posada(page);
  await expect.poll(() => page.evaluate(() => window.__n.glifos), { timeout: 15_000 }).toBe(true);
  await limpio(page);
});

test("Ajustes y Perfil no se montan entre que la carga empieza a irse y ella se posa", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "sin `requestIdleCallback` no hay hueco que soltar a su hora");
  await arranca(page, { vista: "dev", monta: true });
  await posada(page);
  await expect(page.locator(".v4-set-av"), "y se montan después").toBeAttached({ timeout: 10_000 });
  await limpio(page);
});

test("si a React le queda trabajo al acabar de pintar la app, la carga espera a que lo termine", async ({ page }) => {
  await arranca(page, { vista: "dev", cola: 6 });
  await posada(page);
  await limpio(page);
});

test("y si no lo termina nunca, se va igual", async ({ page }) => {
  await arranca(page, { vista: "dev", cola: 999 });
  await posada(page);
  expect((await enVuelo(page)).vuelos).toEqual([true]);
});

test("si un hueco cae justo antes de que la carga se vaya, React lo pinta antes de que ella vuele", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "sin `requestIdleCallback` no hay hueco que soltar a su hora");
  await arranca(page, { vista: "dev", justo: true });
  await posada(page);
  expect((await limpio(page)).justo, "el caso se ha dado").toBeGreaterThan(0);
});

test("si el navegador no da un hueco nunca, la carga se va igual", async ({ page }) => {
  await page.addInitScript(() => { window.requestIdleCallback = () => 1; });
  await arranca(page, { vista: "dev" });
  await posada(page);
  expect((await enVuelo(page)).vuelos).toEqual([true]);
});

test("las notas de la versión que llegan con ella en el aire se leen al posarse, y «Novedades» sale ya con ellas", async ({ page }) => {
  await arranca(page, { piden: ["release-notes.json"] });
  await expect(novedades(page)).toBeVisible({ timeout: 30_000 });
  expect((await limpio(page)).vacias, "«Novedades» sin sus notas").toBe(false);
});

/* Gastos se monta detrás de la carga y pide aparte su calendario de suscripciones. En el CI de la 394 llegó con ella en el
   aire y la pestaña entera se repintó debajo (27/12/2026): 394 y producción por igual, según lo que tarde el fichero. */
test.describe("sin service worker", () => {
  test.use({ serviceWorkers: "block" }); // si contesta él, `page.route` no ve pasar el fichero
  test("el calendario de Gastos que llega con ella en el aire se pinta al posarse", async ({ page }) => {
    await page.route("**/calendario-subs.js*", async (r) => {
      await page.evaluate(() => window.__n.pedidas.push("calendario")); // la carga no se va hasta que el caso está servido
      await page.waitForFunction(() => window.__n.vuelos.length, null, { timeout: 30_000 });
      await r.continue();
    });
    await arranca(page, { vista: "dev", piden: ["calendario"] });
    await posada(page);
    await limpio(page);
    await expect(page.locator('[data-testid="gastos-subs"] .cs'), "y entra después").toBeAttached({ timeout: 10_000 });
  });
});

/* Lo que trae la nube al arrancar cambia la foto de Gastos y React dejaba para «cuando haya hueco» un segundo pase de la
   pestaña entera: a veces el hueco era con ella en el aire. Con la carga puesta tiene que salir todo de una vez. */
test("con la carga puesta, lo que trae la nube pinta Gastos de una vez y no deja un segundo pase para luego", async ({ page }) => {
  await arranca(page, { vista: "dev" });
  await posada(page);
  const v = await limpio(page);
  expect(v.fotos, "Gastos se ha montado detrás de la carga").toBeGreaterThan(0);
  expect(v.atras, "pintados con un segundo pase de Gastos pendiente").toBe(0);
});

const contesta = (page, donde, json) => page.route(donde, (r) => r.fulfill({ json, headers: { "access-control-allow-origin": "*" } }));
for (const [que, opciones, prepara, llega] of [
  ["la sesión", { piden: ["version.json"], __sessionDelayMs: NUBE }, () => {}, (page) => expect(page.locator(".v4-set-profile")).toContainText("e2e@")],
  ["el perfil", { piden: ["version.json"], __cloudDelays: { profiles: NUBE }, __cloudRows: { profiles: [{ is_admin: true }] } }, () => {},
    (page) => expect(page.locator(".v4-set-sec").filter({ hasText: "Dev" })).toBeAttached()],
  ["la versión publicada", { piden: ["version.json"] }, () => {}, () => {}],
  ["la versión publicada, y la cola del iPhone ya abierta,", { piden: ["version.json"], sinHueco: true }, () => {}, () => {}],
  ["el cambio de divisas", { piden: ["frankfurter"] }, (page) => contesta(page, "https://api.frankfurter.dev/**", { base: "EUR", date: "2026-12-21", rates: { USD: 1.25 } }),
    (page) => expect.poll(() => page.evaluate(() => mcLoadRaw(mcStateKey()).fxDate)).toBe("2026-12-21")],
]) {
  test(`${que}, si contesta con ella en el aire, espera a que se pose`, async ({ page }) => {
    await page.route(/\/(apk|beta-delivery)\.json/, (r) => r.fulfill({ status: 404 }));
    await contesta(page, "**/version.json*", { version: "4.26.100" });
    await prepara(page);
    await arranca(page, { vista: "dev", ...opciones });
    await posada(page);
    await llega(page);
    await limpio(page);
  });
}

/* Y si no contesta sino que falla, igual: el aviso de «sin conexión» también repinta la app. */
for (const [como, red] of [["la nube falla", true], ["se abre sin red y la nube falla", false]]) {
  test(`${como} con ella en el aire: tampoco se repinta nada hasta que se posa`, async ({ page }) => {
    if (!red) await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "onLine", { get: () => false }));
    await arranca(page, { vista: "dev", __cloudDelays: { app_state: NUBE, expenses: NUBE }, __cloudErrors: { app_state: "sin red", expenses: "sin red" } });
    await posada(page);
    await expect(page.locator(".v4-inicio")).toContainText("1.234");
    await limpio(page);
  });
}

/* Se abre la app y se cambia a otra antes de que la carga se vaya: sin fotogramas ella no despega, y a los 3,5 s se daba
   por posada. «Novedades» salía detrás de la carga y, al volver, le tapaba el botón. */
test("si la app se va a segundo plano al acabar la carga, todo espera a que vuelva y ella se pose", async ({ page }) => {
  await page.addInitScript(() => {
    const cola = [], pide = window.requestAnimationFrame.bind(window), cargando = () => !!document.documentElement && document.documentElement.classList.contains("mc-cargando");
    let vuelto = false, visto = false;
    const fuera = () => { if (cargando()) visto = true; return visto && !vuelto && !cargando(); };
    Object.defineProperty(document, "hidden", { get: fuera });
    Object.defineProperty(document, "visibilityState", { get: () => (fuera() ? "hidden" : "visible") });
    window.requestAnimationFrame = (f) => (fuera() ? cola.push(f) : pide(f));
    window.__fondo = { fuera, vuelve() { vuelto = true; document.dispatchEvent(new Event("visibilitychange")); cola.splice(0).forEach((f) => pide(f)); } };
  });
  await arranca(page);
  await page.waitForFunction(() => window.__fondo.fuera(), null, { polling: 100, timeout: 30_000 });
  await page.waitForTimeout(4_500); // más que los 3,5 s del tope
  expect(await page.evaluate(() => window.__mcVuelo), "aún no se ha posado: no ha salido").toBe(1);
  await expect(novedades(page)).toHaveCount(0);
  await page.evaluate(() => window.__fondo.vuelve());
  await expect(novedades(page)).toBeVisible({ timeout: 30_000 });
  await limpio(page);
});

/* El aviso de que se ha posado se da una sola vez: si cae entre que Inicio se pinta y que se pone a escuchar, no vuelve. */
test("si ella se posa justo mientras Inicio se monta, Inicio se entera", async ({ page }) => {
  await page.addInitScript(() => {
    const oye = window.addEventListener;
    window.addEventListener = function (que, f, ...a) {
      if (que === "mc-posada" && String(f).includes("setSplashGone")) { window.__perdido = true; window.__mcVuelo = 2; return; }
      return oye.call(this, que, f, ...a);
    };
  });
  await arranca(page, { vista: "dev", settings: { globito: false } });
  await posada(page);
  expect(await page.evaluate(() => window.__perdido), "el caso se ha dado").toBe(true);
  await expect(page.locator(".globito"), "lo que Inicio guarda para cuando se posa").toBeVisible();
});

const enSuBoton = async (page) => {
  await expect(page.locator("body>.ard"), "no se queda parada encima de Inicio").toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator(".ardilla .ard").first(), "y está en su botón").toHaveCSS("opacity", "1");
  expect(await page.evaluate(() => window.__mcVuelo)).toBe(2);
};
for (const [como, atasca] of [["se corta", "cancel"], ["no acaba nunca", "pause"]]) {
  test(`si su vuelo ${como}, no se queda encima de Inicio`, async ({ page }) => {
    await arranca(page, { atasca });
    await expect(novedades(page)).toBeVisible({ timeout: 30_000 });
    await enSuBoton(page);
  });
}

test("si se cambia de pestaña mientras despega, tampoco se queda por el camino", async ({ page }) => {
  await arranca(page, { vista: "dev" });
  await page.waitForFunction(() => document.querySelector("body>.ard"), null, { timeout: 30_000 });
  await page.evaluate(() => document.querySelector('.botnav-tab[data-tour="gastos"]').click());
  await expect(page.locator('.botnav-tab.active[data-tour="gastos"]')).toHaveCount(1);
  await expect(page.locator("body>.ard")).toHaveCount(0, { timeout: 10_000 });
  await page.evaluate(() => document.querySelector('.botnav-tab[data-tour="inicio"]').click());
  await enSuBoton(page);
});

/* Detrás de la carga, Inicio espera quieto en su primer fotograma y entra cuando ella se abre. */
test("al abrirse la carga se ve entrar Inicio: las tarjetas, la gráfica, el anillo y las metas", async ({ page }) => {
  const dia = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  await arranca(page, { vista: "dev", accounts: [{ id: "c1", ent: "sabadell", name: "Cuenta sintética", value: 5000, role: "diario", spendFrom: true }], budget: 1000,
    goals: [{ id: "viaje", name: "Viaje", target: 1000, saved: 100 }],
    accountBalanceHistory: { "acc:c1": Array.from({ length: 60 }, (_, i) => ({ day: dia(59 - i), value: 4000 + i })) },
    expenses: Array.from({ length: 60 }, (_, i) => ({ id: `dia-${i}`, date: dia(59 - i) + "T12:00:00Z", amount: i ? -1 : 0, category: "inversion", ent: "sabadell", merchant: "Flujo sintético" })) });
  await posada(page);
  const entra = await page.evaluate(() => document.getAnimations().filter((x) => x.effect.target.closest(".v4-inicio") && !x.effect.target.closest(".v4-inicio-head"))
    .map((x) => ({ que: x.animationName, ms: Math.round(x.startTime - window.__n.abre) })));
  expect([...new Set(entra.map((x) => x.que))].sort()).toEqual(["rise", "v42-cycle-draw", "v42-net-dot", "v42-net-fill", "v42-net-line", "v4bar"]);
  expect(Math.min(...entra.map((x) => x.ms)), "ms desde que la carga empieza a abrirse").toBeGreaterThan(-50);
});

/* En el vídeo aprobado se agacha con la carga aún entera y el fondo se abre cuando despega. En la app se abría a los 130 ms
   de soltarla, aunque ella estuviera acabando el rebote; y con el hilo ocupado, cuando el reloj podía.
   Se mira en verde y en claro. En la app de iPhone el salto empieza
   con React ya montado y la carga se iba con ella recién salida: aterrizaba y se paraba encima de Inicio. */
for (const theme of ["green", "light"]) for (const [como, caso] of [["recién salida, como en la app de iPhone", { ms: 130 }], ["a punto de aterrizar", { ms: 600 }], ["a medio rebote", { ms: 760 }], ["y el hilo ocupado justo entonces", { atasco: 250 }]]) {
  test(`se agacha sobre la carga, no sobre Inicio, si la suelta ${como} (${theme})`, async ({ page }) => {
    await arranca(page, { vista: "dev", settings: { theme }, ...caso });
    await posada(page);
    const v = await enVuelo(page);
    expect(v.vuelos).toEqual([true]);
    expect(v.abre - v.agacha, "ms de agacharse a que la cortina empieza a abrirse").toBeGreaterThan(100);
    expect(v.toca, "Inicio se puede tocar desde que la suelta").toBe("none");
    if (caso.ms === 130) expect(v.espera, "y también mientras espera a que aterrice").toBe("none");
  });
}

for (const [como, prepara, opciones, vuelos] of [
  ["con «reducir movimiento» en el móvil", (page) => page.emulateMedia({ reducedMotion: "reduce" }), {}, [false]],
  ["con «reducir movimiento» en Ajustes", () => {}, { settings: { reduceMotion: true } }, [false]],
  ["si el motor de la ardilla no llega", (page) => page.route("**/ardilla.js", () => {}), {}, []],
  ["si sus notas no llegan", (page) => page.route("**/release-notes.json*", () => {}), {}, [true]],
  ["si la ardilla no aterriza nunca", (page) => page.route("**/ardilla.js", (r) => r.fulfill({ contentType: "text/javascript",
    body: "window.mcArdilla={puede:()=>true,vuela:(f)=>{document.body.appendChild(f);return true;},vive:()=>()=>{}};dispatchEvent(new Event('mc-ardilla'));" })), {}, [true]],
]) {
  test(`«Novedades» sale igual ${como}`, async ({ page }) => {
    await prepara(page);
    await arranca(page, opciones);
    await expect(novedades(page)).toBeVisible({ timeout: 30_000 });
    expect((await enVuelo(page)).vuelos).toEqual(vuelos);
    await expect(page.locator("#mc-load"), "y la carga se ha ido").toHaveCount(0);
    await expect(page.locator("body>.ard"), "y ella no se queda encima de Inicio").toHaveCount(0);
  });
}

// Lo llevaba la 4.26.343 de producción y la beta lo había dejado atrás (25/12/2026): sin esto, quien salta muchas versiones ve una tarjeta por cada una.
test("una nota con `resume` cuenta el salto entero: las de en medio no salen", async ({ page }) => {
  const [primera, ...resto] = JSON.parse(readFileSync(new URL("../src/data/release-notes.json", import.meta.url), "utf8"));
  const notas = [{ ...primera, resume: "4.26.330" }, ...resto], sha = createHash("sha256").update(JSON.stringify(notas)).digest("hex");
  await page.route("**/release-notes.json*", async (r) => { await page.evaluate((h) => { window._rnSha = h; }, sha); await r.fulfill({ json: notas }); });
  await arranca(page, { vista: "4.26.330" });
  const versiones = novedades(page).getByText(/^v4\.26\.3\d\d( ·|$)/);
  await expect(versiones.nth(1)).toHaveText("v4.26.330", { timeout: 30_000 });
  await expect(versiones.first(), "y la suya, la primera").toContainText("v" + primera.v);
});

test("con candado, «Novedades» no sale encima: espera a que se abra", async ({ page }) => {
  await arranca(page, { candado: true });
  const abre = page.getByRole("button", { name: /^Desbloquear/ });
  await posada(page);
  await expect(abre).toBeVisible();
  await page.waitForTimeout(1_000); // más que los 420 ms que tarda en salir
  await expect(novedades(page)).toHaveCount(0);
  await page.evaluate(() => { bio.unlock = () => Promise.resolve(); });
  await abre.click();
  await expect(novedades(page)).toBeVisible();
});

test("en la bienvenida no hay «Novedades»", async ({ page }) => {
  await arranca(page, { dentro: false });
  await expect(page.locator(".tt-hola .h-tx h1")).toBeVisible({ timeout: 30_000 });
  await posada(page);
  await page.waitForTimeout(1_000);
  await expect(novedades(page)).toHaveCount(0);
});
