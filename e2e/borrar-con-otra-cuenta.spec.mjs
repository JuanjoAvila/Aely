/* BORRAR LA CUENTA O SALIR CUANDO YA HA ENTRADO OTRA PERSONA (23/12/2026). La librería espera a la red y después
 * borra la sesión que haya: si mientras tanto había entrado otra persona en otra pestaña, se quedaba fuera, y a su
 * pantalla se le cerraba Ajustes con un «Cuenta borrada» que no era suyo. Y si la red se cortaba justo al salir, la app
 * seguía dentro con una cuenta que ya no existe. Aquí, dos pestañas del mismo navegador con el SDK de verdad. */
import { test, expect } from "@playwright/test";
import { nubeFalsa } from "./helpers/nube-falsa.mjs";
import { UNO, DOS, CLAVE, raiz, pestana, idDe, lista, recarga, cierraAvisos, alta, sesiones, salir } from "./helpers/sesion.mjs";
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, serviceWorkers: "block", locale: "es-ES" });
test.describe.configure({ mode: "parallel", timeout: 120_000 });

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const puerta = () => { let abre; const p = new Promise((r) => { abre = r; }); return { p, abre }; };
const dentro = (page) => page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /auth-token$/.test(x)); return k ? JSON.parse(localStorage.getItem(k)).user.id : null; });
const ajustes = (page) => page.locator(".aj-cajon.open");
const visto = (page) => page.evaluate(() => window.__visto.join(" | "));

// `responde` y `salida`: lo que hay que esperar antes de contestar al borrado y a la salida. `corte`: la salida no llega.
async function monta(page, context, { responde, salida, corte } = {}) {
  const nube = await nubeFalsa(context);
  nube.usuarios.set(DOS, { id: "00000000-0000-4000-8000-0000000000b2", email: DOS, clave: CLAVE });
  nube.pedidos = [];
  await context.route(/\/(functions\/v1\/delete-account|auth\/v1\/logout)/, async (route) => {
    if (route.request().method() === "OPTIONS") return route.fallback();
    const borrar = /delete-account/.test(route.request().url());
    nube.pedidos.push(borrar ? "borrar" : "salir");
    await (borrar ? responde : salida);
    if (borrar) return route.fulfill({ status: 200, headers: { ...CORS, "content-type": "application/json" }, body: '{"ok":true}' });
    return corte ? route.abort("internetdisconnected") : route.fallback();
  });
  await alta(page, UNO);
  await expect.poll(() => (nube.tablas.app_state || []).length).toBe(1);
  await recarga(page); // sin el aviso de novedades ni el alta de por medio
  return nube;
}
async function abreCuenta(page) {
  await cierraAvisos(page); await pestana(page, "inicio"); await raiz(page).locator(".v4-avatar").first().click();
  await page.getByRole("button", { name: /Ajustes/ }).first().click();
  await expect(ajustes(page)).toBeVisible();
  const cuenta = page.locator("button.set-row:visible", { hasText: "Tu cuenta" }).last();
  if (!await cuenta.evaluate((b) => b.nextElementSibling.classList.contains("open"))) await cuenta.click();
  await vigila(page);
}
// Todo lo que diga la app en un aviso, aunque dure un momento.
async function vigila(page) {
  await page.evaluate(() => { window.__visto = []; new MutationObserver(() => document.querySelectorAll(".toast").forEach((x) => {
    if (window.__visto.indexOf(x.textContent) < 0) window.__visto.push(x.textContent); })).observe(document.body, { childList: true, subtree: true, characterData: true }); });
}
async function pideBorrar(page) {
  await abreCuenta(page);
  await page.locator("button:visible", { hasText: "Borrar mi cuenta" }).last().click();
  await page.locator(".tabsheet button", { hasText: "Sí, borrar todo" }).click();
  await page.locator('.tabsheet input[type="password"]').fill(CLAVE);
  await page.locator(".tabsheet button", { hasText: "Sí, borrar todo" }).click();
}
async function pideSalir(page) {
  await abreCuenta(page);
  await page.locator("button:visible", { hasText: "Cerrar sesión" }).last().click();
  await page.locator(".tabsheet button", { hasText: "Cerrar sesión" }).click();
}
const otraPestana = async (context) => { const p = await context.newPage(); await p.goto("/"); await lista(p); await p.waitForTimeout(1500); return p; };
async function entraOtra(otra, page) {
  await otra.evaluate(([mail, clave]) => cloud.signInPassword(mail, clave), [DOS, CLAVE]);
  await page.waitForTimeout(2500); // que la primera pestaña se entere
}
async function sigueDentro(page, otra, nube) {
  await page.waitForTimeout(3000);
  for (const p of [page, otra]) {
    expect(await dentro(p)).toBe(idDe(nube, DOS));
    expect(await p.evaluate(async () => { const s = await cloud.session(); return s && s.user.id; })).toBe(idDe(nube, DOS));
  }
}

