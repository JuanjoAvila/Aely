import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* «ESPERA UN POCO» EN LAS FICHAS DE BRÓKER (s24, 13/12/2026). El servidor frena con un 429 y
 * supabase-js lo entrega como excepción: MyInvestor pintaba su `message` tal cual («Edge Function
 * returned a non-2xx status code») y Kraken/IBKR decían solo «No se ha podido».
 * Un 429 es ESPERAR: ni sesión caducada, ni aviso de desconexión, ni una cifra cambiada.
 */
const ERR = (status) => ({ data: null, error: { name: "FunctionsHttpError", message: "Edge Function returned a non-2xx status code", context: { status } } });
const ESPERA = {
  es: "Demasiados intentos. Espera unos minutos y vuelve a intentarlo.",
  en: "Too many attempts. Wait a few minutes and try again.",
  ca: "Massa intents. Espera uns minuts i torna-ho a provar.",
};
const AYER = Date.now() - 24 * 3600_000;
const INV = [{ id: "mi1", ent: "myinvestor", name: "Fondo indexado", isin: "IE00TEST", shares: 2, value: 250, cost: 200, cur: "EUR" }];

async function entra(page, { lang = "es", status = "active", fns = {}, rows = {}, extra = {} } = {}) {
  await page.addInitScript(() => {
    window.__miMuerta = 0;
    window.addEventListener("mc-broker-status", (e) => { if (e.detail && e.detail.ent === "myinvestor" && e.detail.dead) window.__miMuerta++; });
  });
  await seedLoggedInDashboard(page, Object.assign({
    investments: INV, accounts: [], lastMiSync: AYER,
    settings: { autoPrices: false, theme: "green", lang, brokersOn: ["myinvestor"] },
    __cloudRows: Object.assign({ myinvestor_links: status ? [{ status, device_id: "d1" }] : [] }, rows),
    __cloudFns: fns,
  }, extra));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}
async function ficha(page) {
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: { focus: null } })));
  await expect(page.locator(".v4-banks-push")).toHaveClass(/open/, { timeout: 10_000 });
  await page.locator('.bk-row[data-broker="myinvestor"] .bk-nm').click();
  return page.locator('.bk-ficha[data-bk-ficha="myinvestor"] [data-broker-flow="myinvestor"]');
}
const llamadas = (page, fn) => page.evaluate((fn) => (window.__e2eInvokes || []).filter((x) => x.name === fn).length, fn);
async function nadaCambia(page) {
  const s = await page.evaluate(() => {
    const x = JSON.parse(localStorage.getItem("micartera_v3"));
    return { inv: x.investments.map((i) => [i.id, i.shares, i.value, i.cost]), at: x.lastMiSync, mark: localStorage.getItem("_miExpired"), muerta: window.__miMuerta };
  });
  expect(s).toEqual({ inv: [["mi1", 2, 250, 200]], at: AYER, mark: null, muerta: 0 });
}

for (const lang of ["es", "en", "ca"]) {
  test("MyInvestor, sincronizar con 429 (" + lang + "): dice que esperes, sigue conectado y no toca nada", async ({ page }) => {
    await entra(page, { lang, fns: { "myinvestor-sync": ERR(429) } });
    const f = await ficha(page);
    const antes = await llamadas(page, "myinvestor-sync");
    const boton = f.getByRole("button", { name: /Actualizar posiciones|Update positions|Actualitza les posicions/ });
    await boton.click();
    const aviso = f.locator(".alarmbox");
    await expect(aviso).toContainText(ESPERA[lang]);
    await expect(aviso).not.toContainText("Edge Function");
    expect(await llamadas(page, "myinvestor-sync")).toBe(antes + 1);   // no reintenta por su cuenta
    await expect(aviso).toHaveCount(1);                                 // ni «sesión caducada» al lado
    await expect(boton).toBeEnabled();
    await expect(f.locator('input[type="password"]')).toHaveCount(0);   // no pide la contraseña
    await nadaCambia(page);
    if (lang === "es") await page.screenshot({ path: "test-results/broker-429-mi-sync.png" });
  });

  test("MyInvestor, conectar con 429 (" + lang + "): dice que esperes y conserva lo escrito", async ({ page }) => {
    await entra(page, { lang, status: null, fns: { "myinvestor-connect": ERR(429) } });
    const f = await ficha(page);
    await f.locator("input.af-in").first().fill("00000000T");
    await f.locator('input[type="password"]').fill("sintetica");
    await f.getByRole("button", { name: /^(Conectar|Connect|Connecta)$/ }).click();
    const aviso = f.locator(".alarmbox");
    await expect(aviso).toContainText(ESPERA[lang]);
    await expect(aviso).not.toContainText("Edge Function");
    await expect(f.locator('input[type="password"]')).toHaveValue("sintetica");
    expect(await llamadas(page, "myinvestor-connect")).toBe(1);
    await nadaCambia(page);
    if (lang === "es") await page.screenshot({ path: "test-results/broker-429-mi-conectar.png" });
  });
}

