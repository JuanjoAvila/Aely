import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
import { readFileSync } from "node:fs";

const VERSION = /APP_VERSION:\s*"([^"]+)"/.exec(readFileSync(new URL("../public/index.html", import.meta.url), "utf8"))[1];

/* i307 (20/12/2026): «Compartir cartera» y el conversor de monedas salen del index a
   public/compartir-datos.js y public/conversor.js (puerta común `PuertaTrozo`, 15-import-hoja).
   Lo que eso puede romper no es la hoja en sí (la cubren `e2e-ios/compartir-datos` y
   `divisas-sin-cambio`), sino abrirla POR PRIMERA VEZ sin red, y que si el fichero no llega la
   app avise y siga en vez de caerse. */

async function abrirAjustes(page) {
  await seedLoggedInDashboard(page, { settings: { lang: "es", autoPrices: false } });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
  await expect(page.locator(".set-card").first()).toBeVisible({ timeout: 10_000 });
}
const enCache = (page, f) => page.evaluate(async (f) => {
  let n = 0;
  for (const k of await caches.keys()) { const c = await caches.open(k); for (const r of await c.keys()) if (r.url.endsWith("/" + f)) n++; }
  return n;
}, f);
async function esperaPrecache(page) {
  await page.waitForFunction(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller), null, { timeout: 30_000 });
  for (const f of ["compartir-datos.js", "conversor.js", "import-banco.js", "copias.js", "paneles.js", "panel-beta.js", "viaje.js", "compartido.js", "ayuda.js", "proyeccion.js", "brokers.js", "recibo-pasos.js", "gestionar-recibos.js", "banco-pasos.js", "informe.js", "ajustes.js"]) await expect.poll(() => enCache(page, f), { timeout: 30_000 }).toBeGreaterThan(0);
}
const filaCompartir = async (page) => {
  const fila = page.locator(".set-row", { hasText: "Compartir cartera" }).first();
  await fila.scrollIntoViewIfNeeded();
  return fila;
};
async function abrirConversor(page) {
  const ajustes = page.locator(".settings-push.open");
  await ajustes.locator("button.set-row").filter({ hasText: /Dinero/ }).first().click();
  await ajustes.locator("button.set-row").filter({ hasText: /Conversor/ }).first().click();
}

test("el index ya no trae las dos hojas; sin red desde antes, se abren igual desde Ajustes", async ({ page, context }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await abrirAjustes(page);
  await esperaPrecache(page);
  expect(await page.evaluate(() => [typeof CompartirDatosHoja, typeof CurConverterHoja]), "no se cargan hasta abrirlas").toEqual(["undefined", "undefined"]);
  await context.setOffline(true);

  await (await filaCompartir(page)).click();
  await expect(page.locator('[data-sheet="compartir-datos"]')).toBeVisible({ timeout: 10_000 });
  await page.keyboard.press("Escape");
  await page.evaluate(() => history.back());
  await expect(page.locator('[data-sheet="compartir-datos"]')).toHaveCount(0, { timeout: 10_000 });

  await abrirConversor(page);
  await expect(page.getByRole("button", { name: "€ EUR", exact: true }).first()).toBeVisible({ timeout: 10_000 });
  await expect(page.locator("span.num").first()).toBeVisible();
  expect(errores).toEqual([]);
});

/* Sin copia en caché y sin red, sw.js contesta con index.html: el <script> «carga» pero no trae la
   hoja. Es lo que deja un precacheo a medias. */
test("sin red y sin el fichero en caché: avisa, la app sigue, y con red abre sin cargarlo dos veces", async ({ page, context }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await abrirAjustes(page);
  await esperaPrecache(page);
  await page.evaluate(async () => { for (const k of await caches.keys()) await (await caches.open(k)).delete("./compartir-datos.js"); });
  expect(await enCache(page, "compartir-datos.js")).toBe(0);
  await context.setOffline(true);
  const fila = await filaCompartir(page);
  await fila.click();
  await expect(page.locator(".toast")).toHaveText(await page.evaluate(() => t("err_offline")));
  await expect(page.locator(".set-card").first()).toBeVisible();
  await expect(page.locator('[data-sheet="compartir-datos"]')).toHaveCount(0);
  await context.setOffline(false);
  await fila.click();
  await expect(page.locator('[data-sheet="compartir-datos"]')).toBeVisible({ timeout: 10_000 });
  expect(await page.locator('script[src="compartir-datos.js"]').count()).toBe(1);
  expect(errores.filter((m) => /already been declared|CompartirDatos/.test(m))).toEqual([]);
});

