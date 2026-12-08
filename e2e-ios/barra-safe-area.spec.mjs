import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, estadoHeredado } from "../e2e/fixtures.mjs";

/* La barra de abajo en un iPhone con muesca (08/12/2026, captura del iPhone de su madre: la barra
   se veía «subida, con hueco debajo»). Las pestañas quedaban a 44 px del borde: los 34 de la zona
   del indicador de inicio MÁS los 10 que la barra deja debajo en Android. Una barra nativa de iOS
   acaba justo donde empieza esa zona, y eso es lo que se exige aquí.
   Playwright da `env(safe-area-inset-*)` = 0, así que se inyecta lo que daría el iPhone en las
   variables que lee la app (`--safe-top`/`--safe-bottom`). Pantalla entera de 390x844, como desde
   el icono o la app nativa (sin las barras de Safari). Android no tiene `html.mc-ios`: su barra la
   vigila e2e/fluidez-android-intacta.spec.mjs. */

const HOY = "2026-10-14";
const SEGURA = 34;
test.use({ viewport: { width: 390, height: 844 } });

async function arranca(page, settings) {
  // En WebKit el script de arranque puede correr antes de que exista <html>: se reintenta al
  // cambiar de estado el documento, que es antes de pintar nada de la app.
  await page.addInitScript((s) => {
    const pon = () => {
      const h = document.documentElement;
      if (!h) return false;
      h.style.setProperty("--safe-bottom", s + "px");
      h.style.setProperty("--safe-top", "47px");
      return true;
    };
    try { if (!pon()) document.addEventListener("readystatechange", pon, { once: true }); } catch (e) {}
  }, SEGURA);
  const b = estadoHeredado(HOY);
  await page.clock.install({ time: new Date(HOY + "T12:00:00Z") });
  await seedLoggedInDashboard(page, { __seedOnce: true, ...b, obAccounts: b.obAccounts.map((o) => ({ ...o, key: o.id })),
    settings: { lang: "es", autoPrices: false, theme: "green", ...settings } });
  await page.goto("/");
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
}

// La zona segura se mide con una sonda DENTRO de la barra: así lleva el mismo zoom de la letra que
// las pestañas y las tres medidas salen en las mismas unidades.
const mide = (page) => page.evaluate(() => {
  const nav = document.querySelector(".botnav"), r = nav.getBoundingClientRect();
  const sonda = document.createElement("i");
  sonda.style.cssText = "position:absolute;left:0;bottom:0;width:1px;height:var(--safe-bottom);pointer-events:none";
  nav.appendChild(sonda);
  const segura = sonda.getBoundingClientRect().height;
  sonda.remove();
  const pestanas = Math.max(...[...nav.querySelectorAll(".botnav-tab")].map((t) => t.getBoundingClientRect().bottom));
  return { ios: document.documentElement.classList.contains("mc-ios"), alto: window.innerHeight,
    fondo: r.bottom, segura, pestanas, hueco: r.bottom - segura - pestanas };
});

for (const [nombre, settings] of [["letra Normal (altas nuevas)", { textSize: "small" }], ["letra Grande (sin tocar)", {}]]) {
  test("iPhone: la barra pegada abajo, sin hueco bajo las pestañas — " + nombre, async ({ page }) => {
    await arranca(page, settings);
    const m = await mide(page);
    await page.screenshot({ path: "test-results-ios/capturas/barra-safe-area-" + (settings.textSize || "normal") + ".png" });
    console.log("barra-safe-area " + nombre + ": " + JSON.stringify(m));
    expect(m.ios).toBe(true);
    expect(m.segura).toBeGreaterThan(20);
    // La caja de la barra llega al borde de la pantalla: la zona segura no se suma dos veces.
    expect(Math.abs(m.alto - m.fondo)).toBeLessThanOrEqual(0.5);
    // Y las pestañas acaban donde empieza la zona del indicador de inicio, sin aire de más.
    expect(Math.abs(m.hueco)).toBeLessThanOrEqual(0.5);
  });
}
