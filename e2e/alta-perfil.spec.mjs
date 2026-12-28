/* Crear cuenta y entrar desde Perfil: la hoja de siempre (`AuthPanel`). La primera apertura lleva las suyas dentro
 * (24/12/2026) y sus pruebas dejaron de pasar por aquí; quien dijo «Saltar» o cerró la sesión sigue usando esta. */
import { test, expect } from "@playwright/test";
import { nubeFalsa } from "./helpers/nube-falsa.mjs";
import { espera, saltaPaseo, saltar } from "./helpers/bienvenida.mjs";

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, serviceWorkers: "block", locale: "es-ES" });

async function puerta(page, cual) {
  // Con el SDK de verdad y sin sesión, la app lee tablas al arrancar: vacías, y nunca las de producción.
  await page.route("**/rest/v1/**", (r) => r.fulfill({ json: [], headers: { "access-control-allow-origin": "*" } }));
  await page.goto("/");
  await espera(page);
  await saltar(page).click();
  await saltaPaseo(page);
  await page.locator(".v4-avatar").first().click();
  await page.locator('[data-act="perfil-' + cual + '"]').click();
  await expect(page.getByTestId("auth-title")).toBeVisible();
}

test("alta: sin la casilla no se crea cuenta; términos y privacidad se abren dentro", async ({ page }) => {
  let altas = 0;
  await page.route("**/auth/v1/signup**", async (route) => {
    altas++;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      id: "00000000-0000-4000-8000-00000000a15b", aud: "authenticated", role: "", email: "alta@example.invalid",
      confirmation_sent_at: "2026-12-12T10:00:00Z", app_metadata: {}, user_metadata: {}, identities: [],
      created_at: "2026-12-12T10:00:00Z", updated_at: "2026-12-12T10:00:00Z" }) });
  });
  await puerta(page, "crear");
  await page.locator('input[type="email"]').fill("alta@example.invalid");
  await page.locator('input[type="password"]').fill("una-clave-de-prueba-larga");
  const casilla = page.getByTestId("auth-accept").locator('input[type="checkbox"]');
  const crear = page.getByRole("button", { name: /^(Crear cuenta|Create account|Crea un compte)$/ });
  await expect(casilla).not.toBeChecked();
  await expect(crear).toBeDisabled();

  // Términos: panel in-app, por encima de la hoja, marcado como borrador; atrás vuelve a la hoja.
  await page.getByTestId("auth-accept").getByRole("link", { name: /términos de uso|terms of use|termes d'ús/ }).click();
  await expect(page.getByText(/BORRADOR|DRAFT|ESBORRANY/)).toBeVisible();
  await page.locator("[data-act=\"back\"]").last().click();
  await expect(page.getByTestId("auth-title")).toBeVisible();

  // Privacidad: el mismo panel con el texto de privacidad.
  await page.getByTestId("auth-accept").getByRole("link", { name: /política de privacidad|privacy policy|política de privacitat/ }).click();
  await expect(page.getByText(/Qué datos guardamos|What we store|Quines dades desem/)).toBeVisible();
  await page.locator("[data-act=\"back\"]").last().click();
  await expect(page.getByTestId("auth-title")).toBeVisible();

  expect(altas).toBe(0);
  await expect(casilla).not.toBeChecked(); // abrir los textos no marca la casilla por debajo
  await casilla.check();
  await expect(crear).toBeEnabled();
  await crear.click();
  await expect(page.getByTestId("auth-mail")).toBeVisible({ timeout: 10_000 });
  expect(altas).toBe(1);
});

test("alta sin sesión: la hoja pide revisar el correo y no manda captcha", async ({ page }) => {
  let cuerpo = null;
  await page.route("**/auth/v1/signup**", async (route) => {
    cuerpo = JSON.parse(route.request().postData() || "{}");
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      id: "00000000-0000-4000-8000-00000000a14a", aud: "authenticated", role: "", email: "alta@example.invalid",
      confirmation_sent_at: "2026-12-10T10:00:00Z", app_metadata: {}, user_metadata: {}, identities: [],
      created_at: "2026-12-10T10:00:00Z", updated_at: "2026-12-10T10:00:00Z" }) });
  });
  const turnstile = [];
  page.on("request", (r) => { if (/challenges\.cloudflare\.com/.test(r.url())) turnstile.push(r.url()); });
  await puerta(page, "crear");
  await page.locator('input[type="email"]').fill("alta@example.invalid");
  await page.locator('input[type="password"]').fill("una-clave-de-prueba-larga");
  await page.getByTestId("auth-accept").locator('input[type="checkbox"]').check(); // obligatoria desde 12/12
  await page.getByRole("button", { name: /^(Crear cuenta|Create account|Crea un compte)$/ }).click();
  const hoja = page.getByTestId("auth-mail");
  await expect(hoja).toBeVisible({ timeout: 10_000 });
  await expect(hoja).toContainText("alta@example.invalid");
  expect(cuerpo && cuerpo.email).toBe("alta@example.invalid");
  expect(cuerpo.gotrue_meta_security && cuerpo.gotrue_meta_security.captcha_token).toBeFalsy();
  expect(turnstile).toEqual([]);
  // «Usar otro correo» vuelve al formulario de alta sin perder el correo escrito.
  await hoja.getByRole("button", { name: /Usar otro correo|Use another email|Fes servir un altre correu/ }).click();
  await expect(page.getByTestId("auth-title")).toHaveText(/Crear cuenta|Create account|Crea un compte/);
  await expect(page.locator('input[type="email"]')).toHaveValue("alta@example.invalid");
});

