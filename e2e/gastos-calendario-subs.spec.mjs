import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosRoot, gastosCifra, gastosEstado, gastosSeccion } from "./fixtures.mjs";
import { dedo, GESTOS } from "./helpers/dedo.mjs";

/* EL CALENDARIO DE SUSCRIPCIONES (Gastos › Suscripciones, 23/12/2026). Lo que cambia dinero: qué suma el mes, qué va
   dentro de un recibo sin sumar, y que cada respuesta de las fichas guarde lo que dice y se pueda deshacer. Cada prueba
   abre la pantalla y mira el DOM y lo guardado. Reloj de las fixtures: 26/9/2026. */

test.beforeEach(async ({ page }) => { await installFixtureClock(page); });
test.use({ viewport: { width: 412, height: 915 }, hasTouch: true });

const cargo = (id, ymd, amount, merchant, category) =>
  ({ id, date: ymd + "T12:00:00Z", amount, category, merchant, source: "ob", ent: "trade_republic" });
const serie = (id, merchant, dias, amount, category) => dias.map((d, i) => cargo(id + i, d, amount, merchant, category));
const meses = (dia, ...ms) => ms.map((m) => `2026-0${m}-${dia}`);
const SET = 2026 * 12 + 8, NADA = { id: "q0", preg: "mov", en: 1 };   // el Móvil, contestado con «No, ninguna»
const base = {
  budget: 1000,
  settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["trade_republic"] },
  accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "ambos", spendFrom: true }],
  fixed: [
    { id: "mov", name: "Móvil", amount: 25, freq: "mes", day: 28, account: "trade_republic", category: "telefonia" },
    { id: "luz", name: "Luz", amount: 60, freq: "mes", day: 11, account: "trade_republic", category: "luz" },
    { id: "sp", name: "Spotify", amount: 10.99, freq: "mes", day: 30, account: "trade_republic", category: "suscripciones" },
  ],
  subsDentro: [{ id: "d1", nombre: "Vídeo", category: "suscripciones", recibo: "mov", desde: SET - 3 }],
  expenses: [].concat(
    serie("nf", "Netflix", meses("14", 6, 7, 8, 9), 12.99, "suscripciones"),
    serie("ic", "iCloud", meses("28", 5, 6, 7, 8), 2.99, "suscripciones"),
    serie("cl", "Taller Barro", meses("29", 6, 7, 8), 30, "otros")),
};

async function abre(page, overrides = {}) {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await seedLoggedInDashboard(page, { ...base, ...overrides });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosCifra(page)).toBeVisible();
  await gastosSeccion(page, "subs");
  return errores;
}
const panel = (page) => gastosRoot(page).locator('[data-gx-secc="subs"]');
const cal = (page) => panel(page).getByTestId("sub-cal");
const listo = (page) => expect(panel(page).locator('[data-cal][data-listo="1"]')).toBeVisible();
const lista = (page) => panel(page).getByTestId("sub-lista");
const filas = (page) => lista(page).getByTestId("sub-fila");
const fila = (page, nombre) => filas(page).filter({ hasText: nombre });
const nombres = (page) => filas(page).locator(".cs-nm");
const ficha = (page) => page.locator('[data-sheet="sub-ficha"]');
const accion = (page, k) => ficha(page).locator(`[data-sub-accion="${k}"]`);
const aviso = (page) => page.getByTestId("sub-aviso");
const globo = (page) => gastosRoot(page).getByTestId("gastos-subs-globo");
const guardado = (page) => page.evaluate(() => mcLoadRaw(mcStateKey()));
const flecha = (page, nombre) => cal(page).getByRole("button", { name: nombre }).click();
const pregunta = (page) => panel(page).getByTestId("sub-pregunta");
const nueva = (page) => page.locator('[data-sheet="sub-nueva"]');
const marca = (page, ...n) => n.reduce((p, x) => p.then(() => nueva(page).getByRole("button", { name: x, exact: true }).click()), Promise.resolve());
/** Las incluidas que hay guardadas, sin las respuestas. */
const incluidas = async (page) => ((await guardado(page)).subsDentro || []).filter((d) => d.nombre).map((d) => [d.nombre, d.recibo || null]);
const accion2 = (page, k) => nueva(page).locator(`[data-sub-accion="${k}"]`);
const contestadas = async (page) => ((await guardado(page)).subsDentro || []).filter((d) => d.preg).map((d) => d.preg);
const deshaz = (page) => aviso(page).getByRole("button", { name: "Deshacer" }).click();
/** Abre la ficha de una y espera a que esté quieta: la hoja sube con animación. */
async function abreFicha(page, nombre) {
  await fila(page, nombre).click();
  await expect(ficha(page).locator("h1")).toHaveText(nombre);
}

test("el mes en curso suma lo que queda por pagar; lo que va en un recibo sale sin importe y sin sumar", async ({ page }) => {
  const errores = await abre(page);
  await listo(page);
  // iCloud 2,99 + Taller 30 + Spotify 10,99. Ni Netflix (ya pagada) ni el Vídeo del móvil.
  await expect(gastosCifra(page)).toHaveText("43,98 €");
  await expect(gastosEstado(page)).toContainText("por pagar en septiembre");
  await expect(lista(page).locator("h2")).toHaveText("Próximas");
  // Primero la que pide respuesta; las demás, por su día.
  await expect(nombres(page)).toHaveText(["Taller Barro", "iCloud", "Vídeo", "Spotify"]);
  await expect(fila(page, "Vídeo")).toContainText("va con Móvil");
  await expect(fila(page, "Vídeo")).not.toContainText("€");
  await expect(fila(page, "Taller Barro")).toContainText("Por revisar");
  await expect(globo(page)).toHaveText("1");
  await expect(cal(page).locator("[data-d]")).toHaveCount(4);   // 14, 28, 29 y 30
  expect(errores).toEqual([]);
});

test("un cobro que no es el precio del recibo sale aparte y el recibo sigue por pagar, como en Plan", async ({ page }) => {
  const errores = await abre(page, {
    fixed: [{ id: "nf", name: "Netflix", amount: 13.49, freq: "mes", day: 20, account: "trade_republic", category: "suscripciones" }],
    subsDentro: [NADA],
    expenses: [].concat(serie("nf", "Netflix", meses("20", 6, 7), 12.99, "suscripciones"),
      cargo("nf8", "2026-08-20", 13.49, "Netflix", "suscripciones"), cargo("nf9", "2026-09-20", 13.99, "Netflix", "suscripciones")),
  });
  await listo(page);
  await expect(gastosCifra(page)).toHaveText("13,49 €");
  await expect(gastosEstado(page)).toContainText("por pagar en septiembre");
  await expect(filas(page)).toHaveCount(2);
  const aparte = filas(page).filter({ hasText: "13,99" }), recibo = filas(page).filter({ hasText: "13,49" });
  await expect(aparte).toContainText("cargo aparte");
  await expect(aparte).not.toContainText("pagada");
  await expect(recibo).toHaveCount(1);
  await expect(recibo).not.toContainText("pagada");
  const plan = await page.evaluate(() => planChargesMonth(mcLoadRaw(mcStateKey()), 9, 2026, 26).pendingBills.filter((b) => String(b.id).startsWith("fixed_")).map((b) => b.amount));
  expect(plan).toEqual([13.49]);
  expect(errores).toEqual([]);
});

