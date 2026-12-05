import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, estadoHeredado } from "../e2e/fixtures.mjs";

/* Humo de la PWA en WebKit a tamaño de iPhone 14 (2026-12-03). Solo datos SINTÉTICOS sembrados:
   las capturas van a `docs/ios/capturas/`, que está en un repo público.
   Cada pantalla: captura, cero `pageerror`/`console.error`, sin desbordamiento horizontal y la
   barra inferior + el FAB dentro del viewport. Esto NO es Safari de iOS (ver la config). */

/* Las del iPhone («webkit») son las de la documentación; las de cualquier otro proyecto (iPad,
   control de Chromium) van a `test-results-ios/capturas/<proyecto>/`, fuera de git, para no pisarlas
   (3/12/2026: pasarlo en iPad obligaba a devolver `docs/ios/capturas/` a mano). */
const capt = () => { const pr = test.info().project.name; return pr === "webkit" ? "docs/ios/capturas/" : "test-results-ios/capturas/" + pr + "/"; };
const HOY = "2026-10-14";

function vigilaErrores(page) {
  const errores = [];
  page.on("pageerror", (e) => errores.push("pageerror: " + (e && e.message)));
  page.on("console", (m) => { if (m.type() === "error") errores.push("console.error: " + m.text()); });
  return errores;
}

async function siembra(page, extra = {}) {
  const b = estadoHeredado(HOY);
  await page.clock.install({ time: new Date(HOY + "T12:00:00Z") });
  await seedLoggedInDashboard(page, { __seedOnce: true, ...b, obAccounts: b.obAccounts.map((o) => ({ ...o, key: o.id })),
    settings: { lang: "es", autoPrices: false, theme: "green" }, ...extra });
}

async function arranca(page) {
  await page.goto("/");
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
}

async function sinDesbordar(page, donde) {
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  expect(m.sw, donde + ": scrollWidth " + m.sw + " > innerWidth " + m.iw).toBeLessThanOrEqual(m.iw);
}

async function barraDentro(page, donde) {
  const vp = page.viewportSize();
  for (const sel of [".botnav", ".botnav-fab"]) {
    const r = await page.locator(sel).first().boundingBox();
    expect(r, donde + ": " + sel + " sin caja").not.toBeNull();
    expect(r.x, donde + ": " + sel + " sale por la izquierda").toBeGreaterThanOrEqual(-0.5);
    expect(r.y, donde + ": " + sel + " sale por arriba").toBeGreaterThanOrEqual(-0.5);
    expect(r.x + r.width, donde + ": " + sel + " sale por la derecha").toBeLessThanOrEqual(vp.width + 0.5);
    expect(r.y + r.height, donde + ": " + sel + " sale por abajo").toBeLessThanOrEqual(vp.height + 0.5);
  }
}

async function captura(page, nombre) {
  await page.waitForTimeout(700); // deja asentar las transiciones antes de la foto
  await page.screenshot({ path: capt() + nombre + ".png", animations: "disabled" });
}

function sinErrores(errores) {
  expect(errores, "errores de la página:\n" + errores.join("\n")).toEqual([]);
}

test.describe("iPhone 14 · WebKit · humo", () => {
  test("01 Inicio: arranque, SW, persistencia, barra y FAB", async ({ page }) => {
    const errores = vigilaErrores(page);
    await siembra(page);
    await arranca(page);
    await sinDesbordar(page, "Inicio");
    await barraDentro(page, "Inicio");
    await captura(page, "01-inicio");
    const sw = await page.evaluate(async () => {
      if (!("serviceWorker" in navigator)) return "sin-api";
      for (let i = 0; i < 40; i++) {
        const r = await navigator.serviceWorker.getRegistration();
        if (r) return "ok:" + (r.active || r.installing || r.waiting ? "con-worker" : "vacio");
        await new Promise((res) => setTimeout(res, 250));
      }
      return "sin-registro";
    });
    expect(sw, "service worker").toMatch(/^ok:/);
    await page.evaluate(() => localStorage.setItem("_iosProbe", "persiste"));
    await page.reload();
    await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
    const tras = await page.evaluate(() => ({ probe: localStorage.getItem("_iosProbe"), estado: !!localStorage.getItem("micartera_v3") }));
    expect(tras).toEqual({ probe: "persiste", estado: true });
    sinErrores(errores);
  });

  for (const [n, tour, nombre] of [["02", "gastos", "gastos"], ["03", "plan", "plan"], ["04", "cartera", "cartera"]]) {
    test(n + " pestaña " + nombre, async ({ page }) => {
      const errores = vigilaErrores(page);
      await siembra(page);
      await arranca(page);
      await page.locator('.botnav [data-tour="' + tour + '"]').click();
      await expect(page.locator('.botnav [data-tour="' + tour + '"]')).toHaveClass(/active/);
      await sinDesbordar(page, nombre);
      await barraDentro(page, nombre);
      await captura(page, n + "-" + nombre);
      sinErrores(errores);
    });
  }

  test("05 ficha Apuntar (FAB)", async ({ page }) => {
    const errores = vigilaErrores(page);
    await siembra(page);
    await arranca(page);
    await page.locator(".botnav-fab").click();
    await expect(page.locator(".v4-keys").first()).toBeVisible({ timeout: 10_000 });
    await sinDesbordar(page, "Apuntar");
    await captura(page, "05-apuntar");
    sinErrores(errores);
  });

  test("06 Perfil / Ajustes", async ({ page }) => {
    const errores = vigilaErrores(page);
    await siembra(page);
    await arranca(page);
    await page.locator(".page .v4-avatar").first().click();
    await page.waitForTimeout(600);
    await sinDesbordar(page, "Perfil");
    await captura(page, "06-perfil");
    sinErrores(errores);
  });

  test("07 bienvenida y login de la nube (sin sesión)", async ({ page }) => {
    const errores = vigilaErrores(page);
    await page.goto("/");
    await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
    const tengo = page.getByRole("button", { name: /Ya tengo cuenta/i });
    await expect(tengo).toBeVisible({ timeout: 15_000 });
    await sinDesbordar(page, "Bienvenida");
    await captura(page, "07-bienvenida");
    await tengo.click();
    await expect(page.locator('input[type="email"]').first()).toBeVisible({ timeout: 10_000 });
    await sinDesbordar(page, "Login");
    // Safari hace zoom al enfocar un campo con letra < 16 px.
    const letra = await page.locator('input[type="email"], input[type="password"]').evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize)));
    for (const px of letra) expect(px, "letra del campo de login").toBeGreaterThanOrEqual(16);
    await captura(page, "08-login");
    sinErrores(errores);
  });
});
