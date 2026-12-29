import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosRoot, gastosSeccion, gastosTocaMes } from "./fixtures.mjs";

/* EL CHAT DE LA ARDILLA (23/12/2026): lo que contesta lleva las cifras de Inicio, Gastos y Plan. Aquí se lee lo PINTADO en el chat y
   lo pintado en la pantalla y se comparan al céntimo: la unitaria (tests/chat-ardilla.test.mjs) ya compara las funciones, pero no
   vería que una pantalla enseña otra cosa. Además, que un toque nunca se quede sin respuesta, que el dedo por las barras no cambie de
   pestaña ni cierre la hoja, y que quepa con la letra «Enorme». Datos inventados. */
test.use({ hasTouch: true, isMobile: true, viewport: { width: 412, height: 755 }, timezoneId: "Europe/Madrid" });

let n = 0;
const uuid = () => "00000000-0000-4000-8000-" + String(++n).padStart(12, "0");
const g = (dia, amount, category, merchant) => ({ id: uuid(), date: dia + "T10:00:00.000Z", amount, category, merchant: merchant || "Tienda inventada" });
const recibo = (id, name, amount, day, mas) => ({ id, name, amount, day, freq: "mes", account: "caixabank", ...mas });
const CUENTA = { id: "c1", ent: "caixabank", name: "Cuenta inventada", value: 18240.6, spendFrom: true, role: "ambos" };
const cartera = (mas = {}) => ({
  accounts: [CUENTA], budget: 900,
  expenses: [g("2026-09-02", 29.96, "suscripciones"), g("2026-09-05", 210.4, "super"), g("2026-10-02", 31.1, "suscripciones"), g("2026-10-05", 190.07, "super"),
    g("2026-11-02", 44.95, "suscripciones"), g("2026-11-05", 201.33, "super"), g("2026-12-02", 44.95, "suscripciones"), g("2026-12-10", 312.27, "super")],
  // Uno compartido (tu parte es menos de lo que cobra el banco), uno variable, uno fuera de la semana y otro de principios de enero.
  fixed: [recibo("f1", "Móvil e internet", 32.9, 24), recibo("f2", "Luz", 45.5, 28, { variable: true }),
    recibo("f3", "Alquiler", 310.25, 26, { bankAmount: 620.5, reparto: [{ id: "p1", n: "Ana", amt: 310.25 }] }), recibo("f4", "Seguro", 18.4, 30)],
  ...mas,
});
async function abre(page, st = cartera(), settings = {}, hora = "2026-12-23T12:00:00+01:00", antes) {
  await installFixtureClock(page, Date.parse(hora));
  await seedLoggedInDashboard(page, { ...st, settings: { autoPrices: false, theme: "green", lang: "es", globito: true, ...settings },
    __cloudRows: st.__cloudRows || { expenses: st.expenses.map((e) => ({ id: e.id, user_id: "e2e-user", fecha: e.date, comercio: e.merchant, importe: e.amount, cat: e.category, source: "manual", _e2ePullVisible: true })) } });
  if (antes) await antes(page);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}
const ardilla = (page) => page.locator(".page-live .ardilla");
const hoja = (page) => page.locator(".ch-hoja");
const ultima = (page) => hoja(page).locator(".ch-resp").last();
async function pregunta(page, id) {
  if (!(await hoja(page).count())) await ardilla(page).tap();
  const van = await hoja(page).locator(".ch-resp").count();
  await hoja(page).locator(`[data-pregunta="${id}"]`).tap();
  await expect(hoja(page).locator(".ch-resp")).toHaveCount(van + 1);
  return ultima(page);
}
async function cierra(page) { await hoja(page).locator(".aely-help-x").first().tap(); await expect(hoja(page)).toHaveCount(0); }
const pestana = (page, id) => page.locator(`.botnav-tab[data-tour="${id}"]`).tap();
/* Céntimos de un importe escrito en español: «1.234,50 €», «≈ 45,50 €» o «71 €». */
const ct = (txt) => {
  const m = String(txt).replace(/[\s\u00a0\u202f]/g, "").match(/([-−]?)(\d[\d.]*)(?:,(\d{1,2}))?€/);
  if (!m) throw new Error("sin importe: " + txt);
  return (m[1] ? -1 : 1) * (Number(m[2].replace(/\./g, "")) * 100 + Number((m[3] || "0").padEnd(2, "0")));
};
const lee = async (loc) => ct(await loc.innerText());
/* La frase del banco va al pie de la tarjeta (24/12/2026): en burbuja aparte parecía otra respuesta. */
const pie = (r) => r.locator(".ch-nota .aely-help-phrase");
const negrita = (r) => r.locator(".ch-dice b");

