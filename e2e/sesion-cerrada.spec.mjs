/* AVISAR DE LA SESIÓN CERRADA (22/12/2026). Al cambiar la contraseña en otro aparato, este se quedaba sin
 * sesión y «Mis bancos» decía «Aún no hay nada conectado»: parecía que se había perdido todo, y «Conectar»
 * dejaba conectar otra vez un banco que ya estaba. Aquí se abre la pantalla de verdad en cada caso, y también
 * en los que NO son una sesión cerrada: sin cobertura, renovándose al abrir, y quien nunca tuvo cuenta. */
import { test, expect } from "@playwright/test";
import { nubeFalsa } from "./helpers/nube-falsa.mjs";
import { UNO, raiz, pestana, idDe, lista, recarga, cierraAvisos, empieza, alta, tecleaEntrada, cierraDesdeFuera, salir } from "./helpers/sesion.mjs";
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, serviceWorkers: "block", locale: "es-ES" });
test.describe.configure({ mode: "parallel", timeout: 120_000 });

const VACIO = "Aún no hay nada conectado", CERRADA = "Se ha cerrado tu sesión";
const franja = (page) => raiz(page).getByTestId("inicio-sesion-cerrada");
const bancos = (page) => page.locator(".v4-banks-push");
const enTantos = (d) => new Date(Date.now() + d * 86400000).toISOString();
async function abreBancos(page) {
  await cierraAvisos(page);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: { focus: null } })));
  await expect(bancos(page)).toHaveClass(/open/, { timeout: 10_000 });
}
async function conUnBanco(page, context) {
  const nube = await nubeFalsa(context);
  await alta(page, UNO);
  nube.tablas.bank_links = [{ id: "b1", user_id: idDe(nube, UNO), aspsp_name: "CaixaBank", aspsp_country: "ES", iban: "ES22", status: "active", valid_until: enTantos(60), last_sync: enTantos(-0.1), accounts: [{ uid: "a2" }] }];
  await expect.poll(() => (nube.tablas.app_state || []).length).toBe(1);
  await recarga(page);
  return nube;
}
const suBanco = (page) => bancos(page).locator('.bk-row[data-aspsp="CaixaBank"]');

for (const modo of ["con la app abierta", "con la app cerrada"])
  test("se cierra desde fuera " + modo + ": «Mis bancos» lo dice, «Conectar» lleva a entrar y al entrar vuelven", async ({ page, context }) => {
    const nube = await conUnBanco(page, context);
    await abreBancos(page);
    await expect(suBanco(page)).toHaveCount(1);
    await expect(bancos(page)).not.toContainText(CERRADA);
    await cierraDesdeFuera(page, nube, modo === "con la app cerrada");
    if (modo === "con la app cerrada") await abreBancos(page);
    const aviso = bancos(page).getByTestId("bk-sesion-cerrada");
    await expect(aviso).toContainText(CERRADA);
    await expect(aviso).toContainText("Entra otra vez y tus bancos vuelven");
    await expect(bancos(page)).not.toContainText(VACIO);
    // «Conectar» no deja conectar por segunda vez un banco que ya está: al tocar uno, primero se entra.
    await bancos(page).locator('[data-act="bk-conectar"]').click();
    await page.locator('.bk-pick [data-bk-tile="otro"]').click();
    await expect(page.locator(".bk-pick")).toHaveCount(0);
    await expect(page.getByTestId("auth-title")).toHaveText("Iniciar sesión");
    nube.cerrada = false;
    await tecleaEntrada(page, UNO);
    await expect(aviso).toHaveCount(0);
    await expect(suBanco(page)).toHaveCount(1, { timeout: 15_000 });
  });

