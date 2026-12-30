import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosRoot, gastosSeccion } from "./fixtures.mjs";

/* TIRAR DE ARRIBA ABAJO CAMBIA DE SECCIÓN TAMBIÉN DESDE EL CALENDARIO (23/12/2026). Tras pasar de mes con el dedo, el tirón
   «se bloqueaba»: el dedo seguía encima del calendario, que se lo quedaba entero. Aquí se tira con toques de verdad desde el
   calendario, la cabecera y la lista, en el mes de hoy, uno pasado y uno futuro, llegando con flecha y con el dedo; y pasar de
   mes de lado sigue siendo solo eso. Reloj de las fixtures: 26/9/2026. */

const sub = (id, name, day) => ({ id, name, amount: 9.99, freq: "mes", day, account: "trade_republic", category: "suscripciones" });
const base = {
  __seedOnce: true, budget: 1000, bankTx: [], flows: [], oneoffs: [], debts: [], goals: [], subsDentro: [],
  settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["trade_republic"] },
  accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "ambos", spendFrom: true }],
  fixed: [sub("a", "Servicio uno", 10), sub("b", "Servicio dos", 28)],
  expenses: ["07-10", "08-10", "09-10"].map((d, i) => ({ id: "g" + i, date: `2026-${d}T12:00:00Z`, amount: 9.99, category: "suscripciones", merchant: "Servicio uno", source: "ob", ent: "trade_republic" })),
};
const MES = { "-1": "Agosto", 1: "Octubre" };
test.use({ viewport: { width: 412, height: 915 }, hasTouch: true });

const panel = (page) => gastosRoot(page).locator('[data-gx-secc="subs"]');
const cal = (page) => panel(page).getByTestId("sub-cal");
const titulo = (page) => panel(page).getByTestId("sub-lista").locator("h2");
const secc = (page) => gastosRoot(page).getAttribute("data-secc");
test.beforeEach(async ({ page }) => {
  await installFixtureClock(page);
  await seedLoggedInDashboard(page, base);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(page.locator('.page-scroll-host[data-pag="gastos"]')).toBeVisible();
  await subs(page);
});
async function subs(page) {
  await gastosSeccion(page, "subs");
  await expect(panel(page).locator('[data-cal][data-listo="1"]')).toBeVisible();
  await page.waitForTimeout(500);
}
/** Un dedo de verdad por los puntos dados. */
async function dedo(page, puntos) {
  const cdp = await page.context().newCDPSession(page), manda = (type, p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
  await manda("touchStart", puntos[0]);
  for (const p of puntos.slice(1)) { await manda("touchMove", p); await page.waitForTimeout(16); }
  await manda("touchEnd"); await cdp.detach();
}
const recta = (x, y, dx, dy, n = 12) => Array.from({ length: n + 1 }, (_, i) => [x + (dx * i) / n, y + (dy * i) / n]);
const ZONAS = {
  calendario: async (page) => { const b = await cal(page).boundingBox(); return [b.x + b.width / 2, b.y + b.height * 0.45]; },
  // Encima de un día que se toca: es lo que el dedo encuentra al pasar de mes.
  "un día": async (page) => { const b = await cal(page).locator("[data-d]").first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; },
  cabecera: async (page) => { const b = await gastosRoot(page).locator(".gx-head").boundingBox(); return [b.x + b.width / 2, b.y + b.height * 0.4]; },
  lista: async (page) => { const b = await titulo(page).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; },
};
/** Tira desde cada sitio y dice en cuáles cambia de sección; vuelve a Suscripciones después de cada uno. */
async function tira(page, mes) {
  const va = {};
  for (const [z, donde] of Object.entries(ZONAS)) {
    if (mes) await mes();
    expect(await page.evaluate(() => document.querySelector(".track-nativo, .page-scroll-host").scrollTop)).toBeLessThanOrEqual(2);
    const [x, y] = await donde(page); await dedo(page, recta(x, y, 0, 160));
    await page.waitForTimeout(400);
    va[z] = (await secc(page)) === "movs";
    await subs(page);
  }
  return va;
}
const TODAS = { calendario: true, "un día": true, cabecera: true, lista: true };
async function pasaCon(page, como, hacia) {
  const era = await titulo(page).textContent();
  if (como === "flecha") await cal(page).getByRole("button", { name: hacia > 0 ? "Mes siguiente" : "Mes anterior" }).tap();
  else { const b = await cal(page).boundingBox(); await dedo(page, recta(b.x + b.width / 2 + hacia * 120, b.y + b.height * 0.6, -hacia * 240, 0)); }
  await expect(titulo(page)).not.toHaveText(era); await page.waitForTimeout(300);
  expect(await secc(page)).toBe("subs");
}

test("en el mes de hoy: tirar cambia de sección desde cualquier sitio", async ({ page }) => {
  expect(await tira(page)).toEqual(TODAS);
});
for (const como of ["flecha", "dedo"]) for (const hacia of [-1, 1]) test(`tras pasar a ${MES[hacia]} con ${como}: tirar sigue cambiando de sección`, async ({ page }) => {
  // El calendario se acuerda del mes al volver: solo se pasa si hace falta.
  const mes = async () => { if ((await titulo(page).textContent()) !== MES[hacia]) await pasaCon(page, como, hacia); };
  await mes(); await expect(titulo(page)).toHaveText(MES[hacia]);
  expect(await tira(page, mes)).toEqual(TODAS);
});

test("de lado pasa de mes, repartido en cuadros, y si el dedo se tuerce hacia abajo no cambia de sección", async ({ page }) => {
  const capa = () => page.evaluate(() => {
    const e = document.querySelector('[data-gx-secc="subs"]'); window.__f = [];
    const paso = (t) => { window.__f.push({ t, tr: e.style.transform }); window.__raf = requestAnimationFrame(paso); }; window.__raf = requestAnimationFrame(paso);
  });
  await capa();
  const b = await cal(page).boundingBox(), x = b.x + b.width * 0.8, y = b.y + b.height * 0.3;
  await dedo(page, recta(x, y, -120, 0, 8).concat(recta(x - 130, y + 15, -60, 170, 10)));
  await expect(titulo(page)).toHaveText("Octubre");
  await page.waitForTimeout(400);
  const f = await page.evaluate(() => { cancelAnimationFrame(window.__raf); return window.__f; });
  // La sección no se ha movido en ningún cuadro: el dedo era del calendario.
  expect(f.length).toBeGreaterThan(10);
  expect(f.filter((q) => /translate/.test(q.tr))).toEqual([]);
  expect(await secc(page)).toBe("subs");
});

test("un tirón corto vuelve a su sitio, sin tocar el día ni pasar de mes", async ({ page }) => {
  const [x, y] = await ZONAS["un día"](page), era = await titulo(page).textContent();
  await dedo(page, recta(x, y, 0, 30, 14)); await page.waitForTimeout(400);
  expect(await secc(page)).toBe("subs");
  await expect(cal(page).locator('[aria-pressed="true"]')).toHaveCount(0);
  await expect(titulo(page)).toHaveText(era);
  expect(await panel(page).evaluate((e) => e.style.transform)).toBe("");
});
