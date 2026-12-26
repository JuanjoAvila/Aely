import { test, expect, devices } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* LOS PASOS DE CAIXABANK E IMAGIN (26/12/2026). Desde un móvil, su página abre la app y la vuelta a la web sale bloqueada: antes de
   abrirla sale una hoja que dice cómo evitarlo. Aquí, lo que importa: que salga solo con esos dos bancos y solo en un móvil,
   que hasta tocar «Abrir el banco» no se pida ningún permiso, que ese toque llegue al banco, y que «Ahora no» no toque nada. */
const BANCO = "https://banco.invalid/permiso";
const hace = (h) => new Date(Date.now() - h * 3600000).toISOString();
const en = (d) => new Date(Date.now() + d * 86400000).toISOString();
const link = (aspsp_name, uid) => ({ aspsp_name, aspsp_country: "ES", iban: uid, status: "expired", valid_until: en(-2), last_sync: hace(50), accounts: [{ uid }] });
const LINKS = [link("CaixaBank", "a1"), link("Banco de Sabadell", "a2")];
const ASPSPS = ["Banco de Sabadell", "CaixaBank", "imagin", "BBVA"].map((name) => ({ name, country: "ES" }));
const hoja = (page) => page.locator(".askback").filter({ has: page.getByTestId("banco-pasos") });
const sigue = (page) => hoja(page).locator(".btn-primary");
const fila = (page, n) => page.locator(`.v4-banks-push .bk-row[data-aspsp="${n}"]`);

async function entra(page, extra = {}) {
  const pedidos = [];
  await page.route("https://banco.invalid/**", (r) => r.fulfill({ contentType: "text/html", body: "<title>banco</title>" }));
  await page.exposeFunction("__pide", (n) => { pedidos.push(n); });
  await seedLoggedInDashboard(page, Object.assign({
    __cloudRows: { bank_links: LINKS }, __cloudFns: { "bank-aspsps": { data: { ok: true, aspsps: ASPSPS }, error: null } },
    hasBankLink: true, accounts: [{ id: "c", ent: "caixabank", name: "Cuenta", value: 100 }],
    settings: { autoPrices: false, theme: "green", lang: "es" },
  }, extra));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await page.evaluate((url) => { cloud.bankConnect = async (n) => { await window.__pide(n); return { ok: true, url }; }; }, BANCO);
  return pedidos;
}
async function misBancos(page) {
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: { focus: null } })));
  await expect(page.locator(".v4-banks-push")).toHaveClass(/open/, { timeout: 10_000 });
  await expect(fila(page, "CaixaBank")).toBeVisible();
}
const conectar = (page) => page.locator('.v4-banks-push [data-act="bk-conectar"]').click();
const tocaCaixa = (page) => page.locator('.bk-pick [data-bk-tile="caixabank"]').click();
const renueva = (page, n) => fila(page, n).getByRole("button", { name: "Renovar" }).click();

test("Android: «Conectar» enseña los pasos; «Ahora no» no pide nada y «Abrir el banco» lleva al banco", async ({ page }) => {
  const pedidos = await entra(page);
  await misBancos(page);
  await conectar(page);
  await tocaCaixa(page);
  await expect(hoja(page)).toContainText("Conectar CaixaBank");
  await expect(hoja(page).locator("[data-camino]").first()).toHaveAttribute("data-camino", "movil");
  await expect(hoja(page).locator("ol li")).toHaveCount(3);
  await expect(hoja(page).locator("svg")).toBeVisible();
  await hoja(page).locator(".btn-ghost").click();
  await expect(hoja(page)).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(pedidos, "sin permiso pedido").toEqual([]);
  await expect(page.locator(".bk-pick"), "se vuelve a donde estaba").toBeVisible();
  await tocaCaixa(page);
  await sigue(page).click();
  await page.waitForURL(BANCO);
  expect(pedidos).toEqual(["CaixaBank"]);
});

test("Android: imagin, desde «Otro banco»", async ({ page }) => {
  const pedidos = await entra(page);
  await misBancos(page);
  await conectar(page);
  await page.locator('.bk-pick [data-bk-tile="otro"]').click();
  await page.locator(".bk-pick-row").filter({ hasText: "imagin" }).click();
  await expect(hoja(page)).toContainText("Conectar imagin");
  await sigue(page).click();
  await page.waitForURL(BANCO);
  expect(pedidos).toEqual(["imagin"]);
});