// La lista se pidió con la sesión viva y la nube contesta cuando ya no la hay: volvía a pintar sus bancos debajo del aviso.
test("respuesta tardía tras cerrar sesión: los bancos de antes no vuelven a pintarse", async ({ page, context }) => {
  const nube = await conUnBanco(page, context);
  await abreBancos(page);
  await expect(suBanco(page)).toHaveCount(1);
  let suelta, pedidas = 0, dadas = 0; const espera = new Promise((r) => { suelta = r; });
  await page.route(/\/rest\/v1\/bank_links/, async (r) => {
    if (r.request().method() !== "GET") return r.fallback();
    pedidas++; await espera; await r.fallback(); dadas++;
  });
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-bank-links-changed")));
  await expect.poll(() => pedidas).toBeGreaterThan(0);
  await cierraDesdeFuera(page, nube, false);
  const aviso = bancos(page).getByTestId("bk-sesion-cerrada");
  await expect(aviso).toContainText(CERRADA);
  await expect(suBanco(page)).toHaveCount(0);
  suelta();
  await expect.poll(() => dadas === pedidas).toBe(true);
  await page.waitForTimeout(1500);
  await expect(suBanco(page), "la respuesta de la sesión anterior los repinta").toHaveCount(0);
  await expect(aviso).toBeVisible();
});

test("Inicio lo avisa con el cartel de los bancos, lleva a entrar y se va solo al entrar", async ({ page, context }) => {
  const nube = await conUnBanco(page, context);
  await cierraAvisos(page); await pestana(page, "inicio");
  await expect(raiz(page).locator(".v4-bank-strip")).toHaveCount(0);
  const globito = raiz(page).locator(".globito");
  await expect(globito).toBeVisible();
  await cierraDesdeFuera(page, nube, false);
  await expect(franja(page)).toBeVisible();
  await expect(franja(page)).toHaveClass(/v4-bank-strip/);
  await expect(franja(page)).toContainText(CERRADA);
  await expect(globito, "el globito pisaba la franja").toHaveCount(0);
  await expect(raiz(page).locator(".v4-bank-strip")).toHaveCount(1);
  await recarga(page); await cierraAvisos(page);
  await expect(franja(page), "sigue tras cerrar y abrir").toBeVisible();
  await franja(page).click();
  await expect(page.getByTestId("auth-title")).toHaveText("Iniciar sesión");
  nube.cerrada = false;
  await tecleaEntrada(page, UNO);
  await expect(franja(page)).toHaveCount(0);
  await expect(globito, "no se dio por visto").toBeVisible();
});

test("quien sale por su cuenta no lleva aviso en Inicio, pero «Mis bancos» no le dice que no tiene nada", async ({ page, context }) => {
  await conUnBanco(page, context);
  await salir(page); await cierraAvisos(page);
  await page.reload(); await lista(page); await page.waitForTimeout(2000); await cierraAvisos(page);
  await expect(franja(page)).toHaveCount(0);
  await abreBancos(page);
  await expect(bancos(page).getByTestId("bk-sesion-cerrada")).toBeVisible();
  await expect(bancos(page)).not.toContainText(VACIO);
  // Lo que va por el móvil no necesita cuenta: se conecta igual que antes. Los bancos sí piden entrar.
  await bancos(page).locator('[data-act="bk-conectar"]').click();
  await page.locator('.bk-pick [data-bk-tile="trade_republic"]').click();
  await expect(page.locator('.bk-ficha[data-bk-ficha="trade_republic"] [data-broker-flow="trade_republic"]')).toBeVisible();
  await expect(page.getByTestId("auth-title")).toHaveCount(0);
  await page.locator(".bk-ficha .bk-x").click();
  await expect(page.locator(".bk-ficha")).toHaveCount(0);
  await bancos(page).locator('[data-act="bk-conectar"]').click();
  await page.locator('.bk-pick [data-bk-tile="kraken"]').click();
  await expect(page.getByTestId("auth-title")).toHaveText("Iniciar sesión");
});

test("quien ya estaba fuera al actualizar no lleva aviso en Inicio, tampoco al reabrir", async ({ page, context }) => {
  const nube = await conUnBanco(page, context);
  await cierraDesdeFuera(page, nube, true);
  await page.evaluate(() => localStorage.removeItem("mc_sesion")); // la versión anterior no dejaba esta marca
  for (let i = 0; i < 2; i++) { await recarga(page); await cierraAvisos(page); await expect(franja(page)).toHaveCount(0); }
  await abreBancos(page);
  await expect(bancos(page).getByTestId("bk-sesion-cerrada")).toContainText(CERRADA);
});