async function comoInicio(page) {
  const inicio = await lee(page.locator(".page-live .v42-cycle-amount .num").first());
  const alDia = await lee(page.locator(".page-live").getByTestId("inicio-cycle-pace").locator("b").last());
  const r = await pregunta(page, "llego");
  expect(await lee(r.locator(".ch-cifra")), "lo que te queda").toBe(inicio);
  expect(await lee(negrita(r)), "lo que da al día").toBe(alDia);
  return inicio;
}

test.describe("Cada cifra, la de su pantalla", () => {
  test("«¿Llego a fin de mes?» es la tarjeta de Inicio", async ({ page }) => {
    await abre(page);
    expect(await comoInicio(page)).toBe(90000 - 4495 - 31227);
  });
  test("con el ciclo por nómina, también", async ({ page }) => {
    const st = cartera(); st.expenses.push(g("2026-11-27", -2000, "ingreso", "Nómina Empresa SL"), g("2026-11-29", 61.35, "super"));
    await abre(page, st, { budgetCycle: true });
    expect(await comoInicio(page), "lo de finales de noviembre es de este ciclo").toBe(90000 - 6135 - 4495 - 31227);
  });
  test("pasado el límite, lo pasado", async ({ page }) => {
    const st = cartera(); st.expenses.push(g("2026-12-11", 600.6, "ocio"));
    await abre(page, st);
    const inicio = Math.abs(await lee(page.locator(".page-live .v42-cycle-amount .num").first()));
    const r = await pregunta(page, "llego");
    expect(await lee(r.locator(".ch-cifra"))).toBe(5782);
    expect(inicio).toBe(5782);
  });
  /* «Ya están apartados» solo con el saldo de todos los bancos que los pagan y sin que falte en ninguno. */
  for (const [caso, cuenta, sale] of [["con saldo de sobra", {}, true], ["con la cuenta corta", { value: 300 }, false]]) {
    test("los recibos que faltan, " + caso, async ({ page }) => {
      await abre(page, cartera({ accounts: [{ ...CUENTA, ...cuenta }] }));
      const r = await pregunta(page, "llego"), nota = await r.locator(".ch-nota").innerText();
      if (!sale) return expect(nota).not.toContain("apartados");
      expect(ct(nota.match(/Los (.*?) de recibos que faltan ya están apartados\. /)[1])).toBe(3290 + 4550 + 31025 + 1840);
    });
  }
  test("«¿Qué me cobran esta semana?» son las filas de Recibos, compartidos y variables incluidos", async ({ page }) => {
    await abre(page);
    const r = await pregunta(page, "semana");
    const chat = await r.locator(".ch-cargo").evaluateAll((els) => els.map((e) => [e.querySelector(".ch-nm").firstChild.textContent, e.querySelector(".ch-dt b").textContent, e.querySelector(".ch-am").textContent]));
    await expect(r.locator(".ch-nm span")).toHaveText(["mañana", "el sábado", "el lunes"]);
    await expect(hoja(page).locator(".ch-estado")).toHaveText("Tres cargos hasta el martes");
    const total = await lee(r.locator(".ch-cifra")), dicho = await lee(negrita(r).last());
    await cierra(page);
    await pestana(page, "plan");
    await page.locator('.page-scroll-host .v4-seg-btn[data-seg="recibos"]').tap();
    const filas = page.locator('.page-scroll-host [data-testid="plan-due"] .pr6-row');
    await expect(filas.first()).toBeVisible();
    const mas = page.locator(".page-scroll-host").getByTestId("pr6-due-more");
    if (await mas.count()) await mas.first().tap();
    await expect(filas).toHaveCount(4);
    const plan = await filas.evaluateAll((els) => els.map((e) => [e.querySelector(".pr6-nm").textContent, e.querySelector(".d").textContent, e.querySelector(".am").textContent]));
    expect(chat).toEqual(plan.filter((x) => +x[1] >= 23 && +x[1] <= 29));
    expect(chat.map((x) => x[0])).toEqual(["Móvil e internet", "Alquiler", "Luz"]);
    expect(total).toBe(chat.reduce((a, x) => a + ct(x[2]), 0));
    expect(dicho).toBe(total);
  });
  test("«¿En qué se me va el dinero?» son las Categorías de Gastos, mes a mes", async ({ page }) => {
    await abre(page);
    const r = await pregunta(page, "dinero"), barras = r.locator(".ch-barras"), cifra = r.locator(".ch-cifra");
    const topNov = await lee(negrita(r).first()), yaDic = await lee(negrita(r).nth(1)), dic = await lee(cifra), meses = { "2026-12": dic };
    await expect(r.locator(".ch-dice")).toContainText("Supermercado");
    await expect(r.locator(".ch-dice")).toContainText("Suscripciones");
    await barras.focus();
    for (const ym of ["2026-11", "2026-10", "2026-09"]) { await page.keyboard.press("ArrowLeft"); meses[ym] = await lee(cifra); }
    await page.keyboard.press("ArrowLeft");
    await expect(cifra, "de agosto no hay movimientos").toHaveText("—");
    expect(topNov).toBe(meses["2026-11"]);
    expect(yaDic).toBe(meses["2026-12"]);
    await cierra(page);
    await pestana(page, "gastos");
    await gastosSeccion(page, "cats");
    for (const ym of ["2026-12", "2026-11", "2026-10", "2026-09"]) {
      const mes = gastosRoot(page).locator(`.gx-mes[data-ym="${ym}"]`);
      if ((await mes.getAttribute("aria-pressed")) !== "true") await gastosTocaMes(mes);
      await expect(mes).toHaveAttribute("aria-pressed", "true");
      await expect.poll(() => lee(gastosRoot(page).locator('.v4-gastos-cat[data-cat="super"] .v4-gastos-cat-amt')), { message: ym }).toBe(meses[ym]);
    }
  });
  test("«¿En qué se me va el dinero?» no resalta 285 como pico en [20, 20, 170, 360, 285, 365]", async ({ page }) => {
    const serie = [[7, 20], [8, 20], [9, 170], [10, 360], [11, 285], [12, 365]].map(([m, v]) => g(`2026-${String(m).padStart(2, "0")}-02`, v, "super"));
    await abre(page, cartera({ expenses: serie }), {}, "2026-12-28T12:00:00+01:00");
    const r = await pregunta(page, "dinero");
    await expect(r.locator(".ch-dice")).toContainText("noviembre");
    await expect(r.locator(".ch-dice")).toContainText("285,00");
    await expect(r.locator(".ch-dice")).toContainText("diciembre ya llevas");
    await expect(r.locator(".ch-dice")).toContainText("365,00");
    expect(await lee(r.locator(".ch-cifra"))).toBe(36500);
    await expect(r.locator(".ch-th span")).toHaveText("diciembre");
  });
});