/* recorte-312 (22/12/2026): importar el histórico del banco también va aparte (public/import-banco.js). Su
   pantalla la cubren `hist-pagos-mensuales` y `bancos-historico-filtro`; aquí, abrirla sin red y sin copia. */
const abrirImportaciones = async (page) => {
  await page.getByRole("button", { name: /Importaciones/i }).click();
  return page.locator("button.set-row").filter({ hasText: /Importar histórico/i });
};

test("el histórico del banco no va en el index y, tras una primera carga, abre sin red", async ({ page, context }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await abrirAjustes(page);
  await esperaPrecache(page);
  expect(await page.evaluate(() => [typeof BankHistoryImport, typeof histClassifyCandidates]), "no se carga hasta abrirlo").toEqual(["undefined", "undefined"]);
  await context.setOffline(true);
  await (await abrirImportaciones(page)).click();
  await expect(page.locator(".hist-import")).toBeVisible({ timeout: 10_000 });
  await page.evaluate(() => history.back());
  await expect(page.locator(".hist-import")).toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator(".set-card").first()).toBeVisible();
  expect(errores).toEqual([]);
});

test("el histórico del banco: si el fichero no llega avisa y cierra, y con red abre sin cargarlo dos veces", async ({ page, context }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await abrirAjustes(page);
  await esperaPrecache(page);
  await page.evaluate(async () => { for (const k of await caches.keys()) await (await caches.open(k)).delete("./import-banco.js"); });
  expect(await enCache(page, "import-banco.js")).toBe(0);
  await context.setOffline(true);
  const fila = await abrirImportaciones(page);
  await fila.click();
  await expect(page.locator(".toast")).toHaveText(await page.evaluate(() => t("err_offline")));
  await expect(page.locator(".hist-import")).toHaveCount(0);
  await expect(fila, "Ajustes sigue abierto y la fila se puede volver a tocar").toBeVisible();
  await context.setOffline(false);
  await fila.click();
  await expect(page.locator(".hist-import")).toBeVisible({ timeout: 10_000 });
  expect(await page.locator('script[src="import-banco.js"]').count()).toBe(1);
  expect(errores.filter((m) => /already been declared|BankHistoryImport|hist[A-Z]/.test(m))).toEqual([]);
});

/* Peso (23/12/2026): «Revisar esta beta», el viaje y Compartido también van aparte. Se dejan leídos en reposo, ya
   arrancada la app, para que tocar la fila no espere a nada. La primera vez puede ser sin red: tras instalar, se
   corta la red y se recarga, así que todo sale de la copia del service worker. */
async function recargaSinRed(page, context) {
  await esperaPrecache(page);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}
const enElIndex = (page, nombre) => page.evaluate(async (n) => (await (await fetch("./index.html")).text()).includes("function " + n + "("), nombre);

test("«Revisar esta beta» no va en el index y abre sin red la primera vez", async ({ page, context }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await page.addInitScript(() => { localStorage.setItem("_mcChannel", "beta"); });
  await seedLoggedInDashboard(page, { settings: { lang: "es", autoPrices: false } });
  await page.goto("/");
  await recargaSinRed(page, context);
  expect(await enElIndex(page, "BetaReviewHoja")).toBe(false);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
  await expect(page.locator(".settings-push.open")).toBeVisible({ timeout: 10_000 });
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-beta-review")));
  await expect(page.locator(".beta-review")).toBeVisible({ timeout: 10_000 });
  expect(errores).toEqual([]);
});

test("Compartido y un viaje no van en el index y abren sin red la primera vez, igual que el alta", async ({ page, context }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await seedLoggedInDashboard(page, { shared: [{ id: "vj1", name: "Londres", emoji: "✈️", people: ["Yo", "Ana"], expenses: [
    { id: "x1", desc: "Vuelos", amount: 412, payer: "Yo", parts: ["Yo", "Ana"], date: "2026-11-14T08:00:00" }],
    viaje: { desde: "2026-11-14", hasta: "2026-11-17", yo: "Yo", pagos: [], descartados: [], cerrado: null } }] });
  await page.goto("/");
  await recargaSinRed(page, context);
  for (const n of ["ViajeHoja", "Shared", "HogarSection", "HogarMesCard"]) expect(await enElIndex(page, n), n).toBe(false);
  await page.evaluate(() => window.dispatchEvent(new Event("mc-open-shared")));
  await expect(page.locator(".sh-card")).toHaveCount(1, { timeout: 10_000 });
  await page.locator('[data-act="viaje-nuevo"]').click();
  await expect(page.getByTestId("viaje-crear")).toBeVisible({ timeout: 10_000 });
  await page.locator(".sh-card").filter({ hasText: "Londres" }).click();
  await expect(page.getByTestId("viaje")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId("viaje-total")).toContainText("412");
  expect(errores).toEqual([]);
});