test("las flechas pasan de mes: el pasado dice lo pagado y el que viene lo que toca", async ({ page }) => {
  const errores = await abre(page);
  await listo(page);
  await flecha(page, "Mes anterior");
  await expect(lista(page).locator("h2")).toHaveText("Agosto");
  await expect(gastosCifra(page)).toHaveText("45,98 €");
  await expect(gastosEstado(page)).toContainText("pagado en agosto");
  await expect(fila(page, "Netflix")).toContainText("✓ pagada");
  await flecha(page, "Mes siguiente");
  await expect(lista(page).locator("h2")).toHaveText("Próximas");
  await flecha(page, "Mes siguiente");
  await expect(lista(page).locator("h2")).toHaveText("Octubre");
  await expect(gastosCifra(page)).toHaveText("56,97 €");
  await expect(gastosEstado(page)).toContainText("por pagar en octubre");
  expect(errores).toEqual([]);
});

test("varios toques seguidos en la flecha llevan al mes que toca y la cifra es la de ese mes", async ({ page }) => {
  await abre(page);
  await listo(page);
  const f = await cal(page).getByRole("button", { name: "Mes siguiente" }).elementHandle();
  for (let i = 0; i < 4; i++) { await f.evaluate((e) => e.click()); await page.waitForTimeout(90); }
  await expect(lista(page).locator("h2")).toHaveText("Enero");
  await expect(gastosEstado(page)).toContainText("por pagar en enero");
  await expect(gastosCifra(page)).toHaveText("56,97 €");
});

/** Arrastra de verdad por encima del calendario: `dx` negativo pasa al mes siguiente. */
async function arrastra(page, dx, alto = 0.6, pasos = 12) {
  const c = await cal(page).boundingBox(), y = c.y + c.height * alto, x = c.x + (dx < 0 ? c.width * 0.85 : c.width * 0.2);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let i = 1; i <= pasos; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + (dx * i) / pasos, y }] });
    await page.waitForTimeout(16);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

test("con el dedo se pasa la hoja y no se cambia de pestaña; un gesto corto la devuelve", async ({ page }) => {
  await abre(page);
  await listo(page);
  await arrastra(page, -260);
  await expect(lista(page).locator("h2")).toHaveText("Octubre");
  await expect(gastosCifra(page)).toHaveText("56,97 €");
  await expect(page.locator(".botnav-tab.active")).toHaveAttribute("data-tour", "gastos");
  await arrastra(page, 260);
  await expect(lista(page).locator("h2")).toHaveText("Próximas");
  await arrastra(page, -24);
  await page.waitForTimeout(700);
  await expect(lista(page).locator("h2")).toHaveText("Próximas");
  await expect(gastosCifra(page)).toHaveText("43,98 €");
  await expect(page.locator(".botnav-tab.active")).toHaveAttribute("data-tour", "gastos");
});

/* AL SOLTAR LA HOJA (28/12/2026). Seguía a ritmo fijo: de 22 a 8 px por fotograma de golpe, o del revés de uno al siguiente, y se
   paraba en seco. Se mira lo que se pinta (`p`, en meses) en px de dedo, con el reloj de mentira de `helpers/dedo.mjs`. */
async function sonda(page) {
  await page.route("**/calendario-subs.js*", async (r) => {
    let js = await (await r.fetch({ maxRetries: 3 })).text();
    for (const [de, a] of [["motor.pinta(avance(x0),pos.seg,pos.seg+1)", "(window.__p=pos.seg+avance(x0),motor.pinta(avance(x0),pos.seg,pos.seg+1))"], ["pos.k=k; pos.seg=null;", "window.__p=k; pos.k=k; pos.seg=null;"]]) {
      expect(js.split(de).length, "la prueba no encuentra: " + de).toBe(2); js = js.replace(de, a);
    }
    await r.fulfill({ contentType: "text/javascript; charset=utf-8", body: js });
  });
}
async function suelta(page, gesto, toca = null) {
  // Con la hoja ya montada (se monta en reposo) y la sección quieta: antes de eso el dedo puede caer fuera.
  await cal(page).locator("canvas:not([class])").waitFor({ state: "attached", timeout: 15_000 });
  await page.waitForTimeout(700);
  const c = await cal(page).boundingBox(), sentido = Math.sign(gesto.pasos[0]);
  await page.evaluate(([k, toca]) => {
    const px = document.querySelector('[data-testid="sub-cal"] canvas').getBoundingClientRect().width * 0.92; let n = 0;
    window.__p = k; window.__asoma = 0;
    // La hoja enrollada, ya detrás del taco: lo que sobresale por los lados, en px (20 cuando se quedaba asomando).
    const manda = WebGLRenderingContext.prototype.bufferSubData, W = px / 0.92;
    WebGLRenderingContext.prototype.bufferSubData = function (a, b, v) {
      const f = window.__p - Math.floor(window.__p);
      if (f > 0.975) for (let i = 0; i < 57 * 12; i += 6) { const x = W / 2 + (v[i] - W / 2) / (1 - v[i + 2] / 1500); window.__asoma = Math.max(window.__asoma, -x, x - W); window.__detras = 1; }
      return manda.apply(this, arguments);
    };
    window.__hoja = () => { if (toca && n++ === toca.en) { window.__alTocar = window.__p; document.querySelector(`[data-testid="sub-cal"] [data-d="${toca.dia}"]`).click(); } return (k - window.__p) * px; };
  }, [SET, toca]);
  const r = await dedo(page, { mira: '[data-testid="sub-cal"]', eje: "sonda", sonda: "__hoja", dedoEje: "x", puntero: true, sinHuella: true,
    x0: c.x + c.width * (sentido < 0 ? 0.88 : 0.12), y0: c.y + c.height * 0.6, ...gesto });
  const paso = r.x.slice(1).map((v, i) => (v - r.x[i]) * sentido), k0 = r.sueltas[0], tras = paso.slice(k0); while (tras.length && Math.abs(tras.at(-1)) < 0.005) tras.pop();
  const lee = `dedo a ${paso[k0 - 1].toFixed(1)} y al soltar ${tras.map((v) => v.toFixed(1)).join(" ")}`;
  const cambio = Math.max(...tras.map((v, i) => Math.abs(v - (i ? tras[i - 1] : paso[k0 - 1])))) / Math.max(...paso.map(Math.abs));
  return { x: r.x, k0, tras, lee, cambio };
}
const alReves = (g) => ({ pasos: g.pasos.map((v) => -v), resto: -g.resto });
test.describe("al soltar la hoja", () => {
  // Sin service worker: sirve él el fichero y la sonda no llega a ponerse.
  test.use({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 3.5, serviceWorkers: "block" });
  for (const [n, g] of [["al mes siguiente", alReves(GESTOS["rápido"])], ["al mes anterior", GESTOS["rápido"]]]) test(`${n}: sigue a la velocidad del dedo y frena hasta posarse (de 22 a 8 px de golpe)`, async ({ page }) => {
    await sonda(page); const errores = await abre(page); await listo(page);
    const r = await suelta(page, g);
    expect(Math.abs(r.x.at(-1)), "pasa un mes: " + r.lee).toBeGreaterThan(300);
    expect(r.cambio, r.lee).toBeLessThan(0.2);
    expect(Math.min(...r.tras), "no vuelve atrás: " + r.lee).toBeGreaterThan(-0.01);
    expect(r.tras.at(-1), "el último paso, menos de medio px: " + r.lee).toBeLessThan(0.5);
    // Hacia atrás, la hoja sale de detrás del taco y no siempre se pinta un cuadro tan al principio.
    if (n === "al mes siguiente") expect(await page.evaluate(() => window.__detras), "se ha pintado detrás del taco").toBe(1);
    expect(await page.evaluate(() => Math.round(window.__asoma)), "detrás del taco no asoma por los lados").toBe(0);
    expect(errores).toEqual([]);
  });
  test("si vuelve a su sitio, da la vuelta poco a poco y no se para en seco (7 px por fotograma del revés, de golpe)", async ({ page }) => {
    await sonda(page); await abre(page); await listo(page);
    const r = await suelta(page, alReves(GESTOS.lento));
    expect(Math.abs(r.x.at(-1)), "vuelve: " + r.lee).toBeLessThan(0.01);
    expect(r.cambio, r.lee).toBeLessThan(0.45);
    expect(Math.abs(r.tras.at(-1)), "el último paso, menos de medio px: " + r.lee).toBeLessThan(0.5);
  });
  test("mientras vuelve a su sitio, tocar un día lo enseña y no se pierde al posarse", async ({ page }) => {
    await sonda(page); await abre(page); await listo(page);
    const g = alReves(GESTOS.lento), r = await suelta(page, g, { dia: 14, en: g.pasos.length + 22 });
    expect(await page.evaluate(() => window.__alTocar), "se toca con la hoja en el aire: " + r.lee).toBeGreaterThan(SET);
    await expect(lista(page).locator("h2")).toHaveText("Lunes 14 de septiembre");
    await expect(nombres(page)).toHaveText(["Netflix"]);
  });
});

