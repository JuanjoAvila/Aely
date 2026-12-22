import { test, expect, devices } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, estadoHeredado } from "../e2e/fixtures.mjs";

/* Pulido de fluidez del iPad (08/12/2026, «en el iPad va como el culo»). Lo que se puede comprobar
   aquí, que NO es lo que se nota en el iPad: WebKit de Windows compone por software y sus ms no
   dicen nada de iOS. Se mira que cada rama de iOS/pantalla ancha esté ENCENDIDA y haga lo suyo:
   gestos en los márgenes, cajón de Ajustes dentro de la columna, asiento con WAAPI, blur del velo
   en reposo, cola de trabajo diferido tras el splash y el respaldo de `overflow-clip-margin`.
   Su espejo en Chromium (todo apagado) es e2e/fluidez-android-intacta.spec.mjs. */

const HOY = "2026-10-14";
const { defaultBrowserType, ...IPAD } = devices["iPad (gen 7)"];
test.use(IPAD);
/* Dos maquetas (22/12/2026): entero, a todo el ancho y Ajustes pegado a la izquierda; en pantalla
   partida de menos de 720 px, la columna de 520 con sus márgenes. */
const MAQUETAS = [["entero", 810], ["pantalla partida", 700]];

async function arranca(page) {
  const b = estadoHeredado(HOY);
  // SIN `page.clock.install`: el reloj falso de Playwright trae su propio requestIdleCallback y
  // taparía justo la rama de Safari que se quiere ver.
  await page.addInitScript(() => {
    window.addEventListener("mc-splash-gone", () => {
      window.__splashT = performance.now();
      try { mcScheduleIdle(() => { window.__idleT = performance.now(); }); } catch (e) {}
    });
  });
  await seedLoggedInDashboard(page, { __seedOnce: true, ...b, obAccounts: b.obAccounts.map((o) => ({ ...o, key: o.id })),
    settings: { lang: "es", autoPrices: false, theme: "green" } });
  await page.goto("/");
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
}

// Dedo sintético (WebKit no tiene CDP): start, un move por frame y end sobre lo que haya en (x0,y0).
const desliza = (page, x0, x1, y) => page.evaluate(([x0, x1, y]) => new Promise((ok) => {
  const tgt = document.elementFromPoint(x0, y) || document.body;
  const ev = (tipo, x, fin) => {
    const e = new Event(tipo, { bubbles: true, cancelable: true });
    const t = { identifier: 1, target: tgt, clientX: x, clientY: y, pageX: x, pageY: y, screenX: x, screenY: y };
    Object.defineProperty(e, "touches", { value: fin ? [] : [t] });
    Object.defineProperty(e, "targetTouches", { value: fin ? [] : [t] });
    Object.defineProperty(e, "changedTouches", { value: [t] });
    tgt.dispatchEvent(e);
  };
  ev("touchstart", x0);
  let i = 0;
  const paso = () => { i++; ev("touchmove", x0 + ((x1 - x0) * i) / 14); if (i < 14) requestAnimationFrame(paso); else { ev("touchend", x1, true); ok(tgt.className); } };
  requestAnimationFrame(paso);
}), [x0, x1, y]);

const activa = (page) => page.evaluate(() => document.querySelector(".botnav-tab.active").getAttribute("data-tour"));

