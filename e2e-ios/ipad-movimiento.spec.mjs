import { test, expect, devices } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, estadoHeredado } from "../e2e/fixtures.mjs";

/* Movimiento estilo Apple en el iPad (08/12/2026, «que fluya como en Android pero con animaciones
   de Apple, que se note premium»). WebKit de Windows compone por software: aquí NO se mide si va a
   120 Hz, eso solo lo dice su iPad. Se mira que cada animación de iOS vaya por lo que mueve la GPU
   (`transform`, `opacity`, `scale`) con el muelle de `mcMuelle`, y no por maquetado ni repintado
   (`max-height`, `padding`, `top`, `box-shadow`, `border-radius`, `backdrop-filter`). El espejo de
   Android (todo esto apagado) es e2e/fluidez-android-intacta.spec.mjs. */

const HOY = "2026-10-14";
const { defaultBrowserType, ...IPAD } = devices["iPad (gen 7)"];
test.use(IPAD);
/* Dos maquetas (22/12/2026): entero, a todo el ancho y Ajustes pegado a la izquierda; en pantalla
   partida de menos de 720 px, la columna de 520 con sus márgenes. */
const MAQUETAS = [["entero", 810], ["pantalla partida", 700]];

async function arranca(page) {
  const b = estadoHeredado(HOY);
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

// Qué propiedades anima ahora mismo un elemento (transiciones CSS y WAAPI) y con qué curva.
const animando = (page, sel) => page.evaluate((sel) => {
  const el = document.querySelector(sel);
  if (!el) return null;
  return el.getAnimations().filter((a) => a.playState === "running").map((a) => ({
    prop: a.transitionProperty || Object.keys(a.effect.getKeyframes()[0] || {}).filter((k) => !["offset", "easing", "composite", "computedOffset"].includes(k)).join("+"),
    dur: a.effect.getTiming().duration,
    easing: a.effect.getTiming().easing,
  }));
}, sel);
const PINTA = /max-height|padding|^top$|box-shadow|border-.*radius|backdrop-filter/;
const conDuracion = (l) => (l || []).filter((a) => a.dur > 0);

for (const [maqueta, vw] of MAQUETAS) test("iPad " + maqueta + ": el movimiento va por la GPU y con el muelle de Apple", async ({ page }) => {
  await page.setViewportSize({ width: vw, height: 1080 });
  await arranca(page);
  const ancho = vw >= 720, col = ancho ? 0 : (vw - 520) / 2;

  const base = await page.evaluate(() => ({
    ios: document.documentElement.classList.contains("mc-ios"),
    muelle: getComputedStyle(document.documentElement).getPropertyValue("--mc-muelle").trim(),
    linearOk: CSS.supports("transition-timing-function", "linear(0, 1)"),
  }));
  expect(base.ios).toBe(true);
  expect(base.muelle).toMatch(base.linearOk ? /^linear\(/ : /^cubic-bezier\(/);

  // Respuesta al toque: un toque largo en una pestaña la encoge con `scale` (no con `transform`).
  const toque = await page.evaluate(async () => {
    const tab = document.querySelector('.botnav-tab[data-tour="plan"]');
    const r = tab.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const ev = (tipo, fin) => {
      const e = new Event(tipo, { bubbles: true, cancelable: true });
      const t = { identifier: 2, target: tab, clientX: x, clientY: y };
      Object.defineProperty(e, "touches", { value: fin ? [] : [t] });
      Object.defineProperty(e, "changedTouches", { value: [t] });
      tab.dispatchEvent(e);
    };
    ev("touchstart");
    await new Promise((ok) => setTimeout(ok, 160));
    const dentro = tab.getAnimations().map((a) => Object.keys(a.effect.getKeyframes()[1] || {}).includes("scale") && String(a.effect.getKeyframes()[1].scale));
    ev("touchend", true);
    const vuelta = tab.getAnimations().length;
    return { dentro, vuelta };
  });
  expect(toque.dentro).toContain("0.97");
  expect(toque.vuelta).toBeGreaterThan(0);

  // Junto al borde derecho (en columna, su margen): deslizar a la izquierda cambia de pestaña, y el asiento del carrusel es el muelle.
  const tocado = await desliza(page, vw - 20, vw - 260, 500);
  if (!ancho) expect(tocado).toContain("mc-margen");
  await expect.poll(() => page.evaluate(() => document.querySelector(".botnav-tab.active").getAttribute("data-tour")), { timeout: 5_000 }).toBe("gastos");
  const asiento = await page.evaluate(async () => {
    document.querySelector('.botnav-tab[data-tour="inicio"]').click();
    await new Promise((r) => setTimeout(r, 60));
    return document.querySelector(".track").getAnimations().map((a) => a.effect.getTiming().easing);
  });
  expect(asiento.length).toBe(1);
  if (base.linearOk) expect(asiento[0]).toMatch(/^linear\(/);
  await expect.poll(() => page.evaluate(() => document.querySelector(".track").getAnimations().length), { timeout: 5_000 }).toBe(0);

  // La barra se esconde con transform + opacity, nunca con max-height/padding/top.
  const barra = await page.evaluate(async () => {
    const nav = document.querySelector(".botnav");
    const host = document.querySelector(".app-shell");
    if (!host.classList.contains("scroll-host-on")) return { saltado: "sin scroll-host" };
    nav.classList.add("botnav-hidden");
    await new Promise((r) => setTimeout(r, 80));
    const props = [nav, nav.querySelector(".botnav-fab")].filter(Boolean)
      .flatMap((el) => el.getAnimations().filter((a) => a.effect.getTiming().duration > 0).map((a) => a.transitionProperty));
    const op = getComputedStyle(nav).opacity;
    nav.classList.remove("botnav-hidden");
    return { props, op };
  });
  expect(barra.saltado).toBeUndefined();
  expect(barra.props).toEqual(expect.arrayContaining(["transform", "opacity"]));
  expect(barra.props.filter((p) => PINTA.test(p))).toEqual([]);

  // Ajustes desde el borde REAL de la pantalla (en columna, fuera de ella): abre, no cruza el margen y
  // al cerrar no anima la sombra.
  await desliza(page, 4, 300, 500);
  await expect(page.locator(".settings-push.aj-cajon.open")).toHaveCount(1, { timeout: 5_000 });
  await expect.poll(() => page.evaluate(() => document.querySelector(".settings-push.aj-cajon").getAnimations().length), { timeout: 5_000 }).toBe(0);
  const dentro = await page.evaluate(() => document.querySelector(".settings-push.aj-cajon").getBoundingClientRect().left);
  expect(dentro).toBeGreaterThanOrEqual(col - 1);
  await page.locator(".settings-push.aj-cajon .settings-push-h .back").first().click();
  await page.waitForTimeout(90);
  const cierre = conDuracion(await animando(page, ".settings-push.aj-cajon"));
  expect(cierre.map((a) => a.prop)).toContain("transform");
  expect(cierre.filter((a) => PINTA.test(a.prop))).toEqual([]);
  // Mientras sale, lo que asoma por la izquierda de la columna está recortado (clip-path). A lo ancho no
  // hay margen que tapar y recortar solo repinta.
  const recorte = await page.evaluate(() => {
    const d = document.querySelector(".settings-push.aj-cajon");
    const r = d.getBoundingClientRect(), cp = getComputedStyle(d).clipPath;
    return { left: r.left, cp };
  });
  if (ancho) expect(recorte.cp).toBe("none");
  else expect(recorte.cp).toMatch(/inset/);
  await expect(page.locator(".settings-push.aj-cajon.open")).toHaveCount(0);

  // Perfil: crece desde el avatar con el muelle y ni al abrir ni al cerrar interpola el radio.
  await page.waitForTimeout(500);
  await page.locator(".v4-avatar").first().tap();
  // Abre tras dos rAF (re-ancla al avatar): se espera a pillar la transición en vuelo.
  let abre = [];
  await expect.poll(async () => (abre = conDuracion(await animando(page, ".profile-pull"))).length, { timeout: 3_000, intervals: [16] }).toBeGreaterThan(0);
  expect(abre.map((a) => a.prop)).toContain("transform");
  expect(abre.filter((a) => PINTA.test(a.prop))).toEqual([]);
  if (base.linearOk) expect(abre.find((a) => a.prop === "transform").easing).toMatch(/^linear\(/);
  await expect(page.locator(".profile-pull.open")).toHaveCount(1, { timeout: 5_000 });
  await page.waitForTimeout(600);
  await page.locator(".profile-pull .profile-pull-h .back").first().click();
  await page.waitForTimeout(60);
  const cierraP = conDuracion(await animando(page, ".profile-pull"));
  expect(cierraP.map((a) => a.prop)).toContain("transform");
  expect(cierraP.filter((a) => PINTA.test(a.prop))).toEqual([]);
});

/* iPhone (08/12/2026): el cajón ocupa la pantalla entera y no hay recorte que tape nada, así que con
   la sombra puesta hasta el final del cierre su franja asomaba ~100 ms por el borde izquierdo en la
   cola del muelle, con el panel ya fuera. En el iPhone se va al EMPEZAR el cierre, cuando cae fuera
   de la pantalla; en el iPad se queda (arriba), que allí se ve en el margen y el recorte tapa la cola. */
test.describe("iPhone", () => {
  const { defaultBrowserType: _motor, ...IPHONE } = devices["iPhone 14"];
  test.use(IPHONE);
  test("iPhone: al cerrar Ajustes la sombra se va al empezar y no asoma por la izquierda", async ({ page }) => {
    await arranca(page);
    await desliza(page, 4, 300, 200);
    const cajon = page.locator(".settings-push.aj-cajon");
    await expect(page.locator(".settings-push.aj-cajon.open")).toHaveCount(1, { timeout: 5_000 });
    await expect.poll(() => cajon.evaluate((d) => d.getAnimations().length), { timeout: 5_000 }).toBe(0);
    expect(await cajon.evaluate((d) => getComputedStyle(d).boxShadow)).not.toBe("none");
    await page.locator(".settings-push.aj-cajon .settings-push-h .back").first().click();
    await page.waitForTimeout(60);
    const sale = await cajon.evaluate((d) => ({
      sombra: getComputedStyle(d).boxShadow,
      moviendo: d.getAnimations().some((a) => a.transitionProperty === "transform" && a.playState === "running"),
    }));
    expect(sale.moviendo).toBe(true);
    expect(sale.sombra).toBe("none");
    await expect(page.locator(".settings-push.aj-cajon.open")).toHaveCount(0);
  });
});
