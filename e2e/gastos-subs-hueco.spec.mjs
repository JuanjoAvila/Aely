import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosRoot, gastosSeccion } from "./fixtures.mjs";

/* LA PÁGINA ACABA DONDE ACABA LO QUE HAY (23/12/2026). En Suscripciones, con una sola, al bajar del todo quedaba vacío casi
   el 40 % de la pantalla: la lista reservaba 330 px. Aquí se mide lo que sobra entre lo último que se ve y el final de la
   página, quitado el hueco de la barra, y que al pasar a un mes con menos la página baje suave, sin saltos.
   Reloj de las fixtures: 26/9/2026. Noviembre de 2026 ocupa 6 semanas y febrero de 2027, 4. */

const SOBRA = 12;      // el aire de la última fila
const sub = (id, name, day, x) => Object.assign({ id, name, amount: 9.99, freq: "mes", day, account: "trade_republic", category: "suscripciones" }, x);
const subs = (n, x) => Array.from({ length: n }, (_, i) => sub("s" + i, "Servicio " + (i + 1), 1 + i * 2, x));
const base = {
  __seedOnce: true, budget: 1000, bankTx: [], flows: [], oneoffs: [], debts: [], goals: [], subsDentro: [],
  settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["trade_republic"] },
  accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "ambos", spendFrom: true }],
  expenses: [{ id: "g1", date: "2026-09-20T12:00:00Z", amount: 12, category: "otros", merchant: "Tienda", source: "ob", ent: "trade_republic" }],
};
// Una de todos los meses y once que solo se cobran en noviembre: el mes largo tiene 12 y los de al lado, 1.
const LARGO = [sub("m", "Mensual", 10)].concat(subs(11, { freq: "anual", months: [11] }));

test.beforeEach(async ({ page }) => { await installFixtureClock(page); });

async function abre(page, overrides, tab = "gastos") {
  await seedLoggedInDashboard(page, { ...base, ...overrides });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator(`.botnav-tab[data-tour="${tab}"]`).click();
  await expect(page.locator(`.page-scroll-host[data-pag="${tab}"]`)).toBeVisible();
}
const panel = (page) => gastosRoot(page).locator('[data-gx-secc="subs"]');
const titulo = (page) => panel(page).getByTestId("sub-lista").locator("h2");
async function abreSubs(page, fixed) {
  await abre(page, { fixed });
  await gastosSeccion(page, "subs");
  if (fixed.length) await expect(panel(page).locator('[data-cal][data-listo="1"]')).toBeVisible();
  else await expect(panel(page).locator(".cs-vacio")).toBeVisible();
}
async function pasa(page, hacia, mes) {
  await panel(page).getByRole("button", { name: hacia > 0 ? "Mes siguiente" : "Mes anterior" }).evaluate((e) => e.click());
  await expect(titulo(page)).toHaveText(mes);
}
/** Baja del todo y mide, en px: lo que se puede bajar y lo que sobra bajo lo último que se ve, sin contar el hueco de la barra. */
async function mide(page) {
  let antes = null;
  await expect.poll(async () => {
    const m = await page.evaluate(() => {
      const h = document.querySelector(".page-scroll-host"), marco = h.getBoundingClientRect();
      h.scrollTop = h.scrollHeight;
      let fin = -Infinity;
      for (const e of h.querySelectorAll("*")) {
        if (!e.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true })) continue;
        const cs = getComputedStyle(e); if (cs.position === "fixed" || cs.position === "sticky") continue;
        const pinta = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || /^(svg|img|canvas|input)$/i.test(e.tagName)
          || cs.backgroundColor !== "rgba(0, 0, 0, 0)" || cs.backgroundImage !== "none" || parseFloat(cs.borderBottomWidth) > 0;
        if (!pinta) continue;
        // Lo que un padre recorta (un plegable cerrado) no se ve aunque tenga alto.
        let b = e.getBoundingClientRect().bottom, alto = e.getBoundingClientRect().height;
        for (let p = e.parentElement; p && p !== h; p = p.parentElement) if (getComputedStyle(p).overflowY !== "visible") { const r = p.getBoundingClientRect(); b = Math.min(b, r.bottom); alto = Math.min(alto, r.height); }
        if (alto > 0) fin = Math.max(fin, b);
      }
      const barra = parseFloat(getComputedStyle(h).paddingBottom);
      return { baja: Math.round(h.scrollHeight - h.clientHeight), vacio: Math.round(marco.bottom - fin), sobra: Math.round(marco.bottom - fin - barra), alto: Math.round(marco.height) };
    });
    const igual = JSON.stringify(m) === JSON.stringify(antes); antes = m; return igual;
  }, { intervals: [120], timeout: 8000 }).toBe(true);
  test.info().annotations.push({ type: "hueco", description: JSON.stringify(antes) });
  return antes;
}
/** Si se puede bajar, es porque lo que hay no cabe: al final no sobra nada. */
const acaba = (m) => expect(m.baja <= 1 || m.sobra <= SOBRA, `baja ${m.baja} px y sobran ${m.sobra}`).toBe(true);

