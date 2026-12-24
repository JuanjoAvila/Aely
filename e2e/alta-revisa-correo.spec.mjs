import { test, expect } from "@playwright/test";
import { crea, espera, hola, titulo } from "./helpers/bienvenida.mjs";

// #826 fila 14 (10/12/2026): con «Confirmar correo» encendido, el alta vuelve SIN sesión. La hoja
// tiene que quedarse diciendo «revisa tu correo» (antes: «✓ Cuenta creada» y fuera, sin poder
// entrar). Y con el captcha apagado (sin clave de sitio) no viaja ningún token ni se carga Turnstile.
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
  await page.goto("/");
  await espera(page);
  await crea(page, "alta@example.invalid", "una-clave-de-prueba-larga");
  const hoja = hola(page);
  await expect(titulo(page)).toHaveText(/Revisa tu correo|Check your email|Revisa el teu correu/, { timeout: 10_000 });
  await expect(hoja).toContainText("alta@example.invalid");
  expect(cuerpo && cuerpo.email).toBe("alta@example.invalid");
  expect(cuerpo.gotrue_meta_security && cuerpo.gotrue_meta_security.captcha_token).toBeFalsy();
  expect(turnstile).toEqual([]);
  // «Usar otro correo» vuelve al formulario de alta sin perder el correo escrito.
  await hoja.getByRole("button", { name: /Usar otro correo|Use another email|Fes servir un altre correu/ }).click();
  await expect(page.locator(".tt-hola .h-ok")).toBeVisible();
  await expect(page.locator('input[type="email"]')).toHaveValue("alta@example.invalid");
});
