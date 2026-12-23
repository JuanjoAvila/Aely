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
async function abre(page, st = cartera(), settings = {}, hora = "2026-12-23T12:00:00+01:00") {
  await installFixtureClock(page, Date.parse(hora));
  await seedLoggedInDashboard(page, { ...st, settings: { autoPrices: false, theme: "green", lang: "es", globito: true, ...settings },
    __cloudRows: { expenses: st.expenses.map((e) => ({ id: e.id, user_id: "e2e-user", fecha: e.date, comercio: e.merchant, importe: e.amount, cat: e.category, source: "manual", _e2ePullVisible: true })) } });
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
      expect(ct(nota.match(/Los (.*?) de recibos que faltan ya están apartados\.$/)[1])).toBe(3290 + 4550 + 31025 + 1840);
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
    const sube = await lee(negrita(r)), nov = await lee(cifra), meses = { "2026-11": nov };
    await barras.focus();
    for (const ym of ["2026-10", "2026-09"]) { await page.keyboard.press("ArrowLeft"); meses[ym] = await lee(cifra); }
    await page.keyboard.press("ArrowLeft");
    await expect(cifra, "de agosto no hay movimientos").toHaveText("—");
    for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
    meses["2026-12"] = await lee(cifra);
    expect(sube).toBe(meses["2026-11"] - meses["2026-09"]);
    await cierra(page);
    await pestana(page, "gastos");
    await gastosSeccion(page, "cats");
    for (const ym of ["2026-12", "2026-11", "2026-10", "2026-09"]) {
      const mes = gastosRoot(page).locator(`.gx-mes[data-ym="${ym}"]`);
      if ((await mes.getAttribute("aria-pressed")) !== "true") await gastosTocaMes(mes);
      await expect(mes).toHaveAttribute("aria-pressed", "true");
      await expect.poll(() => lee(gastosRoot(page).locator('.v4-gastos-cat[data-cat="suscripciones"] .v4-gastos-cat-amt')), { message: ym }).toBe(meses[ym]);
    }
  });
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
  await expect(r).not.toContainText("subido es");
  expect(await lee(r.locator(".ch-cifra"))).toBe(4567);
});
test("sin red contesta lo mismo, y preguntar no cambia la cartera", async ({ page, context }) => {
  await abre(page);
  const inicio = await lee(page.locator(".page-live .v42-cycle-amount .num").first());
  const foto = () => page.evaluate(() => { const s = mcLoadRaw(mcStateKey()); return JSON.stringify([s.budget, s.accounts, s.fixed, (s.expenses || []).map((e) => [e.id, e.amount, e.category]).sort()]); });
  // El chat no se ha pedido aún: sin red tiene que darlo la copia que deja el service worker al instalarse.
  await page.waitForFunction(async () => !!(await caches.match("./chat.js", { ignoreSearch: true })));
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
  await abre(page, cartera(), { lang, theme, textSize: "huge" });
  await ardilla(page).tap();
  await expect(hoja(page)).toBeVisible();
  for (const id of ["dinero", "llego", "semana"]) {
    await pregunta(page, id);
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
});