for (const width of [412, 360]) test.describe(`a ${width} de ancho`, () => {
  test.use({ viewport: { width, height: width === 412 ? 915 : 640 }, hasTouch: true });

  for (const n of [0, 1, 12]) test(`${n} suscripciones: al bajar del todo no sobra página`, async ({ page }) => {
    await abreSubs(page, subs(n));
    acaba(await mide(page));
    if (!n) return;
    await pasa(page, 1, "Octubre"); acaba(await mide(page));        // 5 semanas
    await pasa(page, 1, "Noviembre"); acaba(await mide(page));      // 6
    await pasa(page, 1, "Diciembre"); await pasa(page, 1, "Enero");
    await pasa(page, 1, "Febrero"); acaba(await mide(page));        // 4
  });

  test("con el dedo, de un mes largo a uno corto: no se queda el alto del largo y la página baja sin saltos", async ({ page }) => {
    await abreSubs(page, LARGO);
    await pasa(page, 1, "Octubre");
    const corto = await mide(page);
    await pasa(page, 1, "Noviembre");
    // Todo lo abajo que se puede con el calendario todavía al alcance del dedo.
    const y = await page.evaluate(() => {
      const h = document.querySelector(".page-scroll-host"), c = h.querySelector("[data-cal]"), cab = h.querySelector(".gx-head");
      h.scrollTop += c.getBoundingClientRect().bottom - innerHeight * 0.45;
      return cab.getBoundingClientRect().bottom;
    });
    await page.waitForTimeout(500);
    const antes = await page.evaluate(() => { const h = document.querySelector(".page-scroll-host"); return h.scrollTop; });
    expect(antes).toBeGreaterThan(corto.baja + 60);
    await page.evaluate(() => {
      const h = document.querySelector(".page-scroll-host"), c = h.querySelector("[data-cal]"), l = h.querySelector(".cs-lista"); window.__f = [];
      const paso = (t) => { window.__f.push({ t, y: c.getBoundingClientRect().top, st: h.scrollTop, op: +getComputedStyle(l).opacity, n: l.querySelectorAll(".cs-fila").length }); window.__raf = requestAnimationFrame(paso); };
      window.__raf = requestAnimationFrame(paso);
    });
    const c = await panel(page).getByTestId("sub-cal").boundingBox(), py = c.y + c.height - 40;
    expect(py).toBeGreaterThan(y);
    const cdp = await page.context().newCDPSession(page), dedo = (type, x) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: x == null ? [] : [{ x, y: py }] });
    const x0 = c.x + c.width * 0.85;
    await dedo("touchStart", x0);
    for (let i = 1; i <= 12; i++) { await dedo("touchMove", x0 - i * 20); await page.waitForTimeout(16); }
    await dedo("touchEnd");
    await expect(titulo(page)).toHaveText("Diciembre");
    await page.waitForTimeout(1200);
    const f = await page.evaluate(() => { cancelAnimationFrame(window.__raf); return window.__f; });
    const recorre = f[f.length - 1].y - f[0].y;
    let salto = 0, atras = 0, ms = 0;
    for (let i = 1; i < f.length; i++) { const d = f[i].y - f[i - 1].y; if (d > salto) { salto = d; ms = f[i].t - f[i - 1].t; } atras = Math.min(atras, d); }
    const mov = f.filter((q, i) => i && Math.abs(q.y - f[i - 1].y) > 0.3).length;
    expect(recorre).toBeGreaterThan(60);
    // Repartido en muchos cuadros y siempre hacia el mismo lado: ni un golpe ni un rebote.
    expect(mov).toBeGreaterThan(8);
    expect(salto).toBeLessThan(recorre * 0.35);
    expect(atras).toBeGreaterThan(-1);
    const fin = await mide(page);
    acaba(fin); expect(Math.abs(fin.baja - corto.baja)).toBeLessThanOrEqual(1);
  });

  // La escucha del fin se gastaba con el primer dedo que se iba, y la lista se quedaba con el alto del mes largo (24/12/2026).
  for (const como of ["soltados", "cancelados"]) test(`dos dedos en la misma fila, ${como}: la página baja cuando no queda ninguno`, async ({ page }) => {
    await abreSubs(page, LARGO);
    await pasa(page, 1, "Octubre");
    const corto = await mide(page);
    await pasa(page, 1, "Noviembre"); await mide(page);
    const p = await page.evaluate(() => {
      const barra = document.querySelector(".botnav").getBoundingClientRect().top;
      for (const f of [...document.querySelectorAll('[data-gx-secc="subs"] .cs-fila')].reverse()) {
        const r = f.getBoundingClientRect(), y = r.top + r.height / 2; if (r.bottom > barra - 20) continue;
        for (let x = r.left + 8; x < r.right - 60; x += 8) { const e = document.elementFromPoint(x, y); if (e && f.contains(e) && e === document.elementFromPoint(x + 50, y)) return { x, y }; }
      }
    });
    expect(p, "hay una fila donde caben los dos dedos").toBeTruthy();
    const cdp = await page.context().newCDPSession(page), uno = { x: p.x, y: p.y, id: 1 }, dos = { x: p.x + 50, y: p.y, id: 2 };
    const dedos = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    const estado = () => page.evaluate(() => ({ alto: document.querySelector(".cs-lista").style.minHeight !== "", y: Math.round(document.querySelector(".page-scroll-host").scrollTop) }));
    await dedos("touchStart", uno); await dedos("touchStart", uno, dos);
    await pasa(page, 1, "Diciembre"); await page.waitForTimeout(700);
    const puesto = await estado(); expect(puesto.alto, "con los dedos puestos, espera").toBe(true); expect(puesto.y).toBeGreaterThan(corto.baja + 60);
    if (como === "soltados") { await dedos("touchEnd", dos); await page.waitForTimeout(700); expect(await estado(), "queda un dedo: sigue esperando").toEqual(puesto); await dedos("touchEnd"); }
    else await dedos("touchCancel");
    await expect.poll(async () => (await estado()).alto, { timeout: 3000 }).toBe(false);
    const fin = await mide(page);
    acaba(fin); expect(Math.abs(fin.baja - corto.baja)).toBeLessThanOrEqual(1);
  });
});

test.describe("Plan", () => {
  test.use({ viewport: { width: 412, height: 915 }, hasTouch: true });
  const deuda = (i) => ({ id: "d" + i, ent: "sabadell", name: "Préstamo " + i, value: 900, original: 1200, monthly: 100, amort: 100, months: 9, day: 5, account: "trade_republic" });
  const meta = (i) => ({ id: "m" + i, name: "Meta " + i, emoji: "🎯", target: 1000, saved: 200, monthly: 50, deadline: null, done: false });
  const lista = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  for (const [seg, da] of [["deudas", (n) => ({ debts: lista(n, deuda) })], ["metas", (n) => ({ goals: lista(n, meta) })],
    ["recibos", (n) => ({ fixed: lista(n, (i) => sub("r" + i, "Recibo " + i, 1 + i * 2, { category: "luz" })) })]])
    for (const n of [0, 1, 12]) test(`${seg}, ${n}: al bajar del todo no sobra página`, async ({ page }) => {
      await abre(page, { fixed: [], ...da(n) }, "plan");
      const b = page.locator(`.v4-plan-tabs [data-seg="${seg}"]`); if (await b.count()) await b.click();
      await page.waitForTimeout(500);
      acaba(await mide(page));
    });
});
