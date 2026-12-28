import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, estadoHeredado } from "./fixtures.mjs";

/* ORDENADOR A LO ANCHO (23/12/2026, #1204). Usa la maqueta de tableta, pero en pantallas grandes se
   quedaba en 1040 px, en ventanas bajas volvía a la columna de móvil y Escape no cerraba casi nada.
   Aquí hay ratón y no dedo: el Pixel 5 de la configuración se deshace entero. */
test.use({ isMobile: false, hasTouch: false, deviceScaleFactor: 1, viewport: { width: 1440, height: 900 },
  userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" });

const HOY = "2026-10-14", PESTANAS = ["inicio", "gastos", "plan", "cartera"];
const HOST = ".page.page-scroll-host";

async function arranca(page, extra) {
  const b = { ...estadoHeredado(HOY), ...extra };
  await page.clock.install({ time: new Date(HOY + "T12:00:00Z") });
  await seedLoggedInDashboard(page, { __seedOnce: true, ...b, obAccounts: b.obAccounts.map((o) => ({ ...o, key: o.id })),
    settings: { lang: "es", autoPrices: false, theme: "green" } });
  await page.goto("/");
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
}
async function ve(page, tour) {
  const tab = page.locator('.botnav [data-tour="' + tour + '"]');
  await tab.click();
  await expect(tab).toHaveClass(/active/);
  await expect(page.locator(HOST)).toHaveCount(1);
  await page.waitForTimeout(600);
}
const clases = (page) => page.evaluate(() => ["mc-ancho", "mc-pc"].filter((c) => document.documentElement.classList.contains(c)));
const contenido = (page) => page.locator(HOST).evaluate((h) => {
  const s = getComputedStyle(h);
  return { w: Math.round(h.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)), sobra: h.scrollWidth - h.clientWidth };
});

// [ancho, alto, contenido]: hasta 1.444 px, los 1040 de la tableta; el tope, 1440.
for (const [width, height, w] of [[1280, 720, 1040], [1280, 585, 1040], [1440, 900, 1040], [1920, 1080, 1382], [2560, 1440, 1440]]) {
  test("las cuatro pestañas a " + width + "x" + height, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await arranca(page);
    expect(await clases(page)).toEqual(["mc-ancho", "mc-pc"]);
    for (const tour of PESTANAS) {
      await ve(page, tour);
      const c = await contenido(page);
      expect(Math.abs(c.w - w), tour + ": contenido de " + c.w + " px").toBeLessThanOrEqual(1);
      expect(c.sobra, tour + ": se desplaza de lado").toBeLessThanOrEqual(1);
    }
  });
}

test("una ventana estrecha o muy baja sigue en la columna de siempre", async ({ page }) => {
  await arranca(page);
  for (const [width, height] of [[640, 900], [1280, 400]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => clases(page), width + "x" + height).toEqual([]);
  }
});

test("Escape cierra Ajustes, el perfil, Apuntar y la ficha de un gasto, y solo la capa de arriba", async ({ page }) => {
  await arranca(page);
  const ajustes = page.locator(".settings-push.aj-cajon"), perfil = page.locator(".profile-pull"), apuntar = page.locator(".v4-exp-sheet");
  await page.evaluate(() => window.dispatchEvent(new Event("mc-open-settings")));
  await expect(ajustes).toHaveClass(/open/);
  await page.waitForTimeout(500);
  await page.keyboard.press("Escape");
  await expect(ajustes).not.toHaveClass(/open/);

  await page.locator(HOST + ' [data-tour="avatar"]').click();
  await expect(perfil).toHaveClass(/open/);
  await page.waitForTimeout(500);
  await page.keyboard.press("Escape");
  await expect(perfil).not.toHaveClass(/open/);

  await ve(page, "gastos");
  await page.locator(".botnav-fab").click();
  await expect(apuntar).toBeVisible();
  await page.waitForTimeout(500);
  await page.keyboard.press("Escape");
  await expect(apuntar).toHaveCount(0);

  await page.locator(HOST + " button.v4-mov").first().click();
  const ficha = page.locator(".v4-sheet:visible");
  await expect(ficha.first()).toBeVisible();
  await page.waitForTimeout(500);
  await page.keyboard.press("Escape");
  await expect(ficha).toHaveCount(0);
  // Sin nada abierto, Escape no se lleva la pestaña ni saca de la app.
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  await expect(page.locator('.botnav [data-tour="gastos"]')).toHaveClass(/active/);
});

test("la rueda mueve la lista de Gastos también desde los márgenes", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 700 });
  await arranca(page);
  await ve(page, "gastos");
  const host = page.locator(HOST);
  for (const x of [40, 1200, 1880]) {
    await host.evaluate((h) => { h.scrollTop = 0; });
    await page.mouse.move(x, 400);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => host.evaluate((h) => h.scrollTop), "ratón en x=" + x).toBeGreaterThan(50);
  }
});

test("con el tabulador se llega a la barra de abajo y Enter cambia de pestaña", async ({ page }) => {
  await arranca(page);
  const enBarra = () => page.evaluate(() => document.activeElement.getAttribute("data-tour"));
  for (let i = 0; i < 60 && (await enBarra()) !== "gastos"; i++) await page.keyboard.press("Tab");
  expect(await enBarra()).toBe("gastos");
  await page.keyboard.press("Enter");
  await expect(page.locator('.botnav [data-tour="gastos"]')).toHaveClass(/active/);
});

/* Un iPad con trackpad dice ser un Mac con puntero fino; lo delata la pantalla táctil. */
test("un iPad con trackpad no se toma por un ordenador", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "platform", { get: () => "MacIntel" });
    Object.defineProperty(Navigator.prototype, "maxTouchPoints", { get: () => 5 });
  });
  await page.setViewportSize({ width: 1366, height: 1024 });
  await arranca(page);
  expect(await clases(page)).toEqual(["mc-ancho"]);
  await page.setViewportSize({ width: 1366, height: 585 });
  await page.waitForTimeout(300);
  expect(await clases(page)).not.toContain("mc-pc");
});