test("MyInvestor, otro fallo del servidor: frase de la app, nunca la de la librería ni «revisa la contraseña»", async ({ page }) => {
  await entra(page, { fns: { "myinvestor-sync": ERR(500) } });
  const f = await ficha(page);
  await f.getByRole("button", { name: "Actualizar posiciones" }).click();
  await expect(f.locator(".alarmbox")).toContainText("No ha salido bien. Vuelve a intentarlo.");
  await nadaCambia(page);
});

test("MyInvestor, lo que el servidor explica con un 200 se sigue leyendo entero", async ({ page }) => {
  const texto = "MyInvestor no responde bien ahora. Prueba más tarde — tu sesión sigue guardada.";
  await entra(page, { fns: { "myinvestor-sync": { data: { ok: false, softFail: true, error: texto }, error: null } } });
  const f = await ficha(page);
  await f.getByRole("button", { name: "Actualizar posiciones" }).click();
  await expect(f.locator(".alarmbox")).toHaveText(texto);
});

// `expired` en la BD + 429: no se sabe si la sesión ha muerto, así que el resumen dice «no respondió».
for (const status of ["active", "expired"]) {
  test("Actualizar inversiones con 429 y enlace " + status + ": «no respondió», sin píldora nueva ni cifra cambiada", async ({ page }) => {
    await entra(page, { status, fns: { "myinvestor-sync": ERR(429) } });
    await page.locator('.botnav-tab[data-tour="cartera"]').click();
    await page.getByRole("button", { name: /Ver todas tus inversiones/ }).click();
    await page.locator('[data-act="inv-refresh"]').click();
    const toast = page.locator(".toast");
    await expect(toast).toContainText(/MyInvestor.*no ha respondido/);
    await expect(toast).not.toContainText(/caducada|desconectad/i);
    await expect(page.locator("[data-inv-hero]")).toContainText("250");
    // Con `expired` la píldora ya la pone Cartera por lo que dice la BD; el 429 no añade ninguna.
    if (status === "active") {
      await expect(page.locator('[data-bs-chip="myinvestor"]')).toHaveCount(0);
      await nadaCambia(page);
    }
  });
}

test("Kraken: un 429 al conectar dice que esperes", async ({ page }) => {
  await entra(page, { fns: { "broker-connect": ERR(429) }, rows: { broker_links: [] },
    extra: { investments: [], settings: { autoPrices: false, theme: "green", lang: "es", brokersOn: ["kraken"] } } });
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: { focus: null } })));
  const card = page.locator('[data-broker-api="kraken"]');
  await card.locator('[data-act="bx-open"]').click();
  const sheet = page.locator('[data-broker-api-sheet="kraken"]');
  await sheet.locator('[data-bx="a"]').fill("SINTETICAPUBLICKEY000000");
  await sheet.locator('[data-bx="b"]').fill("c2ludGV0aWNhLXNlY3JldGE=");
  await sheet.locator('[data-act="bx-connect"]').click();
  await expect(sheet.locator(".alarmbox")).toHaveText("Demasiados intentos. Espera unos minutos y vuelve a intentarlo.");
});

test("Kraken conectado: actualizar con 429 dice que esperes", async ({ page }) => {
  await entra(page, { fns: { "broker-sync": ERR(429) },
    rows: { broker_links: [{ broker: "kraken", status: "active", last_sync: new Date(AYER).toISOString(), last_code: null, meta: {} }] },
    extra: { investments: [], settings: { autoPrices: false, theme: "green", lang: "es", brokersOn: ["kraken"] } } });
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: { focus: null } })));
  const card = page.locator('[data-broker-api="kraken"]');
  await card.locator(".bx-card-h").click();
  await card.locator('[data-act="bx-sync"]').click();
  await expect(card.locator(".alarmbox")).toHaveText("Demasiados intentos. Espera unos minutos y vuelve a intentarlo.");
});