/* CON LA FLECHA (29/12/2026): arrancaba y se posaba al mismo ritmo, y acababa a casi 2 px por fotograma para pararse en seco. */
async function pulsa(page, toques) {
  await cal(page).locator("canvas:not([class])").waitFor({ state: "attached", timeout: 15_000 });
  await page.waitForTimeout(700);
  const c = await cal(page).boundingBox();
  await page.evaluate(([k, toques]) => {
    const px = document.querySelector('[data-testid="sub-cal"] canvas').getBoundingClientRect().width * 0.92; let n = 0;
    window.__p = k;
    window.__hoja = () => { const f = toques[n++]; if (f) document.querySelector(`[data-testid="sub-cal"] [data-f="${f}"]`).click(); return (window.__p - k) * px; };
  }, [SET, toques]);
  // El dedo de mentira solo pone su reloj: no se mueve.
  const r = await dedo(page, { mira: '[data-testid="sub-cal"]', eje: "sonda", sonda: "__hoja", dedoEje: "x", puntero: true, sinHuella: true,
    x0: c.x + c.width / 2, y0: c.y + c.height * 0.6, pasos: [0], tras: 220 });
  const paso = r.x.slice(1).map((v, i) => v - r.x[i]), mueve = paso.map((v, i) => (Math.abs(v) > 0.005 ? i : -1)).filter((i) => i >= 0);
  const tras = paso.slice(mueve[0], mueve.at(-1) + 1), cambios = tras.slice(1).map((v, i) => Math.abs(v - tras[i]));
  return { fin: r.x.at(-1), tras, lee: `${tras.length} fotogramas: ${tras.map((v) => v.toFixed(1)).join(" ")}`, cambio: Math.max(...cambios) / Math.max(...tras.map(Math.abs)) };
}
test.describe("con la flecha", () => {
  test.use({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 3.5, serviceWorkers: "block" });
  for (const [n, toques, mes] of [["al mes siguiente", { 2: 1 }, 1], ["al mes anterior", { 2: -1 }, -1], ["dos meses seguidos", { 2: 1, 14: 1 }, 2]]) test(`${n}: la hoja frena hasta posarse`, async ({ page }) => {
    await sonda(page); const errores = await abre(page); await listo(page);
    const r = await pulsa(page, toques), sentido = Math.sign(mes);
    expect(Math.round(r.fin / 340), "llega a su mes: " + r.lee).toBe(mes);
    expect(Math.min(...r.tras.map((v) => v * sentido)), "no vuelve atrás: " + r.lee).toBeGreaterThan(-0.01);
    expect(Math.abs(r.tras.at(-1)), "el último paso, menos de medio px: " + r.lee).toBeLessThan(0.5);
    expect(errores).toEqual([]);
  });
  test("si se vuelve a medio camino, la hoja da la vuelta poco a poco", async ({ page }) => {
    await sonda(page); await abre(page); await listo(page);
    const r = await pulsa(page, { 2: 1, 30: -1 });
    expect(Math.abs(r.fin), "vuelve: " + r.lee).toBeLessThan(0.01);
    expect(r.cambio, "de un fotograma al siguiente era 2: " + r.lee).toBeLessThan(0.6);
    expect(Math.abs(r.tras.at(-1)), "el último paso, menos de medio px: " + r.lee).toBeLessThan(0.5);
    await expect(lista(page).locator("h2")).toHaveText("Próximas");
  });
});

for (const reducedMotion of ["no-preference", "reduce"]) test.describe(`con un día elegido (${reducedMotion})`, () => {
  test.use({ reducedMotion });
  test("un gesto tan corto que la hoja no se mueve quita el día y también su lista", async ({ page }) => {
    await abre(page); await listo(page);
    const h2 = lista(page).locator("h2"), dia = cal(page).locator('[data-d="14"]');
    for (const dx of [-20, 20]) {
      await dia.click(); await expect(h2).toHaveText("Lunes 14 de septiembre");
      await page.waitForTimeout(300); await arrastra(page, dx, 0.6, 1);
      await expect(h2).toHaveText("Próximas"); await expect(dia).toHaveAttribute("aria-pressed", "false");
    }
  });
});

/* LA VIBRACIÓN (26/12/2026, «en la zona de subscripciones no está la vibración»). El motor es un doble que apunta cada llamada:
   `sec` es el toque de cambiar de sección y `borde`, el de llegar arriba o abajo del todo; se distinguen por lo que duran. */
async function espia(page) {
  await page.addInitScript(() => {
    window.__vib = [];
    window.Capacitor = { Plugins: { AelyHaptics: { edge(p) { if (!p.cycle) window.__vib.push(p.durationMs); return Promise.resolve({}); } } } };
  });
}
const vibra = (page) => page.evaluate(() => {
  const v = mcHapticTune(), n = (ms, a) => window.__vib.filter((d) => d === mcFeltMs(ms, a)).length;
  return { sec: n(v.segMs, v.segAmp), borde: n(v.edgeMs, v.edgeAmp), total: window.__vib.length };
});
/** Lo que vibra al hacer algo, contado cuando ya está todo quieto. */
async function alHacer(page, fn) {
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.__vib.length = 0; });
  await fn();
  await page.waitForTimeout(1300);
  return vibra(page);
}
const UNO = { sec: 1, borde: 0, total: 1 }, BORDE = { sec: 0, borde: 1, total: 1 }, CERO = { sec: 0, borde: 0, total: 0 };
const pagina = (page) => page.locator(".page.page-scroll-host");
const bajaDelTodo = (page, falta) => pagina(page).evaluate((e, f) => { e.scrollTop = e.scrollHeight - e.clientHeight - f; }, falta);
/** Arrastra el dedo de arriba abajo (dy > 0) o al revés, empezando encima del calendario. */
async function arrastraAlto(page, dy) {
  const c = await cal(page).boundingBox(), x = c.x + c.width / 2, y = c.y + c.height - 30;
  expect(await page.evaluate(([a, b]) => !!document.elementFromPoint(a, b).closest(".cs-cal"), [x, y]), "el dedo empieza en el calendario").toBe(true);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let i = 1; i <= 15; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y + (dy * i) / 15 }] });
    await page.waitForTimeout(16);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

test("vibra una vez por mes, con la flecha y con el dedo, y nada si la hoja vuelve a su sitio", async ({ page }) => {
  await espia(page);
  const errores = await abre(page);
  await listo(page);
  expect.soft(await alHacer(page, () => flecha(page, "Mes siguiente")), "flecha").toEqual(UNO);
  expect.soft(await alHacer(page, () => arrastra(page, 260)), "dedo").toEqual(UNO);
  await expect(lista(page).locator("h2")).toHaveText("Próximas");
  expect.soft(await alHacer(page, () => arrastra(page, -24)), "vuelve a su sitio").toEqual(CERO);
  const f = await cal(page).getByRole("button", { name: "Mes siguiente" }).elementHandle();
  expect.soft(await alHacer(page, async () => { for (let i = 0; i < 3; i++) { await f.evaluate((e) => e.click()); await page.waitForTimeout(220); } }), "tres meses seguidos").toEqual({ sec: 3, borde: 0, total: 3 });
  await expect(lista(page).locator("h2")).toHaveText("Diciembre");
  expect(errores).toEqual([]);
});

