import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
import { espera, principal, saltar, yaTengo } from "./helpers/bienvenida.mjs";

/* Auditoría de diseño del 15/11 (lote de menores, 235):
   - DIS-43: había seis botones atrás distintos. Las subpantallas de Ajustes llevan ya el mismo «‹»
     redondo de 44 px a la izquierda, con el título al lado; Pregúntame, que es una hoja, se cierra
     con una X a la derecha.
   - DIS-45: la bienvenida tiene un solo botón principal; entrar y crear cuenta son enlaces de 44 px
     debajo, y los dos siguen llevando a su panel.
   - DIS-47: el candado y el panel de cuenta usan los colores del tema, y «No puedo desbloquear» es
     un botón de texto de 44 px, sin subrayado. */

// Sin sesión sembrada, el SDK de verdad lee tablas al arrancar: vacías, y nunca las de producción.
const tablasVacias = (page) => page.route("**/rest/v1/**", (r) => r.fulfill({ json: [], headers: { "access-control-allow-origin": "*" } }));

async function abreAjustes(page, settings = {}) {
  await seedLoggedInDashboard(page, { settings: { autoPrices: false, theme: "green", ...settings } });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await page.locator(".v4-avatar").click();
  await page.getByRole("button", { name: /Ir a Ajustes/ }).click();
  await expect(page.locator(".settings-push.open")).toBeVisible({ timeout: 5_000 });
}

// Las filas pueden estar dentro de un grupo plegado: se pulsan por JS, como el buscador.
const pulsaFila = (page, texto) => page.locator(".set-row", { hasText: texto }).first().evaluate((el) => el.click());

for (const [fila, titulo] of [["Privacidad y datos", /Privacidad y datos/], ["Enviar sugerencia", /Algo que contar/], ["Conversor", /Conversor|convert/i]]) {
  test(`Subpantalla «${fila}»: «‹» redondo de 44 px a la izquierda, título al lado, y cierra`, async ({ page }) => {
    await abreAjustes(page);
    await pulsaFila(page, fila);
    const head = page.locator(".sub-push-h");
    await expect(head).toHaveCount(1);
    await expect(head.locator("h1")).toHaveText(titulo);
    const back = head.locator(".back");
    const caja = await back.boundingBox();
    expect(caja.width).toBeGreaterThanOrEqual(44);
    expect(caja.height).toBeGreaterThanOrEqual(44);
    expect(caja.x, "el «‹» va a la izquierda").toBeLessThan(40);
    const h1 = await head.locator("h1").boundingBox();
    expect(Math.abs((h1.y + h1.height / 2) - (caja.y + caja.height / 2)), "título en la misma línea").toBeLessThan(8);
    await expect(back).toHaveText("‹");
    // Ningún «‹ Ajustes» / «‹ Volver» de texto queda en pantalla.
    await expect(page.getByRole("button", { name: /^‹ / })).toHaveCount(0);
    await back.click();
    await expect(head).toHaveCount(0);
    await expect(page.locator(".settings-push.open")).toBeVisible();
  });
}

test("Pregúntame es una hoja: se cierra con una X a la derecha, con 44 px de área", async ({ page }) => {
  await abreAjustes(page);
  // «Pregúntame» solo se abre desde Inicio (22/12/2026).
  await page.goBack();
  await expect(page.locator(".settings-push.open")).toHaveCount(0);
  await page.locator(".page-live").getByRole("button", { name: "Pregúntame" }).click();
  const dialog = page.getByRole("dialog", { name: /Pregúntame/ });
  await expect(dialog).toBeVisible();
  const x = dialog.locator(".aely-help-x");
  await expect(x).toHaveText("✕");
  await expect(x).toHaveAttribute("aria-label", "Cerrar");
  const caja = await x.boundingBox();
  const hoja = await dialog.boundingBox();
  expect(caja.x + caja.width, "la X va pegada a la derecha").toBeGreaterThan(hoja.x + hoja.width - 60);
  // El dibujo es de 36 px; el ::before lo lleva a 44 (el ancho extra crece hacia la izquierda,
  // porque la hoja recorta su borde derecho): los bordes ampliados siguen siendo la X.
  // La hoja sube animada: se mide cuando deja de moverse.
  await expect.poll(async () => { const a = (await x.boundingBox()).y; await page.waitForTimeout(120); return Math.abs((await x.boundingBox()).y - a); }).toBeLessThan(0.5);
  const borde = await x.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const pts = [[r.left - 8, r.top + r.height / 2], [r.right - 1, r.top + r.height / 2], [r.left + r.width / 2, r.top - 3], [r.left + r.width / 2, r.bottom + 3]];
    return pts.map(([px, py]) => { const hit = document.elementFromPoint(px, py); return !!(hit && hit.closest(".aely-help-x")); });
  });
  expect(borde).toEqual([true, true, true, true]);
  await x.click();
  await expect(dialog).toHaveCount(0);
});

