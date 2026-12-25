import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* PREGUNTAR EL CONCEPTO DE UN BIZUM ENVIADO (encargo 24/12/2026). Datos inventados.
   La hoja tiene que salir sola al aparecer el movimiento, una sola vez, y sin pisar lo escrito a mano. */
const dia = (n) => { const x = new Date(); x.setDate(x.getDate() - n); return x.toISOString().slice(0, 10) + "T12:00:00.000Z"; };
const biz = (id, extra = {}) => Object.assign({ id, date: dia(0), amount: 20, merchant: "Bizum a Marta", obName: "Bizum a Marta", category: "otros", source: "ob", ent: "trade_republic" }, extra);
const hoja = (page) => page.getByTestId("bizum-concepto");
const guardado = (page) => page.evaluate(() => Object.assign(JSON.parse(localStorage.getItem("micartera_v3") || "{}"), { expenses: JSON.parse(localStorage.getItem("micartera_v3_exp") || "[]") }));

async function abre(page, expenses) {
  await seedLoggedInDashboard(page, { expenses, __seedOnce: true });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
}

test("un Bizum enviado sin concepto: pregunta una vez y guarda lo escrito sin tocar importe, categoría ni fecha", async ({ page }) => {
  const b = biz("bza");
  await abre(page, [b]);
  await expect(hoja(page)).toBeVisible({ timeout: 10_000 });
  await expect(hoja(page)).toHaveCount(1);
  await expect(hoja(page)).toContainText("Bizum a Marta");
  await page.getByTestId("bizum-concepto-in").fill("cena inventada");
  await page.getByTestId("bizum-concepto-ok").click();
  await expect(hoja(page)).toHaveCount(0);
  await expect.poll(async () => ((await guardado(page)).expenses || []).find((e) => e.id === "bza")?.note).toBe("cena inventada");
  const e = (await guardado(page)).expenses.find((x) => x.id === "bza");
  expect(e.noteEdited).toBe(true);
  expect([e.amount, e.category, e.date]).toEqual([b.amount, b.category, b.date]);
  await page.reload();
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.waitForTimeout(1500);
  await expect(hoja(page)).toHaveCount(0);
});

test("a 412 px el importe sale entero en una línea, también con un nombre largo", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 915 });
  await abre(page, [biz("bzl", { amount: 1234.56, merchant: "Bizum a Maria Antonia Fernandez de la Vega Montalban", obName: "Bizum a Maria Antonia Fernandez de la Vega Montalban" })]);
  await expect(hoja(page)).toBeVisible({ timeout: 10_000 });
  const im = hoja(page).locator(".bz-c-fila .num");
  await expect(im).toHaveText(/1\.?234,56/);
  const m = await im.evaluate((el) => { const r = document.createRange(); r.selectNodeContents(el); return { lineas: new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size, der: el.getBoundingClientRect().right, ancho: innerWidth }; });
  expect(m.lineas).toBe(1);
  expect(m.der).toBeLessThanOrEqual(m.ancho);
});

test("«No lo sé» o cerrar: no se vuelve a preguntar al recargar", async ({ page }) => {
  await abre(page, [biz("bzb")]);
  await expect(hoja(page)).toBeVisible({ timeout: 10_000 });
  await page.getByTestId("bizum-concepto-no").click();
  await expect(hoja(page)).toHaveCount(0);
  await expect.poll(async () => Boolean(((await guardado(page)).bizumConcepto || {})["#bzb"])).toBe(true);
  await page.reload();
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.waitForTimeout(1500);
  await expect(hoja(page)).toHaveCount(0);

});