test("otra persona entra antes de que conteste el borrado: ni su sesión ni su pantalla cambian", async ({ page, context }) => {
  const r = puerta(), nube = await monta(page, context, { responde: r.p }), otra = await otraPestana(context);
  await pideBorrar(page);
  await expect.poll(() => nube.pedidos).toContain("borrar");
  await entraOtra(otra, page);
  expect(await dentro(page)).toBe(idDe(nube, DOS));
  const antes = await ajustes(page).count();
  expect(antes, "Ajustes sigue abierto al entrar la otra: si no, lo de abajo no prueba nada").toBe(1);
  r.abre();
  await sigueDentro(page, otra, nube);
  expect(await ajustes(page).count()).toBe(antes);
  expect(await visto(page)).not.toContain("Cuenta borrada");
});

for (const corte of [false, true])
  test("otra persona entra con la salida del borrado ya empezada" + (corte ? " y la red cortada" : "") + ": sigue dentro", async ({ page, context }) => {
    const s = puerta(), nube = await monta(page, context, { salida: s.p, corte }), otra = await otraPestana(context);
    await pideBorrar(page);
    // Empezada: o ya se ha pedido a la nube, o la sesión ya no está porque no hacía falta pedir nada.
    await expect.poll(async () => nube.pedidos.includes("salir") || !await sesiones(page)).toBe(true);
    await entraOtra(otra, page);
    s.abre();
    await sigueDentro(page, otra, nube);
  });

for (const corte of [false, true])
  test("a solas, " + (corte ? "con la red cortada al salir" : "con la red normal") + ": la cuenta borrada queda fuera, también al volver a abrir", async ({ page, context }) => {
    const nube = await monta(page, context, { corte }), otra = await otraPestana(context);
    await pideBorrar(page);
    await expect.poll(() => visto(page)).toContain("Cuenta borrada");
    await expect.poll(() => sesiones(page)).toBe(0);
    await expect(ajustes(page)).toHaveCount(0);
    for (const p of [page, otra]) await expect.poll(() => p.evaluate(async () => !await cloud.session())).toBe(true);
    await recarga(page);
    expect(await sesiones(page)).toBe(0);
    await expect(page.getByTestId("inicio-sesion-cerrada")).toHaveCount(0); // no se le habla de una cuenta que ya borró
    expect(nube.pedidos.filter((x) => x === "borrar")).toHaveLength(1);
  });

test("cerrar sesión con otra persona entrando a la vez: la otra sigue dentro", async ({ page, context }) => {
  const s = puerta(), nube = await monta(page, context, { salida: s.p }), otra = await otraPestana(context);
  await pideSalir(page);
  await expect.poll(() => nube.pedidos).toContain("salir");
  await entraOtra(otra, page);
  s.abre();
  await sigueDentro(page, otra, nube);
  expect(await visto(page)).not.toContain("Sesión cerrada");
});

// La hoja de la cuenta que se abre para entrar: si se entra desde otra pestaña, pasa a ofrecer «Cerrar sesión».
test("cerrar sesión desde la hoja de entrar con otra persona entrando a la vez: su hoja sigue abierta", async ({ page, context }) => {
  const s = puerta(), nube = await monta(page, context), otra = await otraPestana(context);
  await salir(page);
  const bienvenida = page.locator(".v4-ob-link");
  if (await bienvenida.count()) await bienvenida.nth(0).click();
  else { await cierraAvisos(page); await pestana(page, "inicio"); await raiz(page).locator(".v4-avatar").first().click(); await page.locator('[data-act="perfil-entrar"]').click(); }
  await expect(page.getByTestId("auth-title")).toBeVisible();
  await otra.evaluate(([mail, clave]) => cloud.signInPassword(mail, clave), [UNO, CLAVE]);
  const cerrar = page.locator('button:text-is("Cerrar sesión") + button:text-is("Cerrar")');
  await expect(cerrar).toBeVisible();
  await context.route(/\/auth\/v1\/logout/, async (route) => {
    if (route.request().method() !== "OPTIONS") { nube.pedidos.push("salir-hoja"); await s.p; }
    return route.fallback();
  });
  await vigila(page);
  await cerrar.locator("xpath=preceding-sibling::button[1]").click();
  await expect.poll(() => nube.pedidos).toContain("salir-hoja");
  await entraOtra(otra, page);
  s.abre();
  await sigueDentro(page, otra, nube);
  await expect(cerrar).toBeVisible();
  expect(await visto(page)).not.toContain("Sesión cerrada");
});

test("cerrar sesión a solas: fuera en las dos pestañas", async ({ page, context }) => {
  await monta(page, context); const otra = await otraPestana(context);
  await pideSalir(page);
  await expect.poll(() => sesiones(page)).toBe(0);
  for (const p of [page, otra]) await expect.poll(() => p.evaluate(async () => !await cloud.session())).toBe(true);
});