test("Bienvenida: un solo botón principal, «Ya tengo cuenta» de 44 px y Atrás que deshace paso a paso", async ({ page }) => {
  await page.goto("/");
  await espera(page);
  await expect(page.locator(".tt-hola .h-bot .btn")).toHaveCount(1);
  // Al irse la carga, la bienvenida vuelve a poner sus botones (hasta 50 ms después): medir justo ahí daba una caja vacía,
  // 2 de 12 veces en la 4.26.360 (25/12/2026). Se mide hasta que están los dos.
  await expect(async () => {
    const [e, a] = [await principal(page).boundingBox(), await yaTengo(page).boundingBox()];
    expect(a.y, "el enlace va debajo de Empezar").toBeGreaterThan(e.y + e.height - 1);
    expect(a.height).toBeGreaterThanOrEqual(44);
  }).toPass({ timeout: 5_000 });
  // Entrar es alcanzable, y el Atrás del móvil vuelve a donde estabas sin salir de la app.
  await yaTengo(page).click();
  await expect(page.locator('.tt-hola input[type="email"]')).toBeVisible();
  await page.goBack();
  await expect(page.locator(".tt-hola .c-ma")).toHaveCount(0);
  await principal(page).click(); await principal(page).click();
  await expect(page.locator('.tt-hola .h-pro.on')).toHaveAttribute("data-e", "2");
  await page.goBack();
  await expect(page.locator('.tt-hola .h-pro.on')).toHaveAttribute("data-e", "1");
});

// Se escribía dos veces: detrás de la pantalla de carga y al irse esta. El texto parpadeaba y el botón que ibas a tocar ya era otro (24/12/2026).
test("Bienvenida: la primera pantalla se pinta una sola vez, y al irse la de carga solo entra la ardilla", async ({ page }) => {
  await page.addInitScript(() => {
    window.__pintados = [];
    new MutationObserver((l) => { for (const m of l) for (const n of m.addedNodes) if (n.matches && n.matches(".tt-hola .h-tx > h1, .tt-hola .h-bot > button")) window.__pintados.push(n.textContent); }).observe(document, { childList: true, subtree: true });
  });
  await page.goto("/");
  await espera(page);
  await page.waitForTimeout(1500);
  const pintados = await page.evaluate(() => window.__pintados);
  expect(pintados).toEqual([await page.locator(".tt-hola .h-tx h1").textContent(), await principal(page).textContent(), await yaTengo(page).textContent()]);
  // Y ella ha entrado: está dentro de la pantalla, no esperando fuera.
  const ella = await page.locator(".tt-hola .ella").boundingBox();
  expect(ella.x + ella.width / 2).toBeLessThan(page.viewportSize().width);
});