test("Escape cierra la hoja y no se vuelve a preguntar al recargar", async ({ page }) => {
  await abre(page, [biz("bzc")]);
  await expect(hoja(page)).toBeVisible({ timeout: 10_000 });
  await page.keyboard.press("Escape");
  await expect(hoja(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.waitForTimeout(1500);
  await expect(hoja(page)).toHaveCount(0);
});

test("tocar fuera de la hoja también la cierra y no vuelve", async ({ page }) => {
  await abre(page, [biz("bzd")]);
  await expect(hoja(page)).toBeVisible({ timeout: 10_000 });
  await page.getByTestId("bizum-concepto-fondo").click({ position: { x: 5, y: 5 } });
  await expect(hoja(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.waitForTimeout(1500);
  await expect(hoja(page)).toHaveCount(0);
});

test("varios Bizum: una sola hoja con todos", async ({ page }) => {
  await abre(page, [biz("m1"), biz("m2", { amount: 12, merchant: "Bizum a Leo", obName: "Bizum a Leo" }), biz("m3", { amount: 7, merchant: "BIZUM ENVIADO", obName: "BIZUM ENVIADO" })]);
  await expect(hoja(page)).toBeVisible({ timeout: 10_000 });
  await expect(hoja(page)).toHaveCount(1);
  await expect(page.getByTestId("bizum-concepto-in")).toHaveCount(3);
  const ins = page.getByTestId("bizum-concepto-in");
  await ins.nth(0).fill("regalo inventado");
  await page.getByTestId("bizum-concepto-ok").click();
  await expect(hoja(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.waitForTimeout(1500);
  await expect(hoja(page)).toHaveCount(0);
  const ex = (await guardado(page)).expenses;
  expect(ex.filter((e) => e.note === "regalo inventado")).toHaveLength(1);
});

test("un concepto escrito a mano no se pregunta ni se pisa; con concepto del banco tampoco pregunta", async ({ page }) => {
  await abre(page, [biz("h1", { note: "lo mío", noteEdited: true }), biz("h2", { amount: 9, note: "entradas" }), biz("h3", { amount: -15, merchant: "Bizum de Ana", obName: "Bizum de Ana" })]);
  await page.waitForTimeout(2500);
  await expect(hoja(page)).toHaveCount(0);
  const e = (await guardado(page)).expenses.find((x) => x.id === "h1");
  expect(e.note).toBe("lo mío");
});

test("descartado en otro móvil por la referencia del banco, con otro id: no pregunta", async ({ page }) => {
  const b = biz("local2", { extId: "tx-local2" });
  const k = "r|trade_republic|tx-local2";
  await seedLoggedInDashboard(page, { expenses: [b], bizumConcepto: { [k]: Date.now() }, __seedOnce: true });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.waitForTimeout(2500);
  await expect(hoja(page)).toHaveCount(0);
});

test("una marca i|ident de otro móvil no cierra una fila con otro id y sin extId", async ({ page }) => {
  const b = biz("local3");
  const k = 'i|["trade_republic","' + b.date.slice(0, 10) + '",20,"Bizum a Marta"]';
  await seedLoggedInDashboard(page, { expenses: [b], bizumConcepto: { [k]: Date.now() }, __seedOnce: true });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await expect(hoja(page)).toBeVisible({ timeout: 10_000 });
  await expect(hoja(page).locator('[data-bizum="local3"]')).toHaveCount(1);
});

test("dos Bizum gemelos sin ordinal: descartado uno en otro móvil (marca por identidad), el otro se sigue preguntando", async ({ page }) => {
  const a = biz("ga"), b = biz("gb");
  const k = 'i|["trade_republic","' + a.date.slice(0, 10) + '",20,"Bizum a Marta"]';
  await seedLoggedInDashboard(page, { expenses: [a, b], bizumConcepto: { [k]: Date.now(), "#ga": Date.now() }, __seedOnce: true });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await expect(hoja(page)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId("bizum-concepto-in")).toHaveCount(1);
  await expect(hoja(page).locator('[data-bizum="gb"]')).toHaveCount(1);
  await expect(hoja(page).locator('[data-bizum="ga"]')).toHaveCount(0);
});

test("guardar escribe la marca en bizumConcepto y deja reciboNo intacto", async ({ page }) => {
  await abre(page, [biz("c1")]);
  await expect(hoja(page)).toBeVisible({ timeout: 10_000 });
  await page.getByTestId("bizum-concepto-in").fill("cena");
  await page.getByTestId("bizum-concepto-ok").click();
  await expect(hoja(page)).toHaveCount(0);
  await expect.poll(async () => ((await guardado(page)).expenses.find((x) => x.id === "c1") || {}).note).toBe("cena");
  const st = await guardado(page);
  expect(st.reciboNo || []).toHaveLength(0);
  expect(Object.keys(st.bizumConcepto || {}).length).toBeGreaterThan(0);
});

test("convivencia PR 375: cargo en deudaPagoOk o en viaje.pagos no abre la hoja", async ({ page }) => {
  const a = biz("d1"), b = biz("v1", { amount: 30 });
  await seedLoggedInDashboard(page, {
    expenses: [a, b],
    reciboNo: ["deudaPagoOk|d1"],
    reciboNoAt: { "deudaPagoOk|d1": Date.now() },
    shared: [{ id: "g1", people: ["Yo", "Marta"], viaje: { desde: "2026-12-20", hasta: "2026-12-25", pagos: [{ id: "p1", bankId: "v1", de: "Yo", a: "Marta", amount: 30 }] } }],
    __seedOnce: true,
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await dismissNews(page);
  await page.waitForTimeout(2500);
  await expect(hoja(page)).toHaveCount(0);
});

test("si su fichero tarda, al abrir no sale ningún aviso; al llegar, pregunta", async ({ page }) => {
  let suelta; const espera = new Promise((r) => { suelta = r; });
  await page.context().route("**/bizum-concepto.js*", async (r) => { await espera; await r.continue(); });
  await abre(page, [biz("tarde")]);
  await page.waitForTimeout(1500);
  await expect(page.getByTestId("trozo-abriendo")).toHaveCount(0);
  await expect(page.getByTestId("trozo-medias")).toHaveCount(0);
  await expect(hoja(page)).toHaveCount(0);
  suelta();
  await expect(hoja(page)).toBeVisible({ timeout: 15_000 });
});
