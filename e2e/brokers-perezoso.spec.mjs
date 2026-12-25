import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* LOS PANELES DE BRÓKER VAN APARTE DEL INDEX (25/12/2026): src/lazy/brokers.js → public/brokers.js. Lo que hace cada panel ya
   lo cubren `broker-api`, `broker-429`, `tr-*` y `revolut-csv-import`. Aquí, lo que podía romper sacarlos: que abra cada uno,
   también sin red la primera vez; y que, si la pieza no está, se diga, no se escriba nada y se arregle sola. */
const INV = [
  { id: "i1", ent: "trade_republic", name: "Fondo inventado", isin: "IE00E2E", shares: 1, value: 90, cost: 90, cur: "EUR" },
  { id: "i2", ent: "myinvestor", name: "Otro fondo", isin: "IE00E2F", shares: 2, value: 250, cost: 200, cur: "EUR" },
  { id: "i3", ent: "revolut", name: "Oro (XAU)", ticker: "XAU", shares: 0.03, cost: 100, value: 110 },
];
const FICHAS = { trade_republic: '[data-broker-flow="trade_republic"]', myinvestor: '[data-broker-flow="myinvestor"]', revolut: '[data-broker-file="revolut"]' };
const push = (page) => page.locator(".v4-banks-push");
const falta = (page) => page.getByTestId("broker-falta");

async function lista(page) {
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}
async function entra(page, brokersOn = ["trade_republic", "myinvestor", "revolut", "ibkr", "kraken"]) {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await seedLoggedInDashboard(page, { __seedOnce: true, investments: INV, settings: { lang: "es", autoPrices: false, brokersOn }, __cloudRows: { broker_links: [] } });
  await page.goto("/");
  await lista(page);
  await page.waitForFunction(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller), null, { timeout: 30_000 });
  await expect.poll(() => enCache(page), { timeout: 30_000 }).toBeGreaterThan(0);
  return errores;
}
const enCache = (page) => page.evaluate(async () => {
  let n = 0;
  for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) if (r.url.endsWith("/brokers.js")) n++;
  return n;
});
async function misBancos(page) {
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: { focus: null } })));
  await expect(push(page)).toHaveClass(/open/, { timeout: 10_000 });
}
const abreFicha = (page, ent) => push(page).locator(`.bk-row[data-broker="${ent}"] .bk-nm`).click();
// Lo que un panel puede escribir: posiciones, conexiones y la hora de cada lectura; y lo que le pide a la nube.
const huella = (page) => page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem("micartera_v3"));
  return JSON.stringify([s.investments, s.brokerApi || null, s.accounts, s.lastTrSync || 0, s.lastMiSync || 0, s.lastTrCash || 0, (s.settings || {}).brokersOn,
    (window.__e2eInvokes || []).filter((x) => /broker|myinvestor/.test(x.name)).length]);
});
async function abreTodos(page) {
  for (const [ent, sel] of Object.entries(FICHAS)) {
    await abreFicha(page, ent);
    await expect(page.locator(".bk-ficha " + sel), ent).toBeVisible({ timeout: 10_000 });
    await expect(falta(page), ent).toHaveCount(0);
    await page.goBack();
    await expect(page.locator(".bk-ficha")).toHaveCount(0);
  }
  for (const ent of ["ibkr", "kraken"]) {
    await push(page).locator(`[data-broker-api="${ent}"] [data-act="bx-open"]`).click();
    const hoja = page.locator(`[data-broker-api-sheet="${ent}"]`);
    await expect(hoja.locator('[data-bx="a"]'), ent).toBeVisible();
    await hoja.locator(".bx-x").click();
    await expect(hoja).toHaveCount(0);
  }
}
// Sin copia y sin red, sw.js contesta con index.html: es lo que deja un precacheo a medias.
async function sinPieza(page, context) {
  await page.evaluate(async () => { for (const k of await caches.keys()) await (await caches.open(k)).delete("./brokers.js"); });
  expect(await enCache(page)).toBe(0);
  await context.setOffline(true);
}

test("con red: los cinco paneles abren y no se cargan hasta entrar en Mis bancos", async ({ page }) => {
  const errores = await entra(page);
  const nombres = ["TRSync", "MyInvestorSync", "BrokerImport", "BrokerApiCard"];
  const html = await page.evaluate(async () => (await fetch("./index.html")).text());
  for (const n of nombres) expect(html.includes("function " + n + "("), n).toBe(false);
  expect(await page.evaluate(() => typeof TRSync)).toBe("undefined");
  await misBancos(page);
  await abreTodos(page);
  expect(await page.locator('script[src^="brokers.js"]').count()).toBe(1);
  expect(errores).toEqual([]);
});

test("sin red desde antes de abrirlos la primera vez: los cinco abren igual", async ({ page, context }) => {
  const errores = await entra(page);
  await context.setOffline(true);
  await page.reload();
  await lista(page);
  await misBancos(page);
  await abreTodos(page);
  expect(errores).toEqual([]);
});