/* LO MISMO QUE SU PANTALLA, con lo que ha cambiado hasta la 4.26.350: el cobro de la noche del día 1, la despensa, una compra marcada a
   mano como inversión y una suscripción incluida en un recibo. */
async function enRecibos(page, esperadas) {
  await cierra(page);
  await pestana(page, "plan");
  await page.locator('.page-scroll-host .v4-seg-btn[data-seg="recibos"]').tap();
  const filas = page.locator('.page-scroll-host [data-testid="plan-due"] .pr6-row');
  await expect(filas.first()).toBeVisible();
  const mas = page.locator(".page-scroll-host").getByTestId("pr6-due-more");
  if (await mas.count()) await mas.first().tap();
  await expect(filas).toHaveCount(esperadas);
  return filas.evaluateAll((els) => els.map((e) => [e.querySelector(".pr6-nm").textContent, e.querySelector(".d").textContent, e.querySelector(".am").textContent]));
}
const cargos = (r) => r.locator(".ch-cargo").evaluateAll((els) => els.map((e) => [e.querySelector(".ch-nm").firstChild.textContent, e.querySelector(".ch-dt b").textContent, e.querySelector(".ch-am").textContent]));
async function enCategorias(page, cat, meses) {
  await pestana(page, "gastos");
  await gastosSeccion(page, "cats");
  for (const [ym, x] of Object.entries(meses)) {
    const mes = gastosRoot(page).locator(`.gx-mes[data-ym="${ym}"]`);
    if ((await mes.getAttribute("aria-pressed")) !== "true") await gastosTocaMes(mes);
    await expect(mes).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => lee(gastosRoot(page).locator(`.v4-gastos-cat[data-cat="${cat}"] .v4-gastos-cat-amt`)), { message: ym }).toBe(x);
  }
}
for (const timezoneId of ["Europe/Madrid", "Atlantic/Canary"]) test.describe("El cobro del día 1 a las 00:15, " + timezoneId, () => {
  test.use({ timezoneId });
  for (const [cuando, ahora, noche, previos, este, pasado] of [
    ["en octubre", "2026-10-01T10:00:00Z", "2026-10-01T00:15:00+02:00", ["2026-07", "2026-08", "2026-09"], "2026-10", "2026-09"],
    ["en Año Nuevo", "2027-01-01T10:00:00Z", "2027-01-01T00:15:00+01:00", ["2026-10", "2026-11", "2026-12"], "2027-01", "2026-12"],
  ]) {
    const nube = () => ({ expenses: [...previos.map((ym) => ym + "-01T10:00:00Z"), noche].map((fecha) => ({ id: uuid(), fecha, importe: 10, comercio: "Música Ejemplo", cat: "suscripciones", source: "ob:caixabank" })) });
    const lista = async (page, st) => { await abre(page, cartera({ expenses: [], fixed: [], ...st, __cloudRows: nube() }), {}, ahora); await expect.poll(() => page.evaluate(() => (loadState().expenses || []).length)).toBe(4); };
    test("ya está pagado: ni el chat ni Recibos lo piden otra vez, " + cuando, async ({ page }) => {
      await lista(page, { fixed: [recibo("mus", "Música Ejemplo", 10, 1, { category: "suscripciones" }), recibo("luz", "Luz", 20.5, 3)] });
      const r = await pregunta(page, "semana"), chat = await cargos(r), total = await lee(r.locator(".ch-cifra"));
      expect(chat.map((x) => x[0])).toEqual(["Luz"]);
      expect(total).toBe(2050);
      expect(await enRecibos(page, 1)).toEqual(chat);
      await expect(page.locator('.page-scroll-host [data-testid="plan-paid"] [data-recibo="fixed_mus"]')).toHaveCount(1);
    });
    test("en Gastos y en el chat cae en su mes, " + cuando, async ({ page }) => {
      await lista(page);
      const r = await pregunta(page, "dinero"), cifra = r.locator(".ch-cifra"), meses = {};
      await r.locator(".ch-barras").focus();
      for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
      meses[este] = await lee(cifra);
      await page.keyboard.press("ArrowLeft");
      meses[pasado] = await lee(cifra);
      expect(meses).toEqual({ [este]: 1000, [pasado]: 1000 });
      await cierra(page);
      await enCategorias(page, "suscripciones", meses);
    });
  }
});
test("con la despensa usada, «¿Llego?» sigue siendo la tarjeta de Inicio", async ({ page }) => {
  await abre(page, { budget: 900, accounts: [{ ...CUENTA, value: 2380, role: "diario" }], fixed: [],
    expenses: [g("2026-11-03", -930, "ingreso", "Nómina Empresa SL"), g("2026-11-05", 910, "super")] }, { expenseBanks: ["caixabank"] }, "2026-11-21T12:00:00+01:00");
  await page.locator(".page-live").getByTestId("despensa-franja").locator(".btn").tap();
  await expect(page.getByTestId("despensa-deshacer")).toBeVisible({ timeout: 6000 });
  // El aviso sale 170 ms antes de acabar el gesto: hasta entonces se ve la copia y la tarjeta de verdad, oculta, se lee vacía.
  await expect.poll(() => page.evaluate(() => { const s = document.querySelector(".page-live .v42-cycle-section"); return !s.querySelector("[data-despensa]") && !s.querySelector(".desp").style.visibility; })).toBe(true);
  const inicio = page.locator(".page-live .v42-cycle-amount .num").first();
  await expect.poll(() => lee(inicio)).toBe(2000);
  const r = await pregunta(page, "llego");
  expect(await lee(r.locator(".ch-cifra"))).toBe(2000);
  await expect(r.locator(".ch-nota")).toContainText("930");
});
test("una compra marcada a mano como inversión y una suscripción incluida en un recibo no cambian ni el chat ni las pantallas", async ({ page }) => {
  const st = cartera({ subsDentro: [{ id: "d1", nombre: "Vídeo Ejemplo", category: "suscripciones", recibo: "f1", desde: 2026 * 12 + 8 }] });
  st.expenses.push({ ...g("2026-12-12", 150, "inversion", "Fondo Ejemplo"), investLibro: 1 });
  await abre(page, st);
  const inicio = await comoInicio(page);
  expect(inicio).toBe(90000 - 4495 - 31227);
  const r = await pregunta(page, "semana"), chat = await cargos(r);
  expect(chat.map((x) => x[0])).toEqual(["Móvil e internet", "Alquiler", "Luz"]);
  expect(chat).toEqual((await enRecibos(page, 4)).filter((x) => +x[1] >= 23 && +x[1] <= 29));
});

