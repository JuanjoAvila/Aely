import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard } from "./fixtures.mjs";

/* LA PRIMERA APERTURA TRAS ACTUALIZAR, CON TODO PUESTO A LA VEZ (22/12/2026): el color del tema detrás, el complemento de la
 * temporada pegado a la ardilla y «Novedades» esperando a que se pose. Cada cosa tiene su prueba, con sus tiempos forzados;
 * esta no fuerza ninguno: apunta cada fotograma de una apertura normal, que es donde se pisarían. */
const TEMAS = { green: "rgb(11, 20, 15)", dark: "rgb(10, 10, 12)", blue: "rgb(10, 19, 32)", cyber: "rgb(10, 6, 18)", light: "rgb(242, 246, 242)" };

async function abre(page, settings) {
  await page.addInitScript(() => {
    const v = window.__j = { fondos: [], carga: [], aire: [], debajo: 0, cortina: 0, posada: null, sale: null }, q = (s) => document.querySelector(s);
    const pon = (a, x) => { if (!a.includes(x)) a.push(x); };
    // Lo que lleva: el dibujo de la temporada y si su caja es la de su cuerpo.
    const lleva = (f) => {
      const c = f.querySelector(".ard-comp"), e = c && getComputedStyle(c);
      return !e || e.display === "none" ? "nada" : `${(/ardilla-([a-z]+)\.webp/.exec(e.backgroundImage) || [0, "nada"])[1]} ${e.left} ${e.right} ${e.bottom}`;
    };
    const mira = () => {
      const l = q("#mc-load"), aire = q("body>.ard,body>.mcl-tapa .ard"), hoja = q(".wn-panel"), ahora = performance.now();
      if (l && l.mcViste && document.documentElement.classList.contains("mc-cargando")) {
        pon(v.fondos, getComputedStyle(l).backgroundColor);
        const f = !l.matches(".mcl-espera,.mcl-plana") && l.querySelector(".ard"); if (f) pon(v.carga, lleva(f));
      }
      if (aire) pon(v.aire, lleva(aire));
      if (hoja && (aire || (l && l.querySelector(".ard")))) v.debajo++;
      if (hoja && l) v.cortina++;
      if (hoja && v.sale === null) v.sale = ahora;
      if (v.posada === null && window.__mcVuelo === 2) v.posada = ahora;
      requestAnimationFrame(mira);
    };
    requestAnimationFrame(mira);
  });
  await seedLoggedInDashboard(page, { __seenVersion: "4.22.0", accounts: [{ id: "c1", ent: "caixabank", name: "Cuenta sintética", value: 1234.56 }],
    settings: { autoPrices: false, lang: "es", globito: true, season: "navidad", ...settings } });
  await page.goto("/", { waitUntil: "commit" });
}
const novedades = (page) => page.locator(".wn-panel");
// Playwright ve la hoja antes que el fotograma que la apunta: sin esperarlo, `sale` llegaba vacío.
const apuntado = async (page) => { await page.waitForFunction(() => window.__j.sale !== null); return page.evaluate(() => window.__j); };
const GORRO = "navidad 0px 0px 0px";

for (const [theme, fondo] of Object.entries(TEMAS)) {
  test(`${theme}: vuela con el gorro sobre el color del tema, y «Novedades» sale cuando se ha posado`, async ({ page }) => {
    await abre(page, { theme });
    await expect(novedades(page)).toBeVisible({ timeout: 30_000 });
    const v = await apuntado(page);
    expect(v.fondos, "el fondo de la carga, en todos los fotogramas").toEqual([fondo]);
    expect(v.carga, "lo que lleva en la carga").toEqual([GORRO]);
    expect(v.aire, "y por el aire").toEqual([GORRO]);
    expect(v.debajo, "fotogramas con «Novedades» y ella aún sin posar").toBe(0);
    expect(v.cortina, "ni con la carga aún delante").toBe(0);
    expect(v.sale, "«Novedades», después de posarse").toBeGreaterThanOrEqual(v.posada);
    await expect(page.locator(".page-live .ardilla .ard-comp"), "en su botón").toHaveCSS("background-image", /ardilla-navidad\.webp/);
  });
}

test("con «reducir movimiento», en claro y con el gorro, «Novedades» también sale", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await abre(page, { theme: "light" });
  await expect(novedades(page)).toBeVisible({ timeout: 30_000 });
  const v = await apuntado(page);
  expect(v.fondos).toEqual([TEMAS.light]);
  // Aquí no hay voltereta que tapar: la hoja puede asomar mientras la carga acaba de aclararse, pero no con ella delante.
  expect(v.debajo).toBe(0);
});

test("con candado, en claro y con el gorro, «Novedades» sale al abrirlo", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("bio_cred", "1"));
  await abre(page, { theme: "light" });
  const candado = page.getByRole("button", { name: /^Desbloquear/ });
  await expect(candado).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.querySelector("#mc-load,.mcl-tapa,body>.ard"));
  await expect(novedades(page)).toHaveCount(0);
  await page.evaluate(() => { bio.unlock = () => Promise.resolve(); });
  await candado.click();
  await expect(novedades(page)).toBeVisible();
});
