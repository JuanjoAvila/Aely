import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
import { sellarCsp } from "../scripts/csp-sellar.mjs";

// La página que se publica lleva sellada la huella de cada script: si la prueba cambia uno, se vuelve a sellar, o el navegador no lo ejecuta.
const resellar=(antes,html)=>/'sha256-/.test(antes)?sellarCsp(html).html:html;

async function openVersion(page, version, seenVersion, paused = false) {
  const now = new Date("2026-09-15T12:00:00Z");
  await page.clock.install({ time: now });
  if (paused) await page.clock.pauseAt(new Date(now.getTime() + 1000));
  await seedLoggedInDashboard(page, { __seenVersion: seenVersion });
  // Se sella la respuesta que recibe el navegador, sin cambiar la app ni los ficheros generados.
  await page.route("**/", async route => {
    const response = await route.fetch();
    const html = await response.text(), body = html.replace(/APP_VERSION:\s*"[^"]*"/, "APP_VERSION: " + JSON.stringify(version));
    await route.fulfill({ response, body: resellar(html, body) });
  });
  await page.addInitScript(() => {
    window.__newsWasMounted = false;
    new MutationObserver(() => {
      if (document.querySelector(".wn-panel")) window.__newsWasMounted = true;
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto("/");
  if (paused) await expect.poll(async () => {
    await page.clock.runFor(25);
    return page.locator(".botnav").count();
  }).toBe(1);
  await expect(page.locator(".botnav")).toBeVisible();
}

for (const [version, seen] of [["dev", "dev"], ["4.23.1.7", "4.23.1"]]) {
  test("Novedades ya vistas no aparecen después del helper: " + version, async ({ page }) => {
    await openVersion(page, version, seen);
    await dismissNews(page);
    // Ejecuta los timers reales de la app: si cambia su regla y programa el popup, esto falla.
    await page.clock.runFor(2000);
    await expect(page.locator(".wn-panel")).toHaveCount(0);
    expect(await page.evaluate(() => window.__newsWasMounted)).toBe(false);
  });
}

for (const withSeedMarker of [true, false]) {
  test("Novedades tardías se esperan y se cierran" + (withSeedMarker ? "" : " sin garantía del fixture"), async ({ page }) => {
    await openVersion(page, "4.23.1.8", "4.22.0", true);
    if (!withSeedMarker) await page.evaluate(() => { delete window.__e2eNewsSeenVersion; });
    await expect(page.locator(".wn-panel")).toHaveCount(0);
    const closing = dismissNews(page);
    await page.clock.runFor(2000);
    await closing;
    expect(await page.evaluate(() => window.__newsWasMounted)).toBe(true);
    await expect(page.locator(".wn-panel")).toHaveCount(0);
  });
}

/* En iPad no hay botón de atrás y «¡Entendido!» queda al final de una página de más de 2.000 px:
   sin una ✕ que acompañe al bajar, no se veía cómo salir (visto en un iPad real el 22/12/2026). */
for (const viewport of [{ width: 834, height: 1194 }, { width: 390, height: 844 }]) {
  test("la ✕ de Novedades sigue a la vista al final y cierra · " + viewport.width, async ({ page }) => {
    await page.setViewportSize(viewport);
    await seedLoggedInDashboard(page, { __seenVersion: "4.22.0" });
    await page.goto("/");
    const news = page.locator(".wn-panel");
    await expect(news).toBeVisible({ timeout: 15_000 });
    await page.waitForFunction(() => !document.getElementById("mc-load"));
    // Muesca simulada: la ✕ no puede quedar debajo de la hora.
    await page.evaluate(() => document.documentElement.style.setProperty("--safe-top", "47px"));
    await news.getByRole("button", { name: /anteriores/ }).click();
    const [closeName, okName] = await page.evaluate(() => [t("au_close"), t("wn_close")]);
    // Las notas completas llegan por red y alargan la página: se baja hasta que el final lo sea.
    await expect(async () => {
      const end = await news.evaluate(el => { el.scrollTop = el.scrollHeight; return el.scrollTop; });
      expect(end).toBeGreaterThan(viewport.height);
      // 0.99 y no 1: WebKit redondea a medio píxel y da 0,99996 con el botón entero a la vista.
      await expect(news.getByRole("button", { name: okName, exact: true })).toBeInViewport({ ratio: 0.99, timeout: 500 });
    }).toPass({ timeout: 10_000 });
    const close = news.getByRole("button", { name: closeName, exact: true });
    await expect(close).toBeInViewport({ ratio: 1 });
    await expect.poll(async () => (await close.boundingBox()).y).toBeGreaterThanOrEqual(47);
    // Ni una línea de la lista asoma por encima de la cabecera, tampoco en la franja de la hora.
    expect(await page.evaluate(() => [2, 24, 46].every(y =>
      !!document.elementFromPoint(innerWidth / 2, y).closest(".wn-head")))).toBe(true);
    await close.click();
    await expect(news).toHaveCount(0);
  });
}