test("cartera vacía: una raya y por qué, nunca un cero inventado", async ({ page }) => {
  await abre(page, { accounts: [], expenses: [], fixed: [], debts: [], obAccounts: [], investments: [], assets: [], budget: 0, history: [] });
  for (const id of ["dinero", "llego", "semana"]) {
    const r = await pregunta(page, id);
    await expect(r.locator(".ch-cifra")).toHaveText("—");
    await expect(r.locator(".ch-sub")).not.toBeEmpty();
    await expect(r).not.toContainText("€");
  }
});
test("con un solo mes no se inventa que algo haya subido", async ({ page }) => {
  await abre(page, cartera({ expenses: [g("2026-12-10", 45.67, "super")] }));
  const r = await pregunta(page, "dinero");
  await expect(r.locator(".ch-barras")).toHaveCount(0);
  await expect(r).not.toContainText("te ha subido");
  expect(await lee(r.locator(".ch-cifra"))).toBe(4567);
});
test("sin red contesta lo mismo, y preguntar no cambia la cartera", async ({ page, context }) => {
  await abre(page);
  const inicio = await lee(page.locator(".page-live .v42-cycle-amount .num").first());
  const foto = () => page.evaluate(() => { const s = mcLoadRaw(mcStateKey()); return JSON.stringify([s.budget, s.accounts, s.fixed, (s.expenses || []).map((e) => [e.id, e.amount, e.category]).sort()]); });
  // El chat no se ha pedido aún: sin red tiene que darlo la copia que deja el service worker al instalarse.
  await expect.poll(() => page.evaluate(async () => !!(await caches.match("./chat.js", { ignoreSearch: true }))), { timeout: 0 }).toBe(true);
  expect(await page.evaluate(() => typeof window.ChatArdilla)).toBe("undefined");
  const antes = await foto();
  await context.setOffline(true);
  expect(await lee((await pregunta(page, "llego")).locator(".ch-cifra"))).toBe(inicio);
  await pregunta(page, "dinero"); await pregunta(page, "semana");
  expect(await foto()).toBe(antes);
});
test.describe("sin chat.js", () => {
  // El service worker lo daría de su caché y aquí se prueba justo que no esté.
  test.use({ serviceWorkers: "block" });
  test("al arrancar no se pide: se pide al tocar la ardilla", async ({ page }) => {
    const pide = [];
    page.on("request", (r) => { if (/\/chat\.js/.test(r.url())) pide.push(r.url()); });
    await abre(page);
    await page.waitForTimeout(4000); // más que el reposo en el que se dejan leídos los demás trozos
    expect(pide).toEqual([]);
    await ardilla(page).tap();
    await expect(hoja(page)).toHaveCount(1);
    expect(pide).toHaveLength(1);
  });
  test("si chat.js no llega, el toque abre la hoja de siempre", async ({ page }) => {
    await page.route(/\/chat\.js/, (r) => r.abort());
    await abre(page);
    await ardilla(page).tap();
    const h = page.locator('[data-sheet="help"]');
    await expect(h).toBeVisible();
    await expect(h.locator(".aely-help-topic").first()).toBeVisible();
    await expect(hoja(page)).toHaveCount(0);
  });
  /* MIENTRAS SE ESPERA A chat.js (24/12/2026): tarda `ms` en llegar. La hoja solo se abre si quien tocó sigue donde estaba. */
  const ayuda = (page) => page.locator('[data-sheet="help"]');
  async function lento(page, ms, antes) {
    await page.route(/\/chat\.js/, async (r) => { await new Promise((ok) => setTimeout(ok, ms)); await r.continue().catch(() => {}); });
    await abre(page, undefined, undefined, undefined, antes);
  }
  const llego = (page) => page.waitForFunction(() => typeof window.ChatArdilla === "function");
  async function nadaSeAbre(page) {
    await llego(page);
    await page.waitForTimeout(1200); // lo que se le espera (900 ms) y un poco más
    await expect(ayuda(page)).toHaveCount(0);
    await expect(hoja(page)).toHaveCount(0);
  }
  test("si tarda poco, se abre el chat; atrás lo cierra y sigue en Inicio", async ({ page }) => {
    await lento(page, 400);
    await ardilla(page).tap();
    await expect(hoja(page)).toHaveCount(1);
    await page.waitForTimeout(400);
    await page.evaluate(() => history.back());
    await expect(hoja(page)).toHaveCount(0);
    await expect(ardilla(page)).toBeVisible();
    expect(await page.evaluate(() => _mcBackStack.length)).toBe(0);
  });
  test("si tarda mucho, la hoja de siempre, y no se abre otra cuando llega", async ({ page }) => {
    await lento(page, 2500);
    await ardilla(page).tap();
    await expect(ayuda(page).locator(".aely-help-topic").first()).toBeVisible();
    expect(await page.evaluate(() => typeof window.ChatArdilla)).toBe("undefined");
    await llego(page);
    await page.waitForTimeout(500);
    await expect(ayuda(page)).toHaveCount(1);
    await expect(hoja(page)).toHaveCount(0);
  });
  test("dos toques seguidos abren una sola hoja y basta un atrás", async ({ page }) => {
    await lento(page, 500);
    // Dos toques en el mismo sitio, como un dedo: `tap()` espera a que la ardilla se vea y, si la hoja ya ha llegado, no la encuentra.
    const b = await ardilla(page).boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    await page.touchscreen.tap(x, y); await page.touchscreen.tap(x, y);
    await expect(hoja(page)).toHaveCount(1);
    await page.waitForTimeout(1200);
    await expect(hoja(page)).toHaveCount(1);
    await page.evaluate(() => history.back());
    await expect(hoja(page)).toHaveCount(0);
    await page.waitForTimeout(1000);
    await expect(hoja(page)).toHaveCount(0);
    await expect(ardilla(page)).toBeVisible();
  });
  test("atrás mientras se espera: no se abre nada ni se sale de la app, y otro toque sí la abre", async ({ page }) => {
    await lento(page, 500);
    // El atrás de Android pregunta primero si hay algo que cerrar; el del navegador recorre el historial.
    for (const atras of [() => _mcBackCloseNative(), () => { history.back(); return true; }]) {
      await page.evaluate(() => { delete window.ChatArdilla; });
      await ardilla(page).tap();
      await page.waitForTimeout(100);
      expect(await page.evaluate(atras), "atrás tiene algo que cerrar").toBe(true);
      await nadaSeAbre(page);
      await expect(ardilla(page)).toBeVisible();
    }
    await ardilla(page).tap();
    await expect(hoja(page)).toHaveCount(1);
  });
  test("cambiar de pestaña mientras se espera: la hoja no sale encima de la otra", async ({ page }) => {
    await lento(page, 600);
    await ardilla(page).tap();
    await pestana(page, "gastos");
    await expect(page.locator(".botnav-tab.active")).toHaveAttribute("data-tour", "gastos");
    await nadaSeAbre(page);
  });
  test("cambiar de cuenta mientras se espera: no se abre la hoja de la anterior", async ({ page }) => {
    await lento(page, 600, () => page.addInitScript(() => {
      const d = Object.getOwnPropertyDescriptor(window, "supabase");
      Object.defineProperty(window, "supabase", { configurable: true, enumerable: true, set: d.set, get() {
        const lib = d.get();
        return lib && { ...lib, createClient: (...a) => { const c = lib.createClient(...a), o = c.auth.onAuthStateChange; c.auth.onAuthStateChange = (cb) => { window.__authCb = cb; return o(cb); }; return c; } };
      } });
    }));
    await ardilla(page).tap();
    await page.evaluate(() => window.__authCb("SIGNED_IN", { user: { id: "00000000-0000-4000-8000-0000000000aa", email: "otra@example.invalid" } }));
    await nadaSeAbre(page);
  });
});
test("con la hoja abierta entra un gasto y un saldo: la siguiente pregunta usa los de ahora", async ({ page }) => {
  await abre(page);
  const antes = await pregunta(page, "llego"), queda = await lee(antes.locator(".ch-cifra")), fin = ct(await pie(antes).innerText());
  await page.evaluate((e) => MC_ASIST.set((s) => ({ ...s, expenses: s.expenses.concat(e), accounts: s.accounts.map((a) => ({ ...a, value: a.value + 1000 })) })), g("2026-12-22", 50, "ocio"));
  // El botón de lo ya preguntado no vuelve a salir: se pregunta escribiendo.
  await hoja(page).locator(".aely-help-q").fill("¿Llego a fin de mes?");
  await hoja(page).locator(".aely-help-send").tap();
  await expect(hoja(page).locator(".ch-resp")).toHaveCount(2);
  const r = ultima(page);
  expect(await lee(r.locator(".ch-cifra"))).toBe(queda - 5000);
  const luego = ct(await pie(r).innerText());
  await cierra(page);
  const nueva = ct(await pie(await pregunta(page, "llego")).innerText());
  expect(luego, "cómo acaba la cuenta, igual que abriéndola de nuevo").toBe(nueva);
  expect(luego).not.toBe(fin);
});
test("el límite entero apartado: el chat dice lo de Inicio, no que falte el límite", async ({ page }) => {
  await abre(page, cartera({ goals: [{ id: "g1", name: "Viaje", target: 3000, saved: 900 }], reservaLog: [{ id: "r1", goalId: "g1", amount: 900, date: "2026-12-04T10:00:00.000Z" }] }));
  const inicio = Math.abs(await lee(page.locator(".page-live .v42-cycle-amount .num").first()));
  const r = await pregunta(page, "llego");
  expect(inicio).toBe(4495 + 31227);
  expect(await lee(r.locator(".ch-cifra"))).toBe(inicio);
  expect(await lee(negrita(r))).toBe(inicio);
});
test("el día 1, sin gastos este mes, habla del último mes con gastos y lo nombra", async ({ page }) => {
  await abre(page, cartera({ expenses: [g("2026-11-10", 30.25, "super"), g("2026-11-20", 12.5, "ocio")] }), {}, "2026-12-01T12:00:00+01:00");
  const r = await pregunta(page, "dinero");
  await expect(r).toContainText("Tu último mes con gastos es noviembre");
  expect(await lee(r.locator(".ch-cifra"))).toBe(3025);
});
test("los importes ocultos lo están también aquí", async ({ page }) => {
  await abre(page, cartera(), { ocultarImportes: true });
  for (const id of ["dinero", "llego", "semana"]) await pregunta(page, id);
  const txt = await hoja(page).innerText(), alturas = await hoja(page).locator(".ch-barras").first().locator("i").evaluateAll((els) => els.map((e) => e.style.height));
  expect(txt.match(/\d[\d.,]*\s*€/g)).toBeNull();
  expect(new Set(alturas.filter((x) => x !== "3px")).size, "la altura de las barras los contaría").toBe(1);
});

