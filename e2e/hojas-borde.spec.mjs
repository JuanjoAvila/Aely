import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* Las hojas cortan sus toques y el motor del borde no veía el arrastre: empujar estando ya abajo no vibraba en ninguna y, con
   poco recorrido («Nueva meta», 29 px), tampoco llegar (barrido del 26/12/2026). En las páginas las dos cosas avisan. */
test.use({ viewport: { width: 412, height: 915 } });

const vibra = (page) => page.evaluate(() => {
  const v = mcHapticTune(), n = (ms, a) => window.__vib.filter((d) => d === mcFeltMs(ms, a)).length;
  const o = { seccion: n(v.segMs, v.segAmp), borde: n(v.edgeMs, v.edgeAmp) };
  window.__vib.length = 0;
  return o;
});

/** La app abierta y parada, con un dedo de verdad que arrastra dentro de `cuerpo`. */
async function abre(page) {
  await installFixtureClock(page);
  await page.addInitScript(() => {
    window.__vib = [];
    window.Capacitor = { Plugins: { AelyHaptics: { edge(p) { if (!p.cycle) window.__vib.push(p.durationMs); return Promise.resolve({}); } } } };
  });
  await seedLoggedInDashboard(page, {});
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  const cdp = await page.context().newCDPSession(page);
  const manda = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: x == null ? [] : [{ x, y }] });
  /** Arrastra `px` (negativo = hacia arriba) desde el centro del desplazable y devuelve lo que ha vibrado. */
  return async (cuerpo, px, { ya = false } = {}) => {
    const p = await cuerpo.evaluate((e) => {
      const r = e.getBoundingClientRect(), y = r.top + r.height / 2;
      // Un sitio sin campo de texto ni nada que se quede el dedo.
      for (let x = 6; x < 400; x += 12) { const q = document.elementFromPoint(x, y); if (q && e.contains(q) && !q.closest("input,textarea,[data-noswipe]")) return { x, y }; }
      return null;
    });
    if (!ya) await vibra(page);
    await manda("touchStart", p.x, p.y);
    for (let i = 1; i <= 6; i++) { await manda("touchMove", p.x, p.y + (px * i) / 6); await page.waitForTimeout(8); }
    await manda("touchEnd");
    await page.waitForTimeout(700);
    return vibra(page);
  };
}
const falta = (cuerpo) => cuerpo.evaluate((e) => Math.round(e.scrollHeight - e.clientHeight - e.scrollTop));
const UNO = { seccion: 0, borde: 1 }, NADA = { seccion: 0, borde: 0 };

test("una hoja con poco recorrido avisa al llegar abajo y arriba, la primera vez y la segunda", async ({ page }) => {
  const arrastra = await abre(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator('.v4-seg-btn[data-seg="metas"]:visible').click();
  await page.locator('[data-act="goal-first"]:visible').click();
  const cuerpo = page.locator(".rpa .rp4-body");
  await expect(cuerpo).toBeVisible();
  await page.waitForTimeout(700);
  // El recorrido no puede depender de las fuentes del equipo: 29 px, los de un móvil de 915 de alto.
  await cuerpo.evaluate((e) => { e.style.flex = "none"; e.style.height = e.scrollHeight - 29 + "px"; });
  for (const vez of ["primera", "segunda"]) {
    expect.soft(await arrastra(cuerpo, -160), vez + ": bajar").toEqual(UNO);
    expect(await falta(cuerpo), vez + ": ha llegado abajo").toBeLessThanOrEqual(1);
    expect.soft(await arrastra(cuerpo, 160), vez + ": subir").toEqual(UNO);
    expect(await cuerpo.evaluate((e) => e.scrollTop), vez + ": ha llegado arriba").toBe(0);
  }
  // Arriba del todo, tirar hacia abajo es bajar la hoja: no hay choque que avisar.
  expect.soft(await arrastra(cuerpo, 60), "bajar la hoja un poco").toEqual(NADA);
  await expect(cuerpo).toBeVisible();
});

test("empujar estando ya abajo avisa también en una hoja larga", async ({ page }) => {
  const arrastra = await abre(page);
  await page.locator(".botnav-fab").click();
  await page.locator('[data-testid="ap-cat-more"]').click();
  const cuerpo = page.locator('.v4-sheet:has([data-act="cat-busca"], .searchbar)').last();
  await expect(cuerpo).toBeVisible();
  await page.waitForTimeout(700);
  const lista = page.locator("[data-hoja-larga]");
  await cuerpo.evaluate((h) => { [h, ...h.querySelectorAll("*")].find((e) => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY)).setAttribute("data-hoja-larga", "1"); });
  await lista.evaluate((e) => { e.scrollTop = e.scrollHeight; });
  await page.waitForTimeout(700);
  expect(await arrastra(lista, -160)).toEqual(UNO);
  expect(await arrastra(lista, -160), "y otra vez").toEqual(UNO);
});

test("en Apuntar, pasar a Ingreso y bajar en el acto son dos avisos: el del cambio y el de llegar", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 600 });
  const arrastra = await abre(page);
  await page.locator(".botnav-fab").click();
  const cuerpo = page.locator('[data-testid="ap"]');
  await expect(cuerpo).toBeVisible();
  await page.waitForTimeout(700);
  await vibra(page);
  await cuerpo.getByRole("button", { name: "Ingreso", exact: true }).tap();
  // Con poco que bajar, el final llega dentro de los 450 ms en que el borde calla tras cambiar de segmento.
  await cuerpo.evaluate((e) => { e.style.flex = "none"; e.style.height = e.scrollHeight - 60 + "px"; });
  expect(await arrastra(cuerpo, -160, { ya: true })).toEqual({ seccion: 1, borde: 1 });
});
