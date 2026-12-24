import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* ABRIR AJUSTES Y EL PERFIL SIN TRABAJO DE MÁS (22/12/2026). La traza a x6 dejaba, en el fotograma en
   que arranca el cajón, el estilo de las cuatro pestañas rehecho por un `pointer-events:none` heredado.
   Se vigila el trabajo, no los milisegundos, que en una máquina cargada bailan. Las otras dos son la
   otra mitad: sin esa regla, lo de debajo sigue sin recibir toques. */

const abre = (page) => page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
async function inicio(page) {
  await seedLoggedInDashboard(page);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}

for (const [nombre, clase, abrir] of [
  ["Ajustes", "settings-dim", abre],
  ["el perfil", "profile-dim", (page) => page.locator(".v4-avatar").first().click()],
]) {
  test("con " + nombre + " abierto no cambia el estilo de las pestañas", async ({ page }) => {
    await inicio(page);
    const heredado = () => page.evaluate(() => getComputedStyle(document.querySelector(".app-shell .track")).pointerEvents);
    expect(await heredado()).toBe("auto");
    await abrir(page);
    await expect(page.locator(".app-shell." + clase)).toHaveCount(1);
    expect(await heredado()).toBe("auto");
  });
}

for (const [nombre, clase, encima, abrir] of [
  ["Ajustes", "settings-dim", ".settings-push.aj-cajon,.aj-velo", abre],
  ["el perfil", "profile-dim", ".profile-pull,.profile-dim-layer", (page) => page.locator(".v4-avatar").first().click()],
]) {
  test("con " + nombre + " encima, lo de debajo no recibe toques, y al cerrar vuelve a recibirlos", async ({ page }) => {
    await inicio(page);
    /* Se aparta lo de encima para mirar lo que hay detrás: es lo que pasa mientras entra o sale. */
    const debajo = () => page.evaluate((sel) => {
      const capas = [...document.querySelectorAll(sel)].map((e) => [e, e.style.visibility]);
      capas.forEach(([e]) => e.style.setProperty("visibility", "hidden", "important"));
      const r = document.querySelector('.botnav-tab[data-tour="plan"]').getBoundingClientRect();
      const d = [[r.x + r.width / 2, r.y + r.height / 2], [innerWidth / 2, innerHeight / 2]]
        .map(([x, y]) => !!(document.elementFromPoint(x, y) || document.body).closest(".app-shell"));
      capas.forEach(([e, v]) => { e.style.visibility = v; });
      return { capas: capas.length, toca: d };
    }, encima);
    expect(await debajo()).toEqual({ capas: 2, toca: [true, true] });
    await abrir(page);
    await expect(page.locator(".app-shell." + clase)).toHaveCount(1);
    expect(await debajo()).toEqual({ capas: 2, toca: [false, false] });
    await page.evaluate(() => history.back());
    await expect(page.locator(".app-shell." + clase)).toHaveCount(0);
    await expect.poll(async () => (await debajo()).toca).toEqual([true, true]);
  });
}