test("«Pregúntame» no va en el index y abre y contesta sin red la primera vez", async ({ page, context }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await seedLoggedInDashboard(page);
  await page.goto("/");
  await recargaSinRed(page, context);
  expect(await enElIndex(page, "HelpAssistant")).toBe(false);
  await page.locator(".page-live .ardilla").click();
  const hoja = page.locator('[data-sheet="help"]');
  await expect(hoja).toBeVisible({ timeout: 10_000 });
  await hoja.locator("#help-question").fill("¿Dónde añado el efectivo?");
  await hoja.locator(".aely-help-send").click();
  await expect(hoja.locator(".aely-help-phrase")).not.toBeEmpty();
  await expect(hoja.getByTestId("help-cta")).toBeVisible();
  expect(errores).toEqual([]);
});

test("la proyección de las inversiones no va en el index y se despliega sin red la primera vez", async ({ page, context }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await seedLoggedInDashboard(page, { settings: { lang: "es", autoPrices: false },
    investments: [{ id: "fondo", name: "Fondo inventado", ent: "myinvestor", cost: 900, value: 1000 }] });
  await page.goto("/");
  await recargaSinRed(page, context);
  expect(await enElIndex(page, "Projection")).toBe(false);
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  await page.getByRole("button", { name: /Ver todas tus inversiones/i }).click();
  await page.locator("[data-inv-projection-card] button.v4-mov").click();
  await expect(page.locator("[data-inv-projection] input[type=range]")).toBeVisible({ timeout: 10_000 });
  await expect(page.locator("[data-inv-projection]")).toContainText("€");
  expect(errores).toEqual([]);
});

test("el informe del mes no va en el index y enseña la imagen sin red la primera vez", async ({ page, context }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await abrirAjustes(page);
  await recargaSinRed(page, context);
  expect(await enElIndex(page, "informeMes")).toBe(false);
  await page.evaluate(() => shareMonthReport(mcLoadRaw(mcStateKey()), { netWorth: 0 }));
  await expect(page.locator(".askback.ask-preview img.ask-img")).toBeVisible({ timeout: 10_000 });
  expect(errores).toEqual([]);
});

test("el informe del mes sin fichero: avisa de que no hay conexión y no se cae", async ({ browser }) => {
  const context = await browser.newContext({ serviceWorkers: "block" }), page = await context.newPage(), errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await page.route(/\/informe\.js/, (r) => r.abort());
  await abrirAjustes(page);
  expect(await page.evaluate(() => new Promise((ok) => shareMonthReport(mcLoadRaw(mcStateKey()), { netWorth: 0 }, ok)))).toMatch(/Sin conexión/);
  await expect(page.locator(".botnav")).toBeAttached();
  expect(errores).toEqual([]);
  await context.close();
});

/* Red colgada (Chatin, 23/12/2026): la petición no contesta ni bien ni mal. Sin service worker, para tener la petición en
   la mano; las demás pantallas que van aparte, con la misma puerta, en tests/puerta-trozo. */