test("sin la pieza: cada ficha lo dice, nada se escribe y Reintentar la abre con red", async ({ page, context }) => {
  // Sin el aviso del navegador (`online`), que la arreglaría antes de tocar: aquí la abre el botón. Va antes que los de la app.
  await page.addInitScript(() => window.addEventListener("online", (e) => e.stopImmediatePropagation(), true));
  const errores = await entra(page);
  await sinPieza(page, context);
  const antes = await huella(page);
  await misBancos(page);
  // IBKR y Kraken: un aviso para las dos, no uno por tarjeta.
  await expect(falta(page)).toHaveCount(1, { timeout: 15_000 });
  await expect(push(page).locator("[data-broker-api]")).toHaveCount(0);
  for (const ent of Object.keys(FICHAS)) {
    await abreFicha(page, ent);
    const f = page.locator(".bk-ficha").getByTestId("broker-falta");
    await expect(f, ent).toContainText("Tus datos siguen guardados", { timeout: 15_000 });
    await expect(f.getByRole("button", { name: "Reintentar" })).toBeVisible();
    await expect(page.locator(".bk-ficha " + FICHAS[ent])).toHaveCount(0);
    if (ent !== "revolut") { await page.goBack(); await expect(page.locator(".bk-ficha")).toHaveCount(0); }
  }
  // Reintentar todavía sin red: sigue el aviso y se puede volver a tocar.
  const boton = page.locator(".bk-ficha").getByRole("button", { name: "Reintentar" });
  await boton.click();
  await expect(boton).toBeEnabled({ timeout: 15_000 });
  expect(await huella(page), "nada escrito ni pedido").toBe(antes);
  await context.setOffline(false);
  await boton.click();
  await expect(page.locator(".bk-ficha " + FICHAS.revolut)).toBeVisible({ timeout: 15_000 });
  // La lista de detrás tiene su propio aviso: su botón la abre (o ella sola, al minuto).
  await page.goBack();
  await expect(page.locator(".bk-ficha")).toHaveCount(0);
  await falta(page).getByRole("button", { name: "Reintentar" }).click();
  await expect(falta(page)).toHaveCount(0, { timeout: 15_000 });
  await expect(push(page).locator("[data-broker-api]")).toHaveCount(2);
  expect(errores.filter((m) => !/Unexpected token/.test(m))).toEqual([]);
});

test("sin la pieza: al volver la red se arregla sola, con la ficha abierta y sin tocar nada", async ({ page, context }) => {
  await entra(page);
  await sinPieza(page, context);
  const antes = await huella(page);
  await misBancos(page);
  await abreFicha(page, "trade_republic");
  await expect(page.locator(".bk-ficha").getByTestId("broker-falta")).toBeVisible({ timeout: 15_000 });
  await context.setOffline(false);
  await expect(page.locator(".bk-ficha " + FICHAS.trade_republic)).toBeVisible({ timeout: 20_000 });
  await expect(falta(page)).toHaveCount(0, { timeout: 15_000 });
  await expect(push(page).locator('[data-broker-api="kraken"]')).toHaveCount(1);
  expect(JSON.parse(await huella(page))[0]).toEqual(JSON.parse(antes)[0]);
});

test("la baldosa de Kraken sin la pieza: avisa con su reintento y, al llegar, no abre una hoja que nadie espera", async ({ page, context }) => {
  await entra(page, ["trade_republic"]);
  await sinPieza(page, context);
  const antes = await huella(page);
  await misBancos(page);
  await push(page).locator('[data-act="bk-conectar"]').click();
  await page.locator('.bk-pick [data-bk-tile="kraken"]').click();
  const aviso = page.locator(".askback");
  await expect(aviso).toBeVisible({ timeout: 15_000 });
  await expect(page.locator("[data-broker-api-sheet]")).toHaveCount(0);
  expect(await huella(page)).toBe(antes);
  await aviso.locator(".btn-ghost").click();
  await expect(aviso).toHaveCount(0);
  await context.setOffline(false);
  // Llega sola: queda su tarjeta, y la hoja solo al tocarla.
  await expect(push(page).locator('[data-broker-api="kraken"]')).toHaveCount(1, { timeout: 20_000 });
  await expect(page.locator("[data-broker-api-sheet]")).toHaveCount(0);
  await push(page).locator('[data-broker-api="kraken"] [data-act="bx-open"]').click();
  await expect(page.locator('[data-broker-api-sheet="kraken"]')).toBeVisible();
});

test("el navegador avisa de que hay red antes de que la haya: la pieza llega igual, sin esperar al minuto", async ({ page, context }) => {
  // La petición del instante en que vuelve la red va a una dirección que no contesta: es lo que pasaba de vez en cuando.
  await page.addInitScript(() => {
    let corta = false; window.__cortadas = 0; window.addEventListener("online", () => { corta = true; }, true);
    const d = Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype, "src");
    Object.defineProperty(HTMLScriptElement.prototype, "src", { configurable: true, get: d.get, set(v) {
      if (corta && /^brokers\.js/.test(v)) { corta = false; window.__cortadas++; v = "http://127.0.0.1:9/nada.js"; } d.set.call(this, v); } });
  });
  await entra(page);
  await sinPieza(page, context);
  await misBancos(page);
  // Sin abrir ninguna ficha: con dos esperando la pieza, el segundo la pide otra vez y tapaba el fallo.
  await expect(falta(page)).toBeVisible({ timeout: 15_000 });
  await context.setOffline(false);
  await expect(push(page).locator('[data-broker-api="kraken"]')).toHaveCount(1, { timeout: 12_000 });
  expect(await page.evaluate(() => window.__cortadas)).toBe(1);
});