test("el dedo recorre las barras sin cambiar de pestaña ni cerrar la hoja", async ({ page }) => {
  await abre(page);
  const r = await pregunta(page, "llego"), barras = r.locator(".ch-barras");
  await expect(barras).toHaveAttribute("aria-valuenow", "1");
  await page.waitForTimeout(700); // el hilo sube solo hasta la pregunta
  const b = await barras.boundingBox(), y = b.y + b.height / 2, cdp = await page.context().newCDPSession(page);
  const dedo = (type, x) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  await dedo("touchStart", b.x + b.width - 6);
  await expect(barras).toHaveAttribute("aria-valuenow", "9");
  for (let i = 1; i <= 10; i++) await dedo("touchMove", b.x + b.width - 6 - (b.width - 12) * i / 10);
  await expect(barras).toHaveAttribute("aria-valuenow", "1");
  await dedo("touchMove", b.x + b.width * 0.5);
  await expect(barras).toHaveAttribute("aria-valuenow", "5");
  await dedo("touchEnd");
  await expect(hoja(page)).toBeVisible();
  await expect(page.locator(".botnav-tab.active")).toHaveAttribute("data-tour", "inicio");
});
/* La cola mide como en la maqueta: nada en el mes más barato, del todo en el más caro. Con valor/máximo el barato salía a dos tercios. */
test("la cola se eriza del mes más barato al más caro", async ({ page }) => {
  await abre(page);
  const r = await pregunta(page, "dinero"), barras = r.locator(".ch-barras");
  await page.waitForTimeout(700);
  const b = await barras.boundingBox(), cdp = await page.context().newCDPSession(page), cuantas = await barras.locator("i").count();
  const en = (type, i) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: b.x + b.width * (i + .5) / cuantas, y: b.y + b.height / 2 }] });
  const giro = () => page.locator(".ch-ella .ard-cola").evaluate((el) => +(el.style.transform.match(/-?[\d.]+/) || [NaN])[0]);
  // De alisada (7 grados) a erizada (-6). En Supermercado, octubre (190,07) es el más barato; noviembre (201,33), intermedio; septiembre (210,40), el más caro.
  // Se empieza por el caro: parada ya está a 7 y el primer paso no diría nada.
  await en("touchStart", 8); await expect.poll(giro).toBe(-6);
  await en("touchMove", 9); await expect.poll(giro).toBe(7);
  await en("touchMove", 10); await expect.poll(giro).toBeCloseTo(-0.2, 1);
  await en("touchMove", 7); await expect.poll(giro, "un mes vacío").toBe(7);
  await en("touchEnd");
});
/* Una sola burbuja: la frase del banco, al pie. Si acaba en rojo, además se dice arriba. */
for (const [caso, mas, arriba, abajo] of [
  ["con saldo", {}, /^Sí, /, /CaixaBank acabarías/],
  ["en rojo", { accounts: [{ ...CUENTA, value: 100 }] }, /^Por tu límite sí, .* Ojo: CaixaBank acabaría en números rojos\.$/, /^Ojo: .*CaixaBank acabaría en -/],
  ["en rojo y sin límite", { budget: 0, accounts: [{ ...CUENTA, value: 100 }] }, / Ojo: CaixaBank acabaría en números rojos\.$/, /^Ojo: .*CaixaBank acabaría en -/],
]) test("«¿Llego a fin de mes?», una burbuja y el banco al pie: " + caso, async ({ page }) => {
  await abre(page, cartera(mas));
  const r = await pregunta(page, "llego");
  await expect(r.locator(".ch-dice")).toHaveCount(1);
  await expect(r.locator(".ch-dice")).toHaveText(arriba);
  await expect(pie(r)).toHaveText(abajo);
  await expect(pie(r)).toBeVisible();
  if (caso === "con saldo") expect(await r.locator(".ch-nota").innerText()).toMatch(/ya están apartados\. .*acabarías/);
  else expect(await pie(r).evaluate((e) => +getComputedStyle(e).fontWeight)).toBeGreaterThanOrEqual(600);
});
test("lo que escribes y no encuentra va en burbuja y sin «Creo que buscas esto:»; si propone algo, con él", async ({ page }) => {
  await abre(page);
  const burbuja = (l) => l.evaluate((e) => { const c = getComputedStyle(e); return [c.backgroundColor, c.borderRadius, c.borderTopWidth, c.paddingLeft, c.fontSize]; });
  const como = await burbuja((await pregunta(page, "llego")).locator(".ch-dice"));
  const escribe = async (txt) => { await hoja(page).locator(".aely-help-q").fill(txt); await hoja(page).locator(".aely-help-send").tap(); };
  const resp = hoja(page).locator(".aely-help-answer").last();
  await escribe("¿Compro acciones?");
  await expect(resp.locator(".aely-help-phrase")).toHaveText("No lo tengo claro. Elige un tema o explica qué querías hacer.");
  await expect(resp).not.toContainText("Creo que buscas");
  expect(await burbuja(resp.locator(".aely-help-phrase"))).toEqual(como);
  await expect(hoja(page).locator(".aely-help-topic").first()).toBeVisible();
  await escribe("metas y deudas");
  await expect(resp).toContainText("Creo que buscas esto:");
  expect(await burbuja(resp.locator(".aely-help-phrase"))).toEqual(como);
});
test("se cierra con atrás y ella vuelve a su círculo; escrita a mano, la pregunta es la misma", async ({ page }) => {
  await abre(page);
  await ardilla(page).tap();
  await hoja(page).locator("#help-question").fill("en que se me va el dinero");
  await hoja(page).locator(".aely-help-send").tap();
  await expect(ultima(page).locator(".ch-barras")).toBeVisible();
  await page.evaluate(() => history.back());
  await expect(hoja(page)).toHaveCount(0);
  await expect(page.locator(".ch-vuelo")).toHaveCount(0);
  await expect(ardilla(page)).toBeVisible();
  expect(await ardilla(page).evaluate((el) => [...el.querySelectorAll("*")].concat(el).every((x) => getComputedStyle(x).visibility !== "hidden" && +getComputedStyle(x).opacity > 0))).toBe(true);
});

