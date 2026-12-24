/* Ajustes enseña OTA y APK (2026-07-26): sin esto no sabías si el icono nuevo estaba
 * instalado o seguías en una APK vieja aunque la web ya estuviera al día. */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

test("Ajustes muestra web/OTA y APK cuando el puente nativo responde", async ({ page }) => {
  await page.addInitScript(() => {
    window.Capacitor = {
      Plugins: {
        MiCartera: {
          appInfo: async () => ({ versionName: "4.12.0", versionCode: 35 }),
        },
      },
    };
  });
  await seedLoggedInDashboard(page);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);

  await page.locator(".v4-avatar").click();
  await expect(page.locator(".profile-pull.open")).toBeVisible({ timeout: 5_000 });
  await page.getByRole("button", { name: /Ir a Ajustes|Go to Settings|Ves a Configuració/i }).click();
  const ajustes = page.locator(".settings-push.open");
  await expect(ajustes).toBeVisible({ timeout: 5_000 });

  // Pie permanente: «Fuvy · web vX · app Y» (en e2e la web puede ser «vdev»).
  const pie = ajustes.getByText(/Fuvy · web v/i);
  await expect(pie).toBeVisible();
  await expect(pie).toContainText(/app 4\.12\.0/i);
});

test("en el navegador (sin puente) Ajustes enseña solo la versión web", async ({ page }) => {
  await seedLoggedInDashboard(page);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await dismissNews(page);

  await page.locator(".v4-avatar").click();
  await page.getByRole("button", { name: /Ir a Ajustes|Go to Settings|Ves a Configuració/i }).click();
  const ajustes = page.locator(".settings-push.open");
  await expect(ajustes).toBeVisible({ timeout: 5_000 });

  const pie = ajustes.getByText(/Fuvy · v/i);
  await expect(pie).toBeVisible();
  // Sin puente nativo no se inventa una APK: solo el número web.
  await expect(pie).not.toContainText(/web v.*· app /i);
});

// La licencia del logo de Filmin (CC BY-SA) pide autor, original, licencia y «adaptado» en un sitio fijo.
for (const [lang, texto] of [["es", /^Logo de Filmin: .*, adaptado$/], ["en", /^Filmin logo: .*, adapted$/], ["ca", /^Logotip de Filmin: .*, adaptat$/]]) {
  test("el crédito del logo de Filmin está al pie de Ajustes, a 360 px: " + lang, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await seedLoggedInDashboard(page, { settings: { lang } });
    await page.goto("/");
    await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
    await dismissNews(page);
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
    const credito = page.locator(".settings-push.open").getByTestId("credito-filmin");
    await credito.scrollIntoViewIfNeeded();
    await expect(credito).toBeInViewport();
    await expect(credito).toHaveText(texto);
    await expect(credito).toContainText("Comunidad Filmin S.L., Wikimedia Commons, CC BY-SA 4.0");
    await expect(credito.getByRole("link", { name: "Wikimedia Commons" })).toHaveAttribute("href", "https://commons.wikimedia.org/wiki/File:Logotipo_Filmin_2023.png");
    await expect(credito.getByRole("link", { name: "CC BY-SA 4.0" })).toHaveAttribute("href", "https://creativecommons.org/licenses/by-sa/4.0/");
    expect(await credito.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  });
}
