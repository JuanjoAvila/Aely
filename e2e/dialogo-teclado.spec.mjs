/* EL TECLADO DEL MÓVIL TAPABA «CANCELAR» Y «AMORTIZAR» EN LOS DIÁLOGOS CON CAMPO (22/12/2026).
 *
 * En iPhone, y en Chrome sin instalar la APK, el teclado va ENCIMA de la página: `innerHeight` no cambia y
 * solo encoge `visualViewport`. El diálogo seguía pegado al borde de abajo, detrás del teclado, y el
 * decimal del iPhone no trae Intro para aceptar. Aquí el teclado es un `visualViewport` de mentira: el de
 * verdad de iPhone no se puede sacar con Playwright. Datos inventados. */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

const deuda = { id: "d1", name: "Préstamo inventado", value: 4200, original: 6000, monthly: 150, months: 28, day: 28, apr: 5, asOf: 2026 * 12 + 9, account: "sabadell" };
const BOTON = { es: "Amortizar", en: "Pay down", ca: "Amortitza" };

async function abre(page, { ancho = 393, alto = 852, letra = "normal", lang = "es", seguro = 34 } = {}) {
  await page.setViewportSize({ width: ancho, height: alto });
  await page.addInitScript(() => {
    const vv = new EventTarget(); let kb = 0, arriba = 0;
    Object.defineProperties(vv, { height: { get: () => innerHeight - kb }, width: { get: () => innerWidth },
      offsetTop: { get: () => arriba }, offsetLeft: { value: 0 }, scale: { value: 1 } });
    Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
    // `sube`: lo que Safari desplaza la pantalla para enseñar el campo enfocado.
    window.__teclado = (alto, sube = 0) => { kb = alto; arriba = sube; vv.dispatchEvent(new Event("resize")); };
  });
  await seedLoggedInDashboard(page, { __seedOnce: true, expenses: [], debts: [deuda], goals: [],
    settings: { autoPrices: false, theme: "green", lang, textSize: letra } });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  if (seguro) await page.addStyleTag({ content: `:root:root{--safe-bottom:${seguro}px!important;--safe-top:47px!important;}` });
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator(".v4-seg-btn").nth(await page.locator(".v4-seg-btn").evaluateAll((l) =>
    l.findIndex((b) => /Deudas|Debts|Deutes/.test(b.textContent)))).click();
  await page.locator('[data-debt-id="d1"]').click();
  await page.locator('.rpt-sheet [data-act="ficha-amortizar"]').click();
  const hoja = page.locator(".askback > .tabsheet");
  await expect(hoja.locator(".ask-in")).toBeFocused();
  await page.waitForTimeout(600);   // fin de la entrada de la hoja
  return hoja;
}

const teclado = async (page, alto, sube) => {
  await page.evaluate(([a, s]) => window.__teclado(a, s), [alto, sube || 0]);
  await page.waitForTimeout(400);
};

const mide = (page) => page.evaluate(() => {
  const vv = window.visualViewport, caja = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; };
  return { veDesde: vv.offsetTop, veHasta: vv.offsetTop + vv.height, hoja: caja(".askback > .tabsheet"), titulo: caja(".askback .ts-title"),
    campo: caja(".ask-in"), botones: caja(".askback .ask-btns .btn-primary"), velo: caja(".askback"), alto: innerHeight };
});

for (const c of [
  { n: "iPhone 393", o: {}, kb: 336 },
  { n: "iPhone 393 en inglés", o: { lang: "en" }, kb: 336 },
  { n: "iPhone 393 en catalán", o: { lang: "ca" }, kb: 336 },
  { n: "iPhone 393 con letra Enorme", o: { letra: "huge" }, kb: 336 },
  { n: "móvil bajo de 375x667 con letra Enorme", o: { ancho: 375, alto: 667, letra: "huge", seguro: 0 }, kb: 260 },
  { n: "Safari desplaza la pantalla 120 px", o: {}, kb: 336, sube: 120 },
]) {
  test(`${c.n}: campo y botones quedan encima del teclado, y al quitarlo vuelven abajo`, async ({ page }) => {
    const hoja = await abre(page, c.o);
    const antes = await mide(page);
    await teclado(page, c.kb, c.sube);
    const m = await mide(page);
    expect(m.botones.bottom, "el botón de aceptar se ve entero").toBeLessThanOrEqual(m.veHasta);
    expect(m.campo.top, "el campo se ve entero").toBeGreaterThanOrEqual(m.veDesde);
    expect(m.titulo.top, "el título no se sale por arriba").toBeGreaterThanOrEqual(m.veDesde);
    expect(Math.abs(m.hoja.bottom - m.veHasta), "la hoja va pegada al teclado, sin hueco").toBeLessThanOrEqual(1.5);
    expect(m.velo.bottom, "el velo sigue tapando toda la pantalla").toBeGreaterThanOrEqual(m.alto - 1);
    await hoja.locator(".ask-in").fill("300");
    await teclado(page, 0);
    const d = await mide(page);
    expect(Math.abs(d.hoja.bottom - antes.hoja.bottom)).toBeLessThanOrEqual(1);
    await expect(hoja.locator(".ask-in")).toHaveValue("300");
    await expect(hoja.locator(".btn-primary")).toHaveText(new RegExp(BOTON[c.o.lang || "es"], "i"));
  });
}

test("Cuando el teclado encoge la ventana (la APK), no se suma otro hueco", async ({ page }) => {
  await abre(page);
  await page.setViewportSize({ width: 393, height: 516 });
  await page.waitForTimeout(400);
  const m = await mide(page);
  expect(Math.abs(m.hoja.bottom - 516)).toBeLessThanOrEqual(1);
  await expect(page.locator(".askback")).not.toHaveAttribute("data-kb", /.*/);
});
