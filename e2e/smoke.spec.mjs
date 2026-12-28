import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard } from "./fixtures.mjs";
import { titulo } from "./helpers/bienvenida.mjs";

test("arranca y muestra la marca", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#root > *").first()).toBeAttached(); // la primera apertura cuelga del body: en #root solo queda su fondo, sin texto
  await expect(page.getByText(/Fuvy|Hola|Bienvenido|Welcome|Primeros|Tu dinero/i).first()).toBeVisible({ timeout: 15_000 });
});

test("onboarding o dashboard visible", async ({ page }) => {
  await page.goto("/");
  /* El título de la primera apertura, no su texto: el copy cambia y este smoke se ponía rojo sin que
     hubiera nada roto. O la barra inferior, si ya pasó el onboarding. */
  const onboarding = titulo(page);
  const dash = page.locator(".botnav");
  await expect(onboarding.or(dash)).toBeVisible({ timeout: 15_000 });
});

test("Inicio no inventa una ganancia mensual ni hereda la racha antigua", async ({ page }) => {
  await seedLoggedInDashboard(page,{
    monthStartNet:-9000,
    streak:99,
    budgetByMonth:{},
  });
  await page.goto("/");
  await expect(page.locator('[data-tour="hero"]')).toBeVisible({timeout:15_000});
  await expect(page.locator('[data-tour="hero"] .v4-pill')).toHaveCount(0);
  // El diseño 3b sustituyó la racha por el ritmo del ciclo. Los datos viejos no deben
  // reaparecer como una racha ni como una variación sin serie diaria acreditada.
  await expect(page.getByTestId("dash-budget-streak")).toHaveCount(0);
  await expect(page.getByTestId("inicio-net-delta")).toHaveCount(0);
  await expect(page.locator(".v42-cycle-amount>.serif")).toBeVisible();
  await expect(page.locator(".v42-cycle")).not.toContainText("🔥");
});
