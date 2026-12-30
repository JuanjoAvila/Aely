/* ANDROID SIGUE COMO SE MIDIÓ (08/12/2026). Para el iPad se afinaron cosas detrás de `mcIsIOS()`,
 * `html.mc-ios`, `@supports` de WebKit y la pantalla ancha (ver e2e-ios/ipad-fluidez.spec.mjs).
 * Aquí se vigila que en Chromium a tamaño de móvil NADA de eso se encienda: el asiento del carrusel
 * usa scroll en la WebView o sigue por rAF en la web, sin WAAPI en el track. Las franjas
 * de los márgenes no se pintan, y el trabajo «para cuando haya hueco» va por requestIdleCallback. */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

test.beforeEach(async ({ page }) => { await installFixtureClock(page); });

test("Chromium móvil: asiento sin WAAPI, sin mc-ios, sin franjas y con requestIdleCallback", async ({ page }) => {
  await seedLoggedInDashboard(page);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);

  const base = await page.evaluate(() => ({
    ios: document.documentElement.classList.contains("mc-ios"),
    franjas: [...document.querySelectorAll(".mc-margen")].map((e) => getComputedStyle(e).display),
    ric: typeof requestIdleCallback,
    cola: typeof _mcIdleCola === "undefined" ? -1 : _mcIdleCola.length,
    clip: getComputedStyle(document.querySelector(".settings-push.aj-cajon")).clipPath,
  }));
  expect(base.ios).toBe(false);
  expect(base.franjas).toEqual(["none", "none"]);
  expect(base.ric).toBe("function");
  expect(base.cola).toBe(0);
  expect(base.clip).toBe("none");

  // Toque en la barra: mismo asentamiento que el gesto. A mitad, el track se mueve SIN WAAPI.
  const muestras = await page.evaluate(async () => {
    const tr = document.querySelector(".track");
    document.querySelector('.botnav-tab[data-tour="gastos"]').click();
    const out = [];
    for (const ms of [60, 140]) {
      await new Promise((r) => setTimeout(r, ms === 60 ? 60 : 80));
      out.push({ tf: getComputedStyle(tr).transform, anims: tr.getAnimations().length, x: tr.scrollLeft });
    }
    return out;
  });
  expect(muestras.every((m) => m.anims === 0)).toBe(true);
  if (process.env.MC_E2E_ANDROID === "1") {
    expect(muestras.map(m => m.tf)).toEqual(["none", "none"]);
    expect(muestras[1].x).toBeGreaterThan(muestras[0].x);
    await expect.poll(() => page.locator(".track-nativo").evaluate(t => Math.abs(t.scrollLeft - t.clientWidth))).toBeLessThan(1);
  } else {
    expect(muestras[0].tf).not.toBe(muestras[1].tf);
  }
  await expect.poll(() => page.evaluate(() => document.querySelector(".botnav-tab.active").getAttribute("data-tour"))).toBe("gastos");
});