test("vibra una vez al tocar un día y al elegir en las pastillas; abrir, cerrar y Deshacer no vibran", async ({ page }) => {
  await espia(page);
  const errores = await abre(page, { subsDentro: [] });
  await listo(page);
  expect.soft(await alHacer(page, () => cal(page).locator('[data-d="28"]').click()), "un día").toEqual(UNO);
  expect.soft(await alHacer(page, () => cal(page).locator('[data-d="28"]').click()), "soltarlo").toEqual(UNO);
  expect.soft(await alHacer(page, () => pregunta(page).click()), "abrir la hoja").toEqual(CERO);
  expect.soft(await alHacer(page, () => marca(page, "Netflix")), "marcar").toEqual(UNO);
  expect.soft(await alHacer(page, () => marca(page, "Netflix")), "desmarcar").toEqual(UNO);
  expect.soft(await alHacer(page, () => accion2(page, "mas").click()), "«Más» no elige nada").toEqual(CERO);
  await marca(page, "Filmin");
  // Como «Añadir» en Recibos.
  expect.soft(await alHacer(page, () => accion2(page, "guardar").click()), "guardar").toEqual(UNO);
  await expect(fila(page, "Filmin")).toHaveCount(1);
  expect.soft(await alHacer(page, () => deshaz(page)), "deshacer").toEqual(CERO);
  expect.soft(await alHacer(page, () => abreFicha(page, "iCloud")), "abrir la ficha").toEqual(CERO);
  await ficha(page).locator(".cs-mas").click();
  expect.soft(await alHacer(page, () => ficha(page).locator("[data-sitios] .cs-pill").first().click()), "dónde va").toEqual(UNO);
  await expect(ficha(page)).toHaveCount(0);
  expect(errores).toEqual([]);
});

test.describe("el toque del borde empezando en el calendario", () => {
  test.use({ viewport: { width: 412, height: 800 } });
  test("vibra al llegar abajo y al tirar estando ya abajo; pasar la hoja de lado, no", async ({ page }) => {
    test.setTimeout(120_000);
    await espia(page);
    await abre(page);
    await listo(page);
    await bajaDelTodo(page, 60);
    expect.soft(await alHacer(page, () => arrastraAlto(page, -150)), "llegar abajo").toEqual(BORDE);
    expect(await pagina(page).evaluate((e) => e.scrollHeight - e.clientHeight - e.scrollTop), "ha llegado").toBeLessThanOrEqual(1);
    expect.soft(await alHacer(page, () => arrastraAlto(page, -150)), "tirar estando ya abajo").toEqual(BORDE);
    // De octubre a septiembre la lista se acorta y la página baja sola a su final nuevo: tampoco es llegar al borde.
    for (const dx of [-260, -260, 260, 260, 260, -260]) {
      await bajaDelTodo(page, 0);
      expect.soft(await alHacer(page, () => arrastra(page, dx, 0.9)), "de lado " + dx).toEqual(UNO);
    }
  });
  // Con el día elegido la lista es más corta y la página se queda al final sola: sonaban los dos toques.
  test("tocar un día cerca del final vibra una vez aunque la lista se acorte", async ({ page }) => {
    test.setTimeout(120_000);
    await espia(page);
    await abre(page);
    await listo(page);
    const dia = cal(page).locator("[data-d]").last();
    // Sin el arreglo falla uno de cada dos o tres toques: por eso son ocho.
    for (let n = 1; n <= 8; n++) {
      await bajaDelTodo(page, 40);
      await page.waitForTimeout(600);
      // Por coordenadas: `tap()` del localizador recoloca la página y el caso no se da.
      const r = await dia.boundingBox();
      expect.soft(await alHacer(page, () => page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2)), "toque " + n).toEqual(UNO);
      await alHacer(page, () => dia.evaluate((e) => e.click()));
    }
  });
});

test("con «Reducir animaciones» puesto, Suscripciones no vibra", async ({ page }) => {
  await espia(page);
  await abre(page);
  await listo(page);
  expect(await alHacer(page, () => flecha(page, "Mes siguiente")), "sin el ajuste, sí").toEqual(UNO);
  await page.evaluate(() => document.documentElement.classList.add("reduce-motion"));
  const nada = await alHacer(page, async () => {
    await flecha(page, "Mes anterior");
    await cal(page).locator('[data-d="28"]').click();
    await abreFicha(page, "iCloud");
    await ficha(page).locator(".cs-mas").click();
    await ficha(page).locator("[data-sitios] .cs-pill").first().click();
    await expect(ficha(page)).toHaveCount(0);
    await bajaDelTodo(page, 60);
    await arrastraAlto(page, -150);
  });
  expect(nada).toEqual(CERO);
});

test("tocar un día enseña lo de ese día, y tocarlo otra vez vuelve al mes", async ({ page }) => {
  await abre(page);
  await listo(page);
  const d28 = cal(page).locator('[data-d="28"]');
  await expect(d28).toHaveAttribute("aria-label", /28 de septiembre: .*iCloud 2,99/);
  await d28.click();
  await expect(lista(page).locator("h2")).toHaveText(/^Lunes,? 28 de septiembre$/);
  await expect(nombres(page)).toHaveCount(2);
  await d28.click();
  await expect(lista(page).locator("h2")).toHaveText("Próximas");
});

test("la «i» abre qué significa cada marca; atrás la cierra sin salir de Suscripciones", async ({ page }) => {
  await abre(page);
  await gastosRoot(page).getByTestId("subs-info").click();
  const hoja = page.locator('[data-sheet="sub-info"]');
  await expect(hoja.locator("h1")).toBeFocused();
  await expect(hoja.locator(".cs-clave")).toHaveText([/Hoy$/, /Pagada$/, /Por revisar$/, /Viene en un recibo$/]);
  await page.goBack();
  await expect(hoja).toHaveCount(0);
  await expect(gastosRoot(page)).toHaveAttribute("data-secc", "subs");
});

for (const [k, tipo, avisa] of [["sub", "sub", "Taller Barro, en Suscripciones"], ["recibos", "recibo", "Taller Barro, en Recibos"]]) {
  test(`¿Qué es?: «${k}» la apunta en Recibos con lo que cobra, y Deshacer la devuelve`, async ({ page }) => {
    await abre(page);
    await abreFicha(page, "Taller Barro");
    await expect(ficha(page).locator(".cs-hist b")).toHaveText(["30,00 €", "30,00 €", "30,00 €"]);
    await accion(page, k).click();
    await expect(aviso(page)).toContainText(avisa);
    await expect(ficha(page)).toHaveCount(0);
    await expect.poll(async () => (await guardado(page)).fixed.find((f) => f.name === "Taller Barro") || null)
      .toMatchObject({ amount: 30, freq: "mes", day: 29, account: "trade_republic" });
    // Qué es va aparte: en el propio recibo lo borraba un móvil sin actualizar.
    await expect.poll(async () => { const s = await guardado(page), f = s.fixed.find((f) => f.name === "Taller Barro"); return (s.subsDentro || []).filter((d) => d.fijo === f.id).map((d) => d.tipo); }).toEqual([tipo]);
    await expect(globo(page)).toHaveCount(0);
    // Un recibo sale del calendario y deja de sumar; una suscripción se queda con lo mismo.
    await expect(fila(page, "Taller Barro")).toHaveCount(k === "sub" ? 1 : 0);
    await expect(gastosCifra(page)).toHaveText(k === "sub" ? "43,98 €" : "13,98 €");
    await deshaz(page);
    await expect.poll(async () => (await guardado(page)).fixed.length).toBe(3);
    await expect.poll(async () => ((await guardado(page)).subsDentro || []).filter((d) => d.tipo).length).toBe(0);
    await expect(globo(page)).toHaveText("1");
    await expect(gastosCifra(page)).toHaveText("43,98 €");
  });
}

