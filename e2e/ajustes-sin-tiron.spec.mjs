import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* ABRIR AJUSTES SIN TRABAJO DE MÁS (22/12/2026). La traza a x6 dejaba dos cosas en el fotograma en que
   arranca el cajón: el presupuesto del widget recalculado entero y el estilo de las cuatro pestañas
   rehecho por un `pointer-events:none` heredado. Se vigila el trabajo, no los milisegundos, que en una
   máquina cargada bailan. La tercera prueba es la otra mitad: lo de debajo sigue sin recibir toques. */

const abre = (page) => page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
const cajon = (page) => page.locator(".settings-push.aj-cajon.open");
async function inicio(page) {
  await seedLoggedInDashboard(page);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}

test("abrir y cerrar Ajustes no recalcula el presupuesto", async ({ page }) => {
  await inicio(page);
  await page.evaluate(() => {
    const real = window.monthBudgetStats;
    window.__veces = 0;
    window.monthBudgetStats = function () { window.__veces++; return real.apply(this, arguments); };
  });
  // El contador tiene que contar: una llamada directa suma una.
  expect(await page.evaluate(() => { dashboardBudgetStats(mcLoadRaw(mcStateKey())); const n = window.__veces; window.__veces = 0; return n; })).toBe(1);
  // El arranque aún repinta por su cuenta (nube, avisos): se espera a que lleve dos segundos callado.
  await expect.poll(async () => {
    const a = await page.evaluate(() => window.__veces);
    await page.waitForTimeout(2000);
    return (await page.evaluate(() => window.__veces)) - a;
  }, { timeout: 30_000 }).toBe(0);
  await page.evaluate(() => { window.__veces = 0; });
  await abre(page);
  await expect(cajon(page)).toBeVisible();
  await page.evaluate(() => history.back());
  await expect(cajon(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.__veces)).toBe(0);
});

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

test("con Ajustes encima, lo de debajo no recibe toques, y al cerrar vuelve a recibirlos", async ({ page }) => {
  await inicio(page);
  /* Se aparta el cajón para mirar lo que hay detrás: es lo que pasa mientras entra o sale de lado. */
  const debajo = () => page.evaluate(() => {
    const c = document.querySelector(".settings-push.aj-cajon"), v = document.querySelector(".aj-velo");
    c.style.visibility = v.style.visibility = "hidden";
    const r = document.querySelector('.botnav-tab[data-tour="plan"]').getBoundingClientRect();
    const e = [[r.x + r.width / 2, r.y + r.height / 2], [innerWidth / 2, innerHeight / 2]]
      .map(([x, y]) => !!(document.elementFromPoint(x, y) || document.body).closest(".app-shell"));
    c.style.visibility = v.style.visibility = "";
    return e;
  });
  expect(await debajo()).toEqual([true, true]);
  await abre(page);
  await expect(page.locator(".app-shell.settings-dim")).toHaveCount(1);
  expect(await debajo()).toEqual([false, false]);
  await page.evaluate(() => history.back());
  await expect(page.locator(".app-shell.settings-dim")).toHaveCount(0);
  expect(await debajo()).toEqual([true, true]);
});