// El botón se ve un pelo antes de que la ardilla llegue: ese toque se perdía y el paseo se quedaba puesto (28/12/2026).
test("paseo: «Ahora no» tocado nada más verse también cierra", async ({ page }) => {
  await page.route("**/rest/v1/**", (r) => r.fulfill({ json: [], headers: { "access-control-allow-origin": "*" } }));
  await page.addInitScript(() => { const mira = () => { const b = document.querySelector(".tt.guia .boc.on .boc-b button:last-child"); if (b) { window.__tocado = true; b.click(); } else requestAnimationFrame(mira); }; mira(); });
  await page.goto("/");
  await espera(page);
  await saltar(page).click();
  await page.waitForFunction(() => window.__tocado, null, { timeout: 20_000 });
  await expect(page.locator(".tt")).toHaveCount(0, { timeout: 5_000 });
});

test("paseo: dos Intro seguidos en «Sí» no se saltan el primer paso", async ({ page }) => {
  await page.route("**/rest/v1/**", (r) => r.fulfill({ json: [], headers: { "access-control-allow-origin": "*" } }));
  await page.goto("/");
  await espera(page);
  await saltar(page).click();
  const si = page.locator(".tt.guia .boc.on .boc-b button").first();
  await si.waitFor();
  await page.waitForTimeout(1500);
  // El segundo llega mientras se desvanece: con teclado, ese botón sigue teniendo el foco.
  await si.evaluate((b) => { b.click(); setTimeout(() => { window.__dos = b.isConnected; b.click(); }, 30); });
  await expect(page.locator(".tt .boc.on .boc-t")).toContainText("En Inicio", { timeout: 10_000 });
  await page.waitForTimeout(2500);
  expect(await page.evaluate(() => window.__dos)).toBe(true);
  await expect(page.locator(".tt .boc.on .boc-t")).toContainText("En Inicio");
});

test("dos Intro en la contraseña, una sola entrada", async ({ page, context }) => {
  const nube = await nubeFalsa(context);
  await puerta(page, "entrar");
  await expect(page.getByTestId("auth-title")).toBeVisible();
  const id = crypto.randomUUID(), email = id + "@example.invalid", clave = crypto.randomUUID();
  nube.usuarios.set(email, { id, email, clave });
  const peticiones = [];
  let soltar;
  const enEspera = new Promise((ok) => { soltar = ok; });
  await page.context().route(/\/auth\/v1\/token\?grant_type=password/, async (r) => {
    if (r.request().method() === "POST") {
      peticiones.push(r.request().method());
      await enEspera;
    }
    await r.fallback();
  });
  const campo = page.locator('input[autocomplete="current-password"]');
  await page.locator('input[type="email"]').fill(email);
  await campo.fill(clave);
  try {
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect.poll(() => peticiones.length, { timeout: 3000 }).toBe(1);
  } finally {
    soltar();
  }
  await expect(page.getByTestId("auth-title")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => /auth-token$/.test(k)).length)).toBe(1);
  expect(peticiones).toEqual(["POST"]);
});

test("Intro respeta el consentimiento y la composición del teclado", async ({ page, context }) => {
  const nube = await nubeFalsa(context);
  await puerta(page, "crear");
  const campo = page.locator('input[autocomplete="new-password"]');
  await page.locator('input[type="email"]').fill(crypto.randomUUID() + "@example.invalid");
  await campo.fill(crypto.randomUUID());
  let altas = 0;
  page.on("request", (r) => { if (/\/auth\/v1\/signup/.test(r.url()) && r.method() === "POST") altas++; });
  await campo.press("Enter");
  await expect(page.getByTestId("auth-accept").locator("input")).not.toBeChecked();
  await page.getByTestId("auth-accept").locator("input").check();
  await campo.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  await campo.dispatchEvent("keydown", { key: "Enter", repeat: true });
  await expect(page.locator('button:visible').filter({ hasText: /^(Crear cuenta|Create account|Crea un compte)$/ }).last()).toBeEnabled();
  expect(altas).toBe(0);
  await campo.press("Enter");
  await expect(page.getByTestId("auth-title")).toHaveCount(0);
  expect(altas).toBe(1);
  expect(nube.usuarios.size).toBe(1);
});

test("tras un error se puede corregir y reintentar", async ({ page, context }) => {
  const nube = await nubeFalsa(context);
  await puerta(page, "entrar");
  const id = crypto.randomUUID(), email = id + "@example.invalid", clave = crypto.randomUUID();
  nube.usuarios.set(email, { id, email, clave });
  const campo = page.locator('input[autocomplete="current-password"]');
  await page.locator('input[type="email"]').fill(email);
  await campo.fill(crypto.randomUUID());
  const error = page.waitForResponse((r) => /\/auth\/v1\/token/.test(r.url()) && r.status() === 400);
  await campo.press("Enter");
  await error;
  await expect(page.locator('input[type="password"] ~ button').first()).toBeEnabled();
  await campo.fill(clave);
  await campo.press("Enter");
  await expect(page.getByTestId("auth-title")).toHaveCount(0);
});