test("¿Qué es?: «Gasto suelto» la descarta con las dos claves y se puede deshacer", async ({ page }) => {
  await abre(page);
  await abreFicha(page, "Taller Barro");
  await accion(page, "no").click();
  await expect(aviso(page)).toContainText("Taller Barro, gasto suelto");
  await expect(fila(page, "Taller Barro")).toHaveCount(0);
  await expect(gastosCifra(page)).toHaveText("13,98 €");
  // La de siempre es la que lee un móvil sin actualizar.
  await expect.poll(async () => (await guardado(page)).subsDismissed || []).toEqual(["taller barro", "taller barro#3000"]);
  expect((await guardado(page)).expenses).toHaveLength(base.expenses.length);
  await deshaz(page);
  await expect(fila(page, "Taller Barro")).toHaveCount(1);
  await expect.poll(async () => (await guardado(page)).subsDismissed || []).toEqual([]);
});

test("de baja una del banco: deja de esperarse, lo pagado se queda, y se puede deshacer", async ({ page }) => {
  await abre(page);
  await listo(page);
  await abreFicha(page, "iCloud");
  await accion(page, "baja").click();
  await expect(aviso(page)).toContainText("iCloud, de baja");
  await expect(fila(page, "iCloud")).toHaveCount(0);
  await expect(gastosCifra(page)).toHaveText("40,99 €");
  await expect.poll(async () => (await guardado(page)).subsBaja || {}).toEqual({
    icloud: Date.parse("2026-08-28T12:00:00Z"), "icloud#299": Date.parse("2026-08-28T12:00:00Z") });
  await flecha(page, "Mes anterior");
  await expect(gastosCifra(page)).toHaveText("45,98 €");
  await expect(fila(page, "iCloud")).toContainText("✓ pagada");
  await deshaz(page);
  await expect.poll(async () => (await guardado(page)).subsBaja || {}).toEqual({});
});

test("de baja una que está en Recibos: avisa de que cambia el Plan, cancelar no toca nada y Deshacer la devuelve", async ({ page }) => {
  await abre(page);
  await abreFicha(page, "Spotify");
  await accion(page, "baja").click();
  const dlg = page.locator(".askback");
  await expect(dlg).toContainText("También se borra de tus recibos y cambia lo que cuenta el Plan.");
  await dlg.locator(".btn-ghost").click();
  await expect(dlg).toHaveCount(0);
  expect((await guardado(page)).fixed).toHaveLength(3);
  await expect(fila(page, "Spotify")).toHaveCount(1);
  await expect(ficha(page)).toHaveCount(0);
  await abreFicha(page, "Spotify");
  await accion(page, "baja").click();
  await dlg.locator(".btn-primary").click();
  await expect(aviso(page)).toContainText("Spotify, de baja");
  await expect(fila(page, "Spotify")).toHaveCount(0);
  await expect(gastosCifra(page)).toHaveText("32,99 €");
  await expect.poll(async () => (await guardado(page)).fixed.map((f) => f.id)).toEqual(["mov", "luz"]);
  await deshaz(page);
  await expect(fila(page, "Spotify")).toHaveCount(1);
  await expect.poll(async () => (await guardado(page)).fixed.map((f) => f.id).sort()).toEqual(["luz", "mov", "sp"]);
});

test("«Es un recibo» la pasa de lado sin tocar importe ni cuenta, y desde su ficha en Plan vuelve", async ({ page }) => {
  await abre(page);
  await abreFicha(page, "Spotify");
  await accion(page, "recibos").click();
  await expect(aviso(page)).toContainText("Spotify, en Recibos");
  await expect(fila(page, "Spotify")).toHaveCount(0);
  await expect.poll(async () => (await guardado(page)).subsDentro.filter((d) => d.fijo === "sp").map((d) => d.tipo)).toEqual(["recibo"]);
  expect((await guardado(page)).fixed.find((f) => f.id === "sp")).toMatchObject(base.fixed[2]);
  // El camino contrario, en la ficha del recibo.
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.getByTestId("plan-due").getByText("Spotify").first().click();
  await page.locator('[data-act="es-sub"]').click();
  await expect.poll(async () => (await guardado(page)).subsDentro.filter((d) => d.fijo === "sp").map((d) => d.tipo)).toEqual(["sub"]);
  expect((await guardado(page)).fixed.find((f) => f.id === "sp")).toMatchObject(base.fixed[2]);
});

/* Caso real (23/12/2026): una suscripción que entra en la cuota del móvil, y no había dónde decirlo. */
test("la app pregunta qué incluye el recibo del móvil: se marcan varias, salen su día sin sumar y no vuelve a preguntar", async ({ page }) => {
  const errores = await abre(page, { subsDentro: [] });
  await listo(page);
  await expect(pregunta(page)).toHaveCount(1);
  await expect(pregunta(page)).toContainText("¿Móvil te incluye alguna?");
  await expect(pregunta(page)).toContainText("Por revisar");
  await expect(globo(page)).toHaveText("2");
  await pregunta(page).click();
  await expect(nueva(page).locator("h1")).toHaveText("¿Móvil te incluye alguna?");
  await expect(nueva(page).locator(".cs-pill")).toHaveText([/Prime Video$/, /Netflix$/, /HBO Max$/, /Disney\+$/, /SkyShowtime$/, /Apple TV$/, /Más$/]);
  await expect(accion2(page, "guardar")).toBeDisabled();
  // Una de la lista, una de «Más» y una escrita a mano; otra, marcada y desmarcada.
  await marca(page, "Prime Video", "Netflix", "Netflix");
  await accion2(page, "mas").click();
  await expect(nueva(page).locator(".cs-pill")).toHaveCount(12);
  await marca(page, "Filmin");
  await accion2(page, "otra-nombre").click();
  await page.locator(".tabsheet input").fill("Cine Ejemplo");
  await page.getByRole("button", { name: "Aceptar", exact: true }).click();
  await expect(nueva(page).locator(".cs-pill.si")).toHaveText([/Prime Video$/, /Filmin$/, /Cine Ejemplo$/]);
  await accion2(page, "guardar").click();
  await expect(aviso(page)).toContainText("3 van con Móvil");
  await expect(pregunta(page)).toHaveCount(0);
  for (const n of ["Prime Video", "Filmin", "Cine Ejemplo"]) {
    await expect(fila(page, n)).toContainText("va con Móvil");
    await expect(fila(page, n)).toContainText("en 2 días");
    await expect(fila(page, n)).not.toContainText("€");
  }
  await expect(gastosCifra(page)).toHaveText("43,98 €");
  await expect(globo(page)).toHaveText("1");
  await expect.poll(() => incluidas(page)).toEqual([["Prime Video", "mov"], ["Filmin", "mov"], ["Cine Ejemplo", "mov"]]);
  await expect.poll(() => contestadas(page)).toEqual(["mov"]);
  // Deshacer lo deja como estaba, pregunta incluida.
  await deshaz(page);
  await expect(pregunta(page)).toHaveCount(1);
  await expect.poll(async () => (await guardado(page)).subsDentro).toEqual([]);
  expect(errores).toEqual([]);
});