// El service worker guarda los idiomas aparte: la página nueva puede abrirse con los de la versión anterior.
for (const [locale, entrar] of [["es-ES", "Entrar"], ["en-GB", "Enter"], ["ca-ES", "Entra"]]) test.describe(locale, () => {
  test.use({ locale });
  test("con los idiomas de antes no sale ninguna clave (" + locale + ")", async ({ page, context }) => {
    let quitados = 0;
    await page.route("**/i18n/*.json", async (r) => {
      const x = await r.fetch(), d = await x.json();
      for (const k of Object.keys(d)) if (/^ses_/.test(k)) { delete d[k]; quitados++; }
      await r.fulfill({ response: x, json: d });
    });
    const nube = await conUnBanco(page, context);
    await cierraDesdeFuera(page, nube, true); await cierraAvisos(page);
    await expect(raiz(page)).not.toContainText("ses_");
    await expect(franja(page)).toHaveCount(0);
    await abreBancos(page);
    await expect(bancos(page).locator('[data-act="bk-entrar"]')).toHaveText(entrar);
    // Al final: sin el aviso no hay textos que quitar y el caso tiene que caer arriba, por el botón que falta.
    expect(quitados).toBeGreaterThan(0);
    await expect(bancos(page)).not.toContainText("ses_");
  });
});

test("quien nunca tuvo cuenta ve lo de siempre, también en «Conectar»", async ({ page, context }) => {
  await nubeFalsa(context);
  await page.goto("/"); await lista(page); await empieza(page);
  await recarga(page); await cierraAvisos(page);
  await expect(franja(page)).toHaveCount(0);
  await abreBancos(page);
  await expect(bancos(page)).toContainText(VACIO);
  await expect(bancos(page)).not.toContainText(CERRADA);
  await bancos(page).locator('[data-act="bk-conectar"]').click();
  await expect(page.locator(".bk-pick"), "un bróker que va por el móvil se conecta sin cuenta").toBeVisible();
});

for (const modo of ["sin cobertura", "renovándose despacio"])
  test(modo + " al abrir NO es una sesión cerrada", async ({ page, context }) => {
    const nube = await conUnBanco(page, context);
    await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /auth-token$/.test(x)), s = JSON.parse(localStorage.getItem(k));
      s.expires_at = Math.floor(Date.now() / 1000) - 60; localStorage.setItem(k, JSON.stringify(s)); });
    let suelta; const espera = new Promise((r) => { suelta = r; });
    const deLaNube = /\.supabase\.co\//, corta = async (r) => { if (modo === "sin cobertura") return r.abort(); if (/auth\/v1\/token/.test(r.request().url())) await espera; return r.fallback(); };
    await context.route(deLaNube, corta);
    await page.reload(); await lista(page); await cierraAvisos(page);
    await abreBancos(page);
    for (let i = 0; i < 8; i++) { // varios segundos mirando: tampoco puede asomar un momento
      await expect(franja(page)).toHaveCount(0);
      await expect(bancos(page)).not.toContainText(CERRADA);
      await expect(bancos(page)).not.toContainText(VACIO);
      await page.waitForTimeout(700);
    }
    suelta(); await context.unroute(deLaNube, corta);
    if (modo === "sin cobertura") { await page.reload(); await lista(page); await abreBancos(page); }
    await expect(suBanco(page)).toHaveCount(1, { timeout: 30_000 });
    expect(nube.cerrada).toBeFalsy();
  });

test("Hogar y MyInvestor: «primero inicia sesión» lleva el botón de entrar, y al entrar se quita", async ({ page, context }) => {
  const nube = await conUnBanco(page, context);
  await abreBancos(page);
  await bancos(page).locator('[data-act="bk-conectar"]').click();
  await page.locator('.bk-pick [data-bk-tile="myinvestor"]').click();
  await recarga(page);
  await cierraDesdeFuera(page, nube, true); await cierraAvisos(page);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-shared")));
  await page.locator('[data-act="hh-entrar"]').click();
  await expect(page.getByTestId("auth-title")).toHaveText("Iniciar sesión");
  await page.reload(); await lista(page); await page.waitForTimeout(1500);
  await abreBancos(page);
  await bancos(page).locator('.bk-row[data-broker="myinvestor"] .bk-nm').click();
  const boton = page.locator('[data-act="mi-entrar"]');
  await boton.click();
  nube.cerrada = false;
  await tecleaEntrada(page, UNO);
  await expect(boton).toHaveCount(0);
});