for (const [lang, theme] of [["es", "green"], ["en", "light"], ["ca", "cyber"]]) test(`con la letra «Enorme» a 360 px cabe todo (${lang}, ${theme})`, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  // En enero, con la cuenta en rojo: los textos más largos («diciembre 2026» y los dos avisos).
  await abre(page, cartera({ accounts: [{ ...CUENTA, value: 100 }], expenses: cartera().expenses.concat(g("2026-12-20", 30, "suscripciones"), g("2027-01-05", 20, "super")) }), { lang, theme, textSize: "huge" }, "2027-01-23T12:00:00+01:00");
  await ardilla(page).tap();
  await expect(hoja(page)).toBeVisible();
  for (const id of ["dinero", "llego", "semana"]) {
    const r = await pregunta(page, id);
    if (id === "dinero") await expect(r.locator(".ch-dice")).toContainText("2026");
    if (id === "llego") await expect(pie(r)).toContainText("CaixaBank");
    const mal = await hoja(page).evaluate((h) => {
      const w = document.documentElement.clientWidth, out = [];
      h.querySelectorAll(".ch-dice,.ch-yo,.ch-tarj,.ch-tarj *,.ch-chip,.aely-help-composer *").forEach((e) => {
        const r = e.getBoundingClientRect();
        if (r.width && (r.left < -0.5 || r.right > w + 0.5 || (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline"))) out.push(e.className + ": " + e.textContent.slice(0, 40));
      });
      h.querySelectorAll(".ch-chip,.aely-help-x,.aely-help-send").forEach((e) => { if (e.getBoundingClientRect().height < 43.5) out.push("dedo: " + e.className); });
      return out;
    });
    expect(mal, id).toEqual([]);
  }
  // Y lo que escribes y no encuentra, que ahora va en burbuja.
  await hoja(page).locator(".aely-help-q").fill("xyzzy");
  await hoja(page).locator(".aely-help-send").tap();
  const caja = await hoja(page).locator(".aely-help-answer").last().locator(".aely-help-phrase").boundingBox();
  expect(caja.x).toBeGreaterThanOrEqual(0); expect(caja.x + caja.width).toBeLessThanOrEqual(360.5);
});