/* Y si el móvil no está en Recibos y solo se ve como cargo del banco, que es lo normal en quien no ha apuntado nada. */
const PEPE = serie("mo", "PEPEPHONE", meses("28", 6, 7, 8), 25, "telefonia");
test("el móvil que solo llega como cargo del banco también se pregunta, y lo contestado sigue al volver a abrir", async ({ page }) => {
  const errores = await abre(page, { subsDentro: [], fixed: base.fixed.slice(1), expenses: base.expenses.concat(PEPE), __seedOnce: true });
  await listo(page);
  await expect(pregunta(page)).toHaveCount(1);
  await expect(pregunta(page)).toContainText("¿PEPEPHONE te incluye alguna?");
  await expect(fila(page, "PEPEPHONE")).toHaveCount(0);   // es un recibo: se pregunta por él, no sale como suscripción
  await expect(gastosCifra(page)).toHaveText("43,98 €");
  await pregunta(page).click();
  await marca(page, "Prime Video");
  await accion2(page, "guardar").click();
  await expect(aviso(page)).toContainText("Prime Video va con PEPEPHONE");
  const bien = async () => {
    await expect(fila(page, "Prime Video")).toContainText("va con PEPEPHONE");
    await expect(fila(page, "Prime Video")).toContainText("en 2 días");
    await expect(fila(page, "Prime Video")).not.toContainText("€");
    await expect(pregunta(page)).toHaveCount(0);
    await expect(gastosCifra(page)).toHaveText("43,98 €");
  };
  await bien();
  await expect.poll(async () => (await guardado(page)).subsDentro).toMatchObject([{ nombre: "Prime Video", va: { ref: "pepephone#2500" } }, { preg: "pepephone#2500" }]);
  await page.reload();
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosSeccion(page, "subs");
  await listo(page);
  await bien();
  expect(errores).toEqual([]);
});

test("el mismo móvil apuntado en Recibos y visto en el banco con otro nombre se pregunta una sola vez", async ({ page }) => {
  await abre(page, { subsDentro: [], expenses: base.expenses.concat(PEPE) });
  await listo(page);
  await expect(pregunta(page)).toHaveCount(1);
  await expect(pregunta(page)).toContainText("¿Móvil te incluye alguna?");
  await expect(globo(page)).toHaveText("2");
});

test("«No, ninguna» la calla también al volver a abrir, y la pregunta solo sale en el mes de hoy", async ({ page }) => {
  await abre(page, { subsDentro: [], __seedOnce: true });
  await listo(page);
  await flecha(page, "Mes siguiente");
  await expect(lista(page).locator("h2")).toHaveText("Octubre");
  await expect(pregunta(page)).toHaveCount(0);
  await flecha(page, "Mes anterior");
  await pregunta(page).click();
  await accion2(page, "ninguna").click();
  await expect(aviso(page)).toContainText("Móvil no incluye ninguna");
  await expect(pregunta(page)).toHaveCount(0);
  await expect(globo(page)).toHaveText("1");
  await expect.poll(() => contestadas(page)).toEqual(["mov"]);
  await page.reload();
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosSeccion(page, "subs");
  await listo(page);
  await expect(filas(page).first()).toBeVisible();
  await expect(pregunta(page)).toHaveCount(0);
});

test("una dentro de otra que va en el móvil: sale el día del recibo, sin sumar, y no se puede cerrar el círculo", async ({ page }) => {
  await abre(page, { subsDentro: [{ id: "p1", nombre: "Prime Video", category: "suscripciones", recibo: "mov", desde: SET - 3 }] });
  await listo(page);
  await lista(page).getByRole("button", { name: "Añadir una incluida en otra" }).click();
  await expect(nueva(page).locator("h1")).toHaveText("¿Cuáles tienes incluidas?");
  await expect(nueva(page).locator("[data-sitios]")).toHaveCount(0);
  await marca(page, "SkyShowtime");
  await expect(nueva(page).locator('[data-sitios="recibos"] .cs-pill')).toHaveText([/Móvil$/, /Luz$/]);
  await expect(nueva(page).locator('[data-sitios="subs"] .cs-pill')).toHaveText([/Netflix$/, /Prime Video$/, /Spotify$/, /iCloud$/]);
  await nueva(page).locator('[data-sitios="subs"]').getByRole("button", { name: "Prime Video" }).click();
  await expect(aviso(page)).toContainText("SkyShowtime va con Prime Video");
  await expect(fila(page, "SkyShowtime")).toContainText("va con Prime Video");
  await expect(fila(page, "SkyShowtime")).toContainText("en 2 días");
  await expect(gastosCifra(page)).toHaveText("43,98 €");
  await expect.poll(async () => (await guardado(page)).subsDentro.find((d) => d.nombre === "SkyShowtime")).toMatchObject({ recibo: "mov", va: { ref: "d:p1", r: "mov" } });
  // Desde Prime, SkyShowtime no se ofrece: ya cuelga de ella.
  await fila(page, "va con Móvil").click();
  await ficha(page).locator(".cs-pill.si").click();
  await expect(ficha(page).locator('[data-sitios="subs"] .cs-pill')).toHaveText([/Netflix$/, /Spotify$/, /iCloud$/]);
  // Se quita la de en medio: por la otra se vuelve a preguntar, y Deshacer la devuelve a su sitio.
  await ficha(page).locator('[data-sitios="recibos"]').getByRole("button", { name: "Móvil" }).click();
  await expect(fila(page, "SkyShowtime")).toContainText("¿En qué recibo viene?");
  await expect(globo(page)).toHaveText("2");
  await deshaz(page);
  await expect(fila(page, "SkyShowtime")).toContainText("va con Prime Video");
  await expect(globo(page)).toHaveText("1");
});

test("lo ya apuntado como «Vídeo» se sigue viendo y se le puede poner su nombre", async ({ page }) => {
  await abre(page);
  await expect(pregunta(page)).toHaveCount(0);
  await expect(fila(page, "Vídeo")).toContainText("va con Móvil");
  await abreFicha(page, "Vídeo");
  await accion(page, "nombre").click();
  await expect(page.locator(".tabsheet input")).toHaveValue("Vídeo");
  await page.locator(".tabsheet input").fill("prime video");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(aviso(page)).toContainText("Ahora es Prime Video");
  await expect(fila(page, "Prime Video")).toContainText("va con Móvil");
  await expect(gastosCifra(page)).toHaveText("43,98 €");
  await expect.poll(async () => (await guardado(page)).subsDentro).toMatchObject([{ id: "d1", nombre: "Prime Video", recibo: "mov", desde: SET - 3 }]);
  await deshaz(page);
  await expect(fila(page, "Vídeo")).toHaveCount(1);
});

test("«Añadir una incluida» apunta una en un recibo, y desde su ficha se quita y se deshace", async ({ page }) => {
  await abre(page, { subsDentro: [] });
  await listo(page);
  await lista(page).getByRole("button", { name: "Añadir una incluida en otra" }).click();
  await marca(page, "HBO Max");
  await nueva(page).getByRole("button", { name: "Móvil" }).click();
  await expect(aviso(page)).toContainText("HBO Max va con Móvil");
  // Apuntada a mano también vale como respuesta, aunque luego se quite.
  await expect(pregunta(page)).toHaveCount(0);
  await expect.poll(async () => (await guardado(page)).subsDentro).toMatchObject([{ nombre: "HBO Max", recibo: "mov", desde: SET }, { preg: "mov" }]);
  await abreFicha(page, "HBO Max");
  await ficha(page).locator(".cs-pill.si").click();              // enseña los demás sitios
  await ficha(page).locator(".cs-pill.si").click();              // y tocar el suyo la saca
  await expect(aviso(page)).toContainText("HBO Max, quitada");
  await expect(fila(page, "HBO Max")).toHaveCount(0);
  await expect(pregunta(page)).toHaveCount(0);
  await deshaz(page);
  await expect(fila(page, "HBO Max")).toHaveCount(1);
});