test("Android: «Renovar» desde la ficha: Atrás la deja abierta, y seguir llega al banco", async ({ page }) => {
  const pedidos = await entra(page);
  await misBancos(page);
  await fila(page, "CaixaBank").click();
  const ficha = page.locator('.v4-sheet').filter({ has: page.getByRole("button", { name: "Quitar" }) }).last();
  await ficha.getByRole("button", { name: "Renovar" }).click();
  await expect(hoja(page)).toBeVisible();
  await page.goBack();
  await expect(hoja(page)).toHaveCount(0);
  await expect(ficha).toBeVisible();
  await ficha.getByRole("button", { name: "Renovar" }).click();
  await sigue(page).click();
  await page.waitForURL(BANCO);
  expect(pedidos).toEqual(["CaixaBank"]);
});

test("Android: el aviso de Cartera también los enseña", async ({ page }) => {
  const pedidos = await entra(page, { bankIssues: [{ aspsp: "imagin", ent: "imagin", kind: "expired" }] });
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  await page.locator(".v4-bank-issue-cta").click();
  await expect(hoja(page)).toContainText("Conectar imagin");
  expect(pedidos).toEqual([]);
  await sigue(page).click();
  await page.waitForURL(BANCO);
  expect(pedidos).toEqual(["imagin"]);
});

test("Android: con otro banco no sale, va directo", async ({ page }) => {
  const pedidos = await entra(page);
  await misBancos(page);
  await renueva(page, "Banco de Sabadell");
  await page.waitForURL(BANCO);
  expect(pedidos).toEqual(["Banco de Sabadell"]);
});

for (const textSize of ["normal", "huge"]) test("cabe en 360 × 640, letra " + textSize + ": diez líneas o menos, y los dos botones a la vista", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await entra(page, { settings: { autoPrices: false, theme: "green", lang: "es", textSize } });
  await misBancos(page);
  await renueva(page, "CaixaBank");
  await expect(sigue(page)).toBeInViewport({ ratio: 1 });
  await expect(hoja(page).locator(".btn-ghost")).toBeInViewport({ ratio: 1 });
  const m = await hoja(page).evaluate((el) => {
    const s = el.querySelector(".tabsheet"), txt = el.querySelector('svg text').getBBox();
    return { ancho: s.scrollWidth - s.clientWidth, frases: el.querySelectorAll(".ts-title,.ts-hint,b,.hint").length, rotulo: txt.x + txt.width };
  });
  expect(m.ancho).toBe(0);
  expect(m.frases).toBeLessThanOrEqual(10);
  // El rótulo del dibujo no pisa su casilla (206).
  expect(m.rotulo).toBeLessThan(204);
});

test("sin la pieza: lo dice, no pide permiso, y reintentar con red la abre", async ({ page, context }) => {
  const pedidos = await entra(page);
  await page.waitForFunction(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller), null, { timeout: 30_000 });
  await misBancos(page);
  await page.evaluate(async () => { for (const k of await caches.keys()) await (await caches.open(k)).delete("./banco-pasos.js"); });
  await context.setOffline(true);
  await renueva(page, "CaixaBank");
  await expect(page.locator(".askback")).toBeVisible({ timeout: 20_000 });
  await expect(hoja(page)).toHaveCount(0);
  await context.setOffline(false);
  await page.locator(".askback .btn-primary").click();
  await expect(hoja(page)).toBeVisible({ timeout: 20_000 });
  expect(pedidos).toEqual([]);
});

test.describe("iPhone", () => {
  test.use({ userAgent: devices["iPhone 13"].userAgent });
  test("va primero el ordenador, y su menú se dice sin prometerlo", async ({ page }) => {
    await entra(page);
    await misBancos(page);
    await renueva(page, "CaixaBank");
    await expect(hoja(page).locator("[data-camino]").first()).toHaveAttribute("data-camino", "ordenador");
    await expect(hoja(page).locator('[data-camino="movil"]')).toContainText("aún no lo hemos comprobado");
    await expect(hoja(page).locator("svg")).toHaveCount(0);
  });
});

test.describe("ordenador", () => {
  test.use({ userAgent: devices["Desktop Chrome"].userAgent });
  test("no sale: va directo al banco", async ({ page }) => {
    const pedidos = await entra(page);
    await misBancos(page);
    await renueva(page, "CaixaBank");
    await page.waitForURL(BANCO);
    expect(pedidos).toEqual(["CaixaBank"]);
  });
});