for (const [maqueta, vw] of MAQUETAS) test("iPad " + maqueta + ": ramas de fluidez encendidas y gestos hasta el borde", async ({ page }) => {
  await page.setViewportSize({ width: vw, height: 1080 });
  await arranca(page);
  const ancho = vw >= 720, col = ancho ? 0 : (vw - 520) / 2;

  const base = await page.evaluate(() => ({
    ios: document.documentElement.classList.contains("mc-ios"),
    franjas: [...document.querySelectorAll(".mc-margen")].map((e) => getComputedStyle(e).display),
  }));
  expect(base.ios).toBe(true);
  expect(base.franjas).toEqual(["block", "block"]);

  // Cola sin requestIdleCallback: nada antes de ~1 s tras quitar el splash.
  await expect.poll(() => page.evaluate(() => window.__idleT || 0), { timeout: 10_000 }).toBeGreaterThan(0);
  const espera = await page.evaluate(() => window.__idleT - window.__splashT);
  expect(espera).toBeGreaterThanOrEqual(1000);

  // Junto al borde derecho (en columna, su margen): deslizar a la izquierda cambia de pestaña.
  const tocado = await desliza(page, vw - 20, vw - 260, 500);
  if (!ancho) expect(tocado).toContain("mc-margen");
  await expect.poll(() => activa(page), { timeout: 5_000 }).toBe("gastos");

  // Asiento con WAAPI en el track (en Android es rAF).
  const anims = await page.evaluate(async () => {
    document.querySelector('.botnav-tab[data-tour="inicio"]').click();
    await new Promise((r) => setTimeout(r, 60));
    return document.querySelector(".track").getAnimations().length;
  });
  expect(anims).toBeGreaterThan(0);
  await expect.poll(() => activa(page), { timeout: 5_000 }).toBe("inicio");

  // Borde REAL izquierdo: abre Ajustes.
  await page.waitForTimeout(600);
  await desliza(page, 4, 300, 500);
  await expect(page.locator(".settings-push.aj-cajon.open")).toHaveCount(1, { timeout: 5_000 });

  // Al cerrar, lo visible del cajón nunca sale de su sitio (a lo ancho, se mira a su derecha).
  // `clip-path` también recorta el toque: si en el margen se «toca» el cajón, es que asoma ahí.
  const enMargen = await page.evaluate(async (x) => {
    const d = document.querySelector(".settings-push.aj-cajon");
    d.querySelector(".settings-push-h .back").click();
    let asoma = 0;
    for (let i = 0; i < 6; i++) {
      await new Promise((r) => setTimeout(r, 60));
      const hit = document.elementFromPoint(x, 400);
      if (hit && d.contains(hit)) asoma++;
    }
    return asoma;
  }, ancho ? 560 : col - 30);
  expect(enMargen).toBe(0);

  // Velo del perfil: sin blur mientras funde, con blur en reposo.
  await page.waitForTimeout(600);
  const velo = await page.evaluate(async () => {
    document.querySelector(".v4-avatar").click();
    const v = document.querySelector(".profile-dim-layer");
    const bf = () => getComputedStyle(v).webkitBackdropFilter || getComputedStyle(v).backdropFilter;
    await new Promise((r) => setTimeout(r, 150)); const a = bf();
    await new Promise((r) => setTimeout(r, 750)); const b = bf();
    return [a, b];
  });
  // Durante el retardo WebKit da el valor de partida interpolable (`blur(0px) saturate(1)`): sin desenfoque.
  expect(velo[0]).toMatch(/^(none|blur\(0px\) saturate\(1\))$/);
  expect(velo[1]).toContain("blur");

  // Respaldo de overflow-clip-margin (WebKit no lo tiene).
  const fold = await page.evaluate(() => {
    const f = document.createElement("div"); f.className = "v4-bol-fold aely-fila-fold open";
    const d = document.createElement("div"); f.appendChild(d); document.body.appendChild(f);
    const r = { soporta: CSS.supports("overflow-clip-margin", "3px"), clip: getComputedStyle(d).clipPath };
    f.remove(); return r;
  });
  if (!fold.soporta) expect(fold.clip).toBe("inset(-3px)");
});

// El primer pull de la nube NO puede ir a esa cola (08/12): el splash lo espera, la cola no se abre
// hasta 1,2 s después de quitarlo, y el splash aguantaba hasta que otra lectura de paso llegaba
// antes (2151 ms frente a 1205 en beta, medido en WebKit). Ese pull sale en modo «arranque»
// (11-app-main, fijado en tests/auth-disposal.test.mjs); aquí, que ese modo corre con el splash puesto.
test("iPad: lo que el splash espera no va a la cola diferida", async ({ page }) => {
  await page.addInitScript(() => {
    const prueba = () => {
      if (typeof mcScheduleIdle !== "function") return void setTimeout(prueba, 5);
      mcScheduleIdle(() => { window.__arranqueConSplash = !!document.getElementById("mc-load"); }, 2500, "arranque");
    };
    prueba();
  });
  await arranca(page);
  await expect.poll(() => page.evaluate(() => typeof window.__arranqueConSplash), { timeout: 10_000 }).toBe("boolean");
  expect(await page.evaluate(() => window.__arranqueConSplash)).toBe(true);
});
