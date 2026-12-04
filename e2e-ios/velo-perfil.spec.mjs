import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, estadoHeredado } from "../e2e/fixtures.mjs";

/* El velo del perfil tiene que DESAPARECER del todo al cerrarse, no solo quedarse a opacidad 0
   (04/12/2026). En la app nativa de iOS, tras perfil → «Ir a Ajustes» → «Volver», la WebView dejaba
   el velo pintado encima de todo (blanco 255 → 192 en cada captura posterior, run 47249671171)
   aunque por dentro la capa decía `opacity:0`, sin `.on`, sin desenfoque y con su `transitionend`
   ya recibido: el compositor de WKWebView se quedaba con el último fotograma de la capa. Este WebKit
   de escritorio no tiene ese fallo, así que lo que se comprueba aquí es la cura —que la capa
   cerrada esté `visibility:hidden` y salga del pintado— y el brillo real lo vigila el recorrido
   nativo (`ios/UITests/AelyCapturas.swift`). */
const HOY = "2026-10-14";

test("tras perfil → Ajustes → Volver el velo queda fuera del pintado", async ({ page }) => {
  const b = estadoHeredado(HOY);
  await page.clock.install({ time: new Date(HOY + "T12:00:00Z") });
  await seedLoggedInDashboard(page, { __seedOnce: true, ...b, obAccounts: b.obAccounts.map((o) => ({ ...o, key: o.id })),
    settings: { lang: "es", autoPrices: false, theme: "green" } });
  await page.goto("/");
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  const velo = page.locator(".profile-dim-layer");

  await page.locator(".v4-avatar").first().tap();
  await expect(velo).toHaveCSS("visibility", "visible", { timeout: 3_000 });
  await expect(velo).toHaveCSS("opacity", "1");

  await page.locator('[data-act="perfil-ajustes"]').tap();
  await expect(page.locator(".settings-push.open")).toHaveCount(1, { timeout: 3_000 });
  await page.getByRole("button", { name: "Volver" }).first().tap();
  await expect(page.locator(".settings-push.open")).toHaveCount(0, { timeout: 3_000 });

  await expect(velo).not.toHaveClass(/\bon\b/);
  await expect(velo).toHaveCSS("opacity", "0", { timeout: 3_000 });
  await expect(velo).toHaveCSS("visibility", "hidden", { timeout: 3_000 });
});
