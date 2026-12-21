import { test, expect } from "@playwright/test";

// Lista de salida fila 5 (12/12/2026): el alta exige aceptar términos y privacidad con una casilla
// que nace SIN marcar, y los dos textos se leen dentro de la app (sin saltar al navegador). Si la
// casilla se premarca o el botón deja pasar sin ella, se crearían cuentas sin consentimiento.
test("alta: sin la casilla no se crea cuenta; términos y privacidad se abren dentro", async ({ page }) => {
  let altas = 0;
  await page.route("**/auth/v1/signup**", async (route) => {
    altas++;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      id: "00000000-0000-4000-8000-00000000a15b", aud: "authenticated", role: "", email: "alta@example.invalid",
      confirmation_sent_at: "2026-12-12T10:00:00Z", app_metadata: {}, user_metadata: {}, identities: [],
      created_at: "2026-12-12T10:00:00Z", updated_at: "2026-12-12T10:00:00Z" }) });
  });
  await page.goto("/");
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await page.getByRole("button", { name: /Crear cuenta nueva|Create a new account|Crea un compte nou/ }).click();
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