test("sin ninguna suscripción también lo pregunta, y contestar abre el calendario", async ({ page }) => {
  await abre(page, { expenses: [cargo("x", "2026-09-20", 12, "Bar", "ocio")], subsDentro: [], fixed: base.fixed.slice(0, 2) });
  await expect(panel(page)).toContainText("Sin suscripciones");
  await expect(globo(page)).toHaveText("1");
  await pregunta(page).click();
  await marca(page, "Prime Video");
  await accion2(page, "guardar").click();
  await listo(page);
  await expect(fila(page, "Prime Video")).toContainText("va con Móvil");
  await expect(gastosCifra(page)).toHaveText("0,00 €");
});

test("la que se cobra suelta y además viene en un recibo: «La pagas dos veces», una sola fila, y «Son distintas» las separa", async ({ page }) => {
  await abre(page, { subsDentro: [NADA, { id: "d2", nombre: "iCloud", category: "suscripciones", recibo: "mov", desde: SET - 3 }] });
  await expect(fila(page, "iCloud")).toHaveCount(1);
  await expect(fila(page, "iCloud")).toContainText("La pagas dos veces");
  await expect(gastosCifra(page)).toHaveText("43,98 €");
  await expect(globo(page)).toHaveText("2");
  await abreFicha(page, "iCloud");
  await expect(ficha(page)).toContainText("Ya va con Móvil");
  await accion(page, "distintas").click();
  await expect(fila(page, "iCloud")).toHaveCount(2);
  await expect(globo(page)).toHaveText("1");
  await expect(gastosCifra(page)).toHaveText("43,98 €");
  await deshaz(page);
  await expect(fila(page, "iCloud")).toHaveCount(1);
  // Dejar la suelta se queda con la del recibo.
  await abreFicha(page, "iCloud");
  await accion(page, "baja").click();
  await expect(aviso(page)).toContainText("iCloud, solo con Móvil");
  await expect(fila(page, "iCloud")).toContainText("va con Móvil");
  await expect(gastosCifra(page)).toHaveText("40,99 €");
});

test("«¿Es la misma?»: con duda salen las dos y suman; decir que sí las une y Deshacer las separa", async ({ page }) => {
  await abre(page, {
    fixed: base.fixed.concat([{ id: "mi", name: "Mi musica", amount: 7.5, freq: "mes", day: 29, account: "trade_republic", category: "suscripciones" }]),
    expenses: base.expenses.concat(serie("mu", "GC RE MUSICA EJ SL", meses("29", 6, 7, 8), 7.5, "suscripciones")),
  });
  await expect(gastosCifra(page)).toHaveText("58,98 €");
  await fila(page, "MUSICA EJ").click();
  await expect(ficha(page)).toContainText("¿Es la misma que «Mi musica»?");
  await accion(page, "misma").click();
  await expect(aviso(page)).toContainText("Es la misma");
  await expect(fila(page, "MUSICA EJ")).toHaveCount(0);
  await expect(gastosCifra(page)).toHaveText("51,48 €");
  await deshaz(page);
  await expect(gastosCifra(page)).toHaveText("58,98 €");
  await fila(page, "MUSICA EJ").click();
  await accion(page, "otra").click();
  await expect(fila(page, "MUSICA EJ")).toHaveCount(1);
  await fila(page, "MUSICA EJ").click();
  await expect(ficha(page)).not.toContainText("¿Es la misma");
  await expect(gastosCifra(page)).toHaveText("58,98 €");
});

/* Entrar en «Deudas y Metas» se atascaba con la CPU x6 (23/12/2026): Gastos se repinta al cambiar de pestaña y el calendario
   montaba sus fechas y volvía a leer los estilos de la página dentro del toque. Se cuenta el trabajo, no los milisegundos. */
test("al ir a Plan, el calendario que no se ve no monta fechas ni lee estilos", async ({ page }) => {
  await page.addInitScript(() => {
    window.__cal = null;
    const cuenta = (o, k) => { const de = o[k]; o[k] = function () { if (window.__cal && /calendario-subs/.test(new Error().stack)) window.__cal.push(k); return de.apply(this, arguments); }; };
    cuenta(Date.prototype, "toLocaleDateString"); cuenta(window, "getComputedStyle");
  });
  await abre(page); await listo(page); await page.waitForTimeout(800);
  const cuenta = async (hace) => {
    await page.evaluate(() => { window.__cal = []; }); await hace(); await page.waitForTimeout(900);
    return page.evaluate(() => { const l = window.__cal; window.__cal = null; return l; });
  };
  expect(await cuenta(async () => {
    await page.locator('.botnav-tab[data-tour="plan"]').click();
    await expect(page.locator('.botnav-tab.active')).toHaveAttribute("data-tour", "plan");
  })).toEqual([]);
  // La vara mide: un tema nuevo sí se lee, y la hoja se repinta con él.
  expect(await cuenta(() => page.evaluate(() => document.documentElement.setAttribute("data-theme", "light")))).toContain("getComputedStyle");
});

test("dar de baja la única que hay y deshacerlo devuelve el calendario con sus días", async ({ page }) => {
  await abre(page, { fixed: [], subsDentro: [], expenses: base.expenses.filter((e) => e.merchant === "iCloud") });
  await listo(page); const dias = cal(page).locator("button[data-d]"); await expect(dias).toHaveCount(1);
  await abreFicha(page, "iCloud"); await accion(page, "baja").click(); await deshaz(page);
  await listo(page); await expect(dias).toHaveCount(1);
});

test("sin ninguna suscripción lo dice, sin calendario y con la cifra en «—»", async ({ page }) => {
  const errores = await abre(page, { expenses: [cargo("x", "2026-09-20", 12, "Bar", "ocio")], subsDentro: [NADA], fixed: base.fixed.slice(0, 2) });
  await expect(panel(page)).toContainText("Sin suscripciones");
  await expect(cal(page)).toHaveCount(0);
  await expect(gastosCifra(page)).toContainText("—");
  await expect(globo(page)).toHaveCount(0);
  expect(errores).toEqual([]);
});

test.describe("sin animaciones", () => {
  test.use({ reducedMotion: "reduce" });
  test("con «reducir movimiento» se pasa de mes sin hoja en el aire", async ({ page }) => {
    await abre(page);
    await listo(page);
    await flecha(page, "Mes siguiente");
    await expect(lista(page).locator("h2")).toHaveText("Octubre");
    await expect(gastosCifra(page)).toHaveText("56,97 €");
    await arrastra(page, 260);
    await expect(lista(page).locator("h2")).toHaveText("Próximas");
  });
});

/* Letra Enorme en un móvil de 360 (23/12/2026): los nombres salían «Crunchyr/oll Members/hip» y, con cobros en días seguidos, cada
   icono tapaba el número y el segundo icono del día de antes. La hoja va en un lienzo: se apunta la caja de cada icono y de cada
   número al pintarlos, y ninguna puede tocar las de otro día. */