test("Candado: «No puedo desbloquear» es un botón de 44 px, de 14 px y sin subrayado", async ({ page }) => {
  await seedLoggedInDashboard(page, { settings: { autoPrices: false, theme: "light" } });
  await page.addInitScript(() => { localStorage.setItem("bio_cred", JSON.stringify({ id: "x" })); });
  await page.goto("/");
  const cant = page.getByRole("button", { name: "No puedo desbloquear" });
  await expect(cant).toBeVisible({ timeout: 20_000 });
  const estilo = await cant.evaluate((el) => { const cs = getComputedStyle(el); return { h: el.getBoundingClientRect().height, fs: parseFloat(cs.fontSize), deco: cs.textDecorationLine }; });
  expect(estilo.h).toBeGreaterThanOrEqual(44);
  expect(estilo.fs).toBeGreaterThanOrEqual(14);
  expect(estilo.deco).toBe("none");
});

test("Panel de cuenta en tema Claro: tarjeta con la superficie del tema, no el verde oscuro fijo", async ({ page }) => {
  await page.addInitScript(() => { try { document.documentElement.setAttribute("data-theme", "light"); } catch (e) {} });
  await tablasVacias(page);
  await page.goto("/");
  await espera(page); await saltar(page).click();
  await page.locator(".tour-btns button").first().click({ timeout: 10_000 });
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
  await page.locator(".v4-avatar").first().click(); await page.locator('[data-act="perfil-entrar"]').click();
  const campo = page.locator('input[type="email"], input[autocomplete="email"], input[autocomplete="username"]').first();
  await expect(campo).toBeVisible();
  const r = await campo.evaluate((el) => {
    const card = el.parentElement; const surf = getComputedStyle(document.documentElement).getPropertyValue("--surface").trim();
    const probe = document.createElement("div"); probe.style.background = surf; document.body.appendChild(probe);
    const want = getComputedStyle(probe).backgroundColor; probe.remove();
    return { got: getComputedStyle(card).backgroundColor, want };
  });
  expect(r.got).toBe(r.want);
});

// Fallo real (24/12/2026): al irse la pantalla de carga, la bienvenida volvía a su primera pantalla y se llevaba lo ya tocado.
test("tocar «Ya tengo cuenta» nada más aparecer no te devuelve a la primera pantalla", async ({ page }) => {
  await page.addInitScript(() => {
    const t = setInterval(() => {
      const b = document.querySelector(".tt-hola .h-bot .li");
      if (b && document.getElementById("mc-load")) { clearInterval(t); window.__pronto = true; b.click(); }
    }, 5);
  });
  await page.goto("/");
  await espera(page);
  expect(await page.evaluate(() => window.__pronto), "se tocó con la pantalla de carga aún puesta").toBe(true);
  await page.waitForTimeout(600);
  await expect(page.locator(".tt-hola .c-pa")).toBeVisible();
});

test("si la bienvenida no llega la primera vez, se entra igual y sale al volver a abrir; con un gasto apuntado, ya no", async ({ page }) => {
  let corta = true;
  await page.route(/tutoriales\.js/, (r) => (corta ? r.abort() : r.continue()));
  await tablasVacias(page);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 40_000 });
  await expect(page.locator(".tt-hola")).toHaveCount(0);
  const guardado = () => page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3")).onboarded);
  await expect.poll(guardado).toBe(true);
  await page.locator(".tour-btns button").first().click({ timeout: 10_000 });
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3")).tourSeen)).toBe(true);
  corta = false;
  await page.reload();
  await expect(page.locator(".tt-hola")).toBeVisible({ timeout: 30_000 });
  // El tour que ya vio no se repite al salir de ella.
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await page.locator(".tt-hola .h-sal").click();
  await expect(page.locator(".tt-hola")).toHaveCount(0);
  await page.waitForTimeout(2000);
  await expect(page.locator(".tour-wrap")).toHaveCount(0);
  // Quien ya ha apuntado algo no la vuelve a ver, tampoco con la marca puesta.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("micartera_v3")); s.onboarded = true;
    localStorage.setItem("micartera_v3", JSON.stringify(s)); localStorage.setItem("_bienvPend", "1");
    localStorage.setItem("micartera_v3_exp", JSON.stringify([{ id: "g1", date: new Date().toISOString().slice(0, 10), merchant: "Panadería", amount: 2, category: "super" }]));
  });
  await page.reload();
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".tt-hola")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("_bienvPend"))).toBe(null);
});