test.describe("con la red colgada", () => {
  test.use({ serviceWorkers: "block" });
  test("avisa y cierra, al volver a tocar abre, y lo que llega tarde no cambia la hoja abierta", async ({ page }) => {
    const errores = [], pedidas = [];
    page.on("pageerror", (e) => errores.push(e.message));
    await page.route(/\/compartir-datos\.js/, (r) => { pedidas.push(r); if (pedidas.length > 1) return r.continue(); });
    await abrirAjustes(page);
    const fila = await filaCompartir(page), hoja = page.locator('[data-sheet="compartir-datos"]');
    await fila.click();
    await expect(page.locator(".toast")).toHaveText(await page.evaluate(() => t("err_offline")), { timeout: 12_000 });
    await expect(hoja).toHaveCount(0);
    expect(pedidas.length).toBe(1);
    await fila.click();
    await expect(hoja).toBeVisible({ timeout: 5_000 });
    await page.evaluate(() => { window._hoja = CompartirDatosHoja; });
    // La primera contesta ahora: si se ejecutara, la función sería otra y la hoja abierta volvería a empezar.
    await pedidas[0].continue().catch(() => {});
    await page.waitForTimeout(1_000);
    expect(await page.evaluate(() => window._hoja === CompartirDatosHoja), "sigue siendo la misma").toBe(true);
    await expect(hoja).toBeVisible();
    expect(await page.locator('script[src^="compartir-datos.js"]').count()).toBe(1);
    expect(pedidas.length).toBe(2);
    expect(errores).toEqual([]);
  });

  /* La precarga en reposo no le recorta el plazo a quien toca (Chatin, 23/12/2026): se toca 7 s después de pedirse sola y
     contesta a los 8,1. Avisaba y cerraba a los 8. Y si no contesta nunca, a los 4 s del toque se pide otra vez. Su caso
     exacto, tocar a los 7,9, va en tests/puerta-trozo con reloj simulado: aquí, con el PC cargado, el toque llegaba
     pasados los 8 s, con la precarga ya vencida, y entonces lo correcto es pedir dos veces. */
  const espera = (page, desde, ms) => page.waitForTimeout(Math.max(0, desde + ms - Date.now()));
  const VIAJE = { id: "vj1", name: "Londres", emoji: "✈️", people: ["Yo", "Ana"], expenses: [],
    viaje: { desde: "2026-11-14", hasta: "2026-11-17", yo: "Yo", pagos: [], descartados: [], cerrado: null } };
  for (const [nombre, fichero, comp, toca, pantalla] of [
    ["Compartido", "compartido.js", "Shared", (page) => page.evaluate(() => window.dispatchEvent(new Event("mc-open-shared"))), ".sh-card"],
    ["un viaje", "viaje.js", "ViajeHoja", (page) => page.locator(".sh-card").filter({ hasText: "Londres" }).click(), '[data-testid="viaje"]'],
    ["Revisar esta beta", "panel-beta.js", "BetaReviewHoja", (page) => page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-beta-review"))), ".beta-review"],
  ]) for (const llega of [true, false]) test(`precarga en reposo sin contestar, ${nombre}: ${llega ? "se toca a los 7 s, llega a los 8,1 y abre" : "colgada de verdad, abre con un reintento"}`, async ({ page }) => {
    const errores = [], pedidas = []; let t0 = 0;
    page.on("pageerror", (e) => errores.push(e.message));
    // Con la apertura de esta versión ya apuntada: el apuntador de la beta (e2e/beta-tirones) pide panel-beta.js antes que la precarga.
    await page.addInitScript((v) => { localStorage.setItem("_mcChannel", "beta"); localStorage.setItem("_mcTironesV", v); }, VERSION);
    await seedLoggedInDashboard(page, { settings: { lang: "es", autoPrices: false }, shared: [VIAJE] });
    await page.route(new RegExp("/" + fichero.replace(".", "\\.")), (r) => { pedidas.push(r); if (pedidas.length > 1) return r.continue(); t0 = Date.now(); });
    await page.goto("/");
    await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
    await page.waitForFunction(() => !document.getElementById("mc-load"));
    await dismissNews(page);
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
    await expect.poll(() => pedidas.length, { timeout: 15_000 }).toBe(1);
    if (fichero === "viaje.js") { await page.evaluate(() => window.dispatchEvent(new Event("mc-open-shared"))); await expect(page.locator(".sh-card")).toBeVisible({ timeout: 5_000 }); }
    await page.evaluate((aviso) => { window._avisos = 0; new MutationObserver(() => { if ([...document.querySelectorAll(".toast")].some((x) => x.textContent.includes(aviso))) window._avisos++; }).observe(document.body, { childList: true, subtree: true, characterData: true }); }, await page.evaluate(() => t("err_offline")));
    await espera(page, t0, 7_000);
    await toca(page);
    if (llega) { await espera(page, t0, 8_100); await pedidas[0].continue(); }
    await expect(page.locator(pantalla).first()).toBeVisible({ timeout: llega ? 3_000 : 7_500 });
    const antes = await page.evaluateHandle((c) => window[c], comp);
    if (!llega) await pedidas[0].continue().catch(() => {});
    await page.waitForTimeout(5_000);
    expect(await page.evaluate(([f, c]) => window[c] === f, [antes, comp]), "la pantalla abierta es la misma").toBe(true);
    await expect(page.locator(pantalla).first()).toBeVisible();
    expect(await page.evaluate(() => window._avisos), "sin aviso de sin conexión").toBe(0);
    expect(pedidas.length).toBe(llega ? 1 : 2);
    expect(await page.locator(`script[src^="${fichero}"]`).count()).toBe(1);
    expect(errores).toEqual([]);
  });
});