const LARGOS = ["Crunchyroll Membership", "ChatGPT Subscription", "PlayStation Network"];
const SEGUIDOS = {
  fixed: base.fixed.slice(0, 2), subsDentro: [{ id: "d1", nombre: "Vídeo", category: "suscripciones", recibo: "mov", desde: SET - 3 }],
  expenses: [].concat(
    serie("a", LARGOS[0], meses("27", 6, 7, 8), 20.99, "suscripciones"), serie("b", "YouTube Premium", meses("27", 6, 7, 8), 13.99, "suscripciones"),
    serie("c", LARGOS[1], meses("28", 6, 7, 8), 21.99, "suscripciones"), serie("d", LARGOS[2], meses("29", 6, 7, 8), 14.99, "suscripciones"),
    serie("e", "Taller Barro", meses("29", 6, 7, 8), 1230, "otros"), serie("f", "Netflix", meses("30", 6, 7, 8), 13.49, "suscripciones"),
    serie("g", "Spotify", meses("24", 6, 7, 8, 9), 10.99, "suscripciones"), serie("h", "HBO Max", meses("24", 6, 7, 8, 9), 9.99, "suscripciones"),
    serie("i", "iCloud", meses("25", 6, 7, 8, 9), 2.99, "suscripciones"), serie("j", "Supercalifragilisticoespialidoso", meses("30", 6, 7, 8), 5, "suscripciones")),
};
async function apuntaLienzo(page) {
  await page.addInitScript(() => {
    const P = CanvasRenderingContext2D.prototype, arc = P.arc, texto = P.fillText;
    window.__hojas = new Map();
    const apunta = (g, x0, y0, x1, y1, txt) => {
      const m = g.getTransform(), W = g.canvas.width / m.a; if (y1 < 70 && !/^\d{4}$/.test(txt || "")) return;
      if (!window.__hojas.has(g.canvas)) window.__hojas.set(g.canvas, { W, titulo: 0, dias: [[]] });
      const h = window.__hojas.get(g.canvas), l = h.dias;
      if (/^\d{4}$/.test(txt || "")) { h.titulo = x1; return; }
      l[l.length - 1].push([x0, y0, x1, y1]);
      if (/^\d{1,2}$/.test(txt || "")) { l[l.length - 1].dia = txt; l.push([]); }      // el número cierra su día
    };
    P.arc = function (x, y, r) { if (r > 7) apunta(this, x - r, y - r, x + r, y + r); return arc.apply(this, arguments); };
    P.fillText = function (s, x, y) {
      const m = this.measureText(s); if (!/^[A-Z]$/i.test(s)) apunta(this, x - m.actualBoundingBoxLeft, y - m.actualBoundingBoxAscent, x + m.actualBoundingBoxRight, y + m.actualBoundingBoxDescent, String(s));
      return texto.apply(this, arguments);
    };
  });
}
/** Lo que se pisa en todas las hojas pintadas desde la última vez, y cuántos días con icono se han mirado. */
const pisados = (page) => page.evaluate(() => {
  const malos = []; let iconos = 0, hojas = 0;
  window.__hojas.forEach((h) => {
    const l = h.dias.filter((d) => d.dia); if (l.length < 35) return; hojas++;
    if (h.titulo > h.W - 73) malos.push("el año pisa la flecha");
    l.forEach((a, i) => {
      if (a.length > 1) iconos++;
      l.slice(i + 1).forEach((b) => a.forEach((p) => b.forEach((q) => {
        const x = Math.min(p[2], q[2]) - Math.max(p[0], q[0]), y = Math.min(p[3], q[3]) - Math.max(p[1], q[1]);
        if (x > 0.5 && y > 0.5) malos.push(a.dia + " con " + b.dia);
      })));
    });
  });
  window.__hojas.clear(); return { malos: [...new Set(malos)], iconos, hojas };
});
/** Palabras que ocupan más de un renglón. */
const partidas = (loc) => loc.evaluateAll((l) => l.flatMap((e) => {
  const n = e.firstChild, malas = [];
  for (const m of n.data.matchAll(/\S+/g)) {
    const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
    if (new Set([...r.getClientRects()].map((c) => Math.round(c.top))).size > 1) malas.push(m[0]);
  }
  return malas;
}));
const cortados = (loc) => loc.evaluateAll((l) => l.filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2).map((e) => e.textContent));
/** Textos de una fila o de la cabecera de una ficha que se montan uno sobre otro o se salen. */
const montados = (loc) => loc.evaluateAll((l) => l.flatMap((e) => {
  const caja = e.getBoundingClientRect(), c = [...e.querySelectorAll(".ico-de,.cs-nm,h1,.cs-tx>.cs-me,.cs-am b,.cs-am .cs-me")].filter((x) => x.textContent).map((x) => {
    if (x.matches(".ico-de,.cs-nm")) return [x.textContent, x.getBoundingClientRect()];
    const r = document.createRange(); r.selectNodeContents(x); return [x.textContent, r.getBoundingClientRect()];
  });
  return c.flatMap(([a, p], i) => (p.right > caja.right + 1 || p.left < caja.left - 1 ? [a + " se sale"] : []).concat(c.slice(i + 1)
    .filter(([, q]) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 3).map(([b]) => a + " con " + b)));
}));

// 400 con Enorme: justo por encima de donde el importe baja siempre, el sitio más apurado para la ficha.
for (const [textSize, width] of [["small", 320], ["small", 360], ["small", 412], ["huge", 320], ["huge", 360], ["huge", 400], ["huge", 412]]) {
  test.describe(`letra ${textSize} a ${width}`, () => {
    test.use({ viewport: { width, height: 800 }, reducedMotion: "reduce" });
    for (const [lang, theme] of [["es", "green"], ["en", "light"], ["ca", "dark"]]) test(`ningún nombre se parte a media palabra y ningún día pisa a otro (${lang}, ${theme})`, async ({ page }) => {
      await apuntaLienzo(page);
      await abre(page, { ...SEGUIDOS, settings: { ...base.settings, lang, theme, textSize } });
      await listo(page);
      const h2 = lista(page).locator("h2"), titulo = await h2.textContent();
      // Septiembre y, con seis semanas y todo pagado, agosto.
      await cal(page).locator('[data-f="-1"]').click();
      await expect(h2).not.toHaveText(titulo);
      await cal(page).locator('[data-f="1"]').click();
      await expect(h2).toHaveText(titulo);
      // Las hojas se pintan en reposo: con la máquina cargada, la segunda llega un poco después (1 de 18, también antes del 28/12).
      const visto = { malos: [], iconos: 0, hojas: 0 };
      await expect.poll(async () => { const v = await pisados(page); visto.malos.push(...v.malos); visto.hojas += v.hojas; return visto.iconos += v.iconos; }).toBeGreaterThanOrEqual(12);
      expect(visto.hojas).toBeGreaterThanOrEqual(2);
      const largos = nombres(page).filter({ hasText: /Crunchyroll|ChatGPT|PlayStation/ });
      await expect(largos).toHaveCount(3);
      expect.soft(visto.malos).toEqual([]);
      expect.soft(await partidas(nombres(page))).toEqual([]);
      expect.soft(await cortados(largos)).toEqual([]);
      expect.soft(await montados(filas(page))).toEqual([]);
      for (const n of LARGOS.concat("Taller Barro")) {
        await fila(page, n).click();
        const h1 = ficha(page).locator("h1");
        await expect(h1).toHaveText(n);
        expect.soft(await partidas(h1)).toEqual([]);
        expect.soft(await cortados(h1)).toEqual([]);
        expect.soft(await montados(ficha(page).locator(".cs-cab"))).toEqual([]);
        expect.soft(await ficha(page).evaluate((e) => e.scrollWidth - e.clientWidth), "la ficha no se sale").toBeLessThanOrEqual(1);
        await page.goBack();
        await expect(ficha(page)).toHaveCount(0);
      }
    });
  });
}

test.describe("un nombre de una sola palabra que no cabe", () => {
  test.use({ viewport: { width: 320, height: 800 } });
  test("en la lista acaba en puntos suspensivos y entero se lee en su ficha", async ({ page }) => {
    await abre(page, { ...SEGUIDOS, settings: { ...base.settings, textSize: "huge" } });
    const n = nombres(page).filter({ hasText: /Supercali/i });
    expect(await n.evaluate((e) => [getComputedStyle(e).textOverflow, e.scrollWidth > e.clientWidth])).toEqual(["ellipsis", true]);
    expect(await partidas(n)).toEqual([]);
    await n.click();
    await expect(ficha(page).locator("h1")).toHaveText(/^Supercalifragilisticoespialidoso$/i);
    expect(await cortados(ficha(page).locator("h1"))).toEqual([]);
  });
});
