import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard } from "./fixtures.mjs";

/* LA PRIMERA APERTURA TRAS ACTUALIZAR (22/12/2026). «Novedades», la respuesta de la nube y lo que la app deja para un
 * hueco caían justo mientras la ardilla volaba a su botón: la hoja le salía debajo, o antes que ella y entonces ni
 * volaba. Aquí se fija el orden, no los tiempos: mientras ella está en el aire no entra nada pesado; cuando se posa
 * entra todo, y si no hay ardilla, no llega o no aterriza nunca, también. */
const NUBE = 77_777; // el retardo con el que se reconoce la lectura de la nube, para soltarla con ella ya en el aire
const enVuelo = (page) => page.evaluate(() => window.__n);

/** `ms`: dónde pilla la salida al salto (657 aterriza, 1.300 acaba el rebote). `atasco`: lo que se queda ocupado el hilo justo al soltarla. */
async function arranca(page, { ms = 1300, vista = "4.22.0", atasco = 0, dentro = true, candado = false, ...estado } = {}) {
  await page.addInitScript(({ ms, atasco, NUBE }) => {
    const q = (s) => document.querySelector(s), quietos = [], nube = [], huecos = [], aire = () => !!q("body>.mcl-tapa,body>.ard");
    const v = window.__n = { vuelos: [], encima: [], sello: null, glifos: false, agacha: null, abre: null, toca: null };
    const { animate } = Element.prototype, { setItem } = Storage.prototype, cada = window.setInterval, luego = window.setTimeout, hueco = window.requestIdleCallback;
    Element.prototype.animate = function (...a) {
      const x = animate.apply(this, a);
      if (this.closest("#mc-load")) { x.pause(); x.currentTime = ms; quietos.push(x); }
      return x;
    };
    // La cortina no se levanta hasta que la ardilla ha salido: con el ordenador cargado sus imágenes llegan después.
    window.setInterval = (f, t, ...a) => cada(t === 60 ? () => { if (!q("#mc-load.mcl-espera")) f(); } : f, t, ...a);
    // La nube contesta y el hueco de los glifos (el que espera hasta 6 s) cae en pleno vuelo.
    window.setTimeout = (f, t, ...a) => (t === NUBE ? (v.vuelos.length ? luego(f, 30) : nube.push(f)) : luego(f, t, ...a));
    window.requestIdleCallback = (f, o) => (o && o.timeout === 6000 && !v.vuelos.length ? huecos.push(f) : hueco(f, o));
    Storage.prototype.setItem = function (k, x) { if (k === "_seenVersion" && x === "dev" && q("#root")) v.sello = aire(); return setItem.apply(this, arguments); };
    const mira = () => {
      if (q("body>[aria-hidden] .v4-ficha-cat-icon")) v.glifos = true;
      if (!aire()) return;
      if (q(".wn-panel")) v.encima.push("novedades");
      if (q("body>[aria-hidden] .v4-ficha-cat-icon")) v.encima.push("glifos");
      if (q("#root") && q("#root").textContent.includes("Cuenta de la nube")) v.encima.push("nube");
    };
    new MutationObserver(() => {
      if (q("body>.mcl-tapa")) quietos.splice(0).forEach((x) => { if (x.playState === "paused") x.play(); }); // y desde ahí el salto sigue
      mira();
    }).observe(document, { subtree: true, childList: true, characterData: true });
    const foto = () => {
      const l = q("#mc-load"), ella = q("body>.ard"), empieza = (n, que) => Math.min(...n.getAnimations().filter((x) => x.startTime !== null && que(x)).map((x) => x.startTime + (x.transitionProperty ? x.effect.getTiming().delay : 0)));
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
  }, { ms, atasco, NUBE });
  if (dentro) await seedLoggedInDashboard(page, { __seenVersion: vista, accounts: [{ id: "c1", ent: "caixabank", name: "Cuenta sintética", value: 1234.56 }], ...estado,
    settings: { autoPrices: false, theme: "green", lang: "es", globito: true, ...estado.settings } });
  if (candado) await page.addInitScript(() => localStorage.setItem("bio_cred", "1"));
  await page.goto("/", { waitUntil: "commit" }); // sin esperar a `load`, que con el motor retenido no llega
}
const novedades = (page) => page.locator(".wn-panel");
/** Ya no queda nada de la carga: ni la cortina ni ella. */
const posada = (page) => page.waitForFunction(() => window.__n.vuelos.length && !document.querySelector("#mc-load,.mcl-tapa,body>.ard"), null, { timeout: 30_000 });

for (const [como, ms] of [["en el suelo", 1300], ["aún en el aire", 130]]) {
  test(`tras actualizar, con ella ${como}: vuela a su botón y «Novedades» sale cuando se ha posado`, async ({ page }) => {
    await arranca(page, { ms });
    await expect(novedades(page)).toBeVisible({ timeout: 30_000 });
    const v = await enVuelo(page);
    expect(v.vuelos, "vuela: nada le tapa el botón").toEqual([true]);
    expect(v.encima, "con ella en el aire").toEqual([]);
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
  const v = await enVuelo(page);
  expect(v.vuelos).toEqual([true]);
  expect(v.encima, "con ella en el aire").toEqual([]);
});

test("lo que la app deja para un hueco no cae con ella en el aire, y se hace después", async ({ page }) => {
  await arranca(page, { vista: "dev" });
  await posada(page);
  await expect.poll(() => page.evaluate(() => window.__n.glifos), { timeout: 15_000 }).toBe(true);
  const v = await enVuelo(page);
  expect(v.vuelos).toEqual([true]);
  expect(v.encima, "con ella en el aire").toEqual([]);
});

/* En el vídeo aprobado se agacha con la carga aún entera y el fondo se abre cuando despega. En la app se abría a los 130 ms
   de soltarla, aunque ella estuviera acabando el rebote; y con el hilo ocupado, cuando el reloj podía.
   En el tema claro es donde más se nota: la carga es oscura en todos, e Inicio no. */
for (const theme of ["green", "light"]) for (const [como, caso] of [["a punto de aterrizar", { ms: 600 }], ["a medio rebote", { ms: 760 }], ["y el hilo ocupado justo entonces", { atasco: 250 }]]) {
  test(`se agacha sobre la carga, no sobre Inicio, si la suelta ${como} (${theme})`, async ({ page }) => {
    await arranca(page, { vista: "dev", settings: { theme }, ...caso });
    await posada(page);
    const v = await enVuelo(page);
    expect(v.vuelos).toEqual([true]);
    expect(v.abre - v.agacha, "ms de agacharse a que la cortina empieza a abrirse").toBeGreaterThan(100);
    expect(v.toca, "Inicio se puede tocar desde que la suelta").toBe("none");
  });
}

for (const [como, prepara, opciones, vuelos] of [
  ["con «reducir movimiento» en el móvil", (page) => page.emulateMedia({ reducedMotion: "reduce" }), {}, [false]],
  ["con «reducir movimiento» en Ajustes", () => {}, { settings: { reduceMotion: true } }, [false]],
  ["si el motor de la ardilla no llega", (page) => page.route("**/ardilla.js", () => {}), {}, []],
  ["si la ardilla no aterriza nunca", (page) => page.route("**/ardilla.js", (r) => r.fulfill({ contentType: "text/javascript",
    body: "window.mcArdilla={puede:()=>true,vuela:(f)=>{document.body.appendChild(f);return true;},vive:()=>()=>{}};dispatchEvent(new Event('mc-ardilla'));" })), {}, [true]],
]) {
  test(`«Novedades» sale igual ${como}`, async ({ page }) => {
    await prepara(page);
    await arranca(page, opciones);
    await expect(novedades(page)).toBeVisible({ timeout: 30_000 });
    expect((await enVuelo(page)).vuelos).toEqual(vuelos);
    await expect(page.locator("#mc-load"), "y la carga se ha ido").toHaveCount(0);
  });
}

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
  await expect(page.locator(".v4-ob-lockup-badge")).toBeVisible({ timeout: 30_000 });
  await posada(page);
  await page.waitForTimeout(1_000);
  await expect(novedades(page)).toHaveCount(0);
});
