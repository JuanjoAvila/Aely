/* EL TECLADO CORTABA «PREGUNTAR» (23/12/2026, su OnePlus 13 con letra Pequeña).
 *
 * En su APK el teclado va ENCIMA de la página: `innerHeight` no cambia, solo encoge `visualViewport`, y el aviso
 * llega cuando el teclado ya ha subido (`resize` y luego `scroll`). La hoja sube con un margen en px de pantalla,
 * pero vive dentro del body, que lleva el zoom del tamaño de letra: con 0,92 subía 275 px de los 299 del teclado
 * y el botón quedaba cortado. help-preguntar-borde ya medía el teclado, pero solo con letra normal (zoom 1),
 * donde los dos números coinciden. Por eso aquí se prueban los CUATRO tamaños.
 *
 * Las proporciones son las de su captura (909x1999, teclado desde y=1245) llevadas a sus 360 px de ancho. La
 * misma medida pasa por las otras hojas que se recolocan solas con el teclado: Apuntar y los diálogos con campo.
 * Datos inventados. */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

test.use({ hasTouch: true, isMobile: true });

const W = 360, H = 792, TECLADO = 299, SEGURO_ARRIBA = 40;
const deuda = { id: "d1", name: "Préstamo inventado", value: 4200, original: 6000, monthly: 150, months: 28, day: 28, apr: 5, asOf: 2026 * 12 + 9, account: "sabadell" };

async function arranca(page, letra, lang = "es") {
  await page.setViewportSize({ width: W, height: H });
  await page.addInitScript((seguro) => {
    const vv = new EventTarget(); let kb = 0, arriba = 0;
    Object.defineProperties(vv, { height: { get: () => innerHeight - kb }, width: { get: () => innerWidth },
      offsetTop: { get: () => arriba }, offsetLeft: { value: 0 }, scale: { value: 1 } });
    Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
    // El teclado se pinta encima y sube animándose; Chrome avisa al final. `sube`: lo que desplaza para enseñar el campo.
    window.__teclado = (alto, sube = 0) => new Promise((ok) => {
      let k = document.getElementById("__kb");
      if (!k) {
        k = document.createElement("div"); k.id = "__kb";
        k.style.cssText = "position:fixed;left:0;right:0;bottom:0;height:0;z-index:2147483646;pointer-events:none;background:#2b2d36;transition:height .25s";
        document.documentElement.appendChild(k);
      }
      k.getBoundingClientRect(); k.style.height = Math.max(0, alto - sube) + "px";
      setTimeout(() => { kb = alto; arriba = sube; vv.dispatchEvent(new Event("resize")); vv.dispatchEvent(new Event("scroll")); ok(); }, 270);
    });
    document.addEventListener("DOMContentLoaded", () => {
      const st = document.createElement("style"); st.textContent = ":root:root:root{--safe-top:" + seguro + "px!important}"; document.head.appendChild(st);
    });
  }, SEGURO_ARRIBA);
  await seedLoggedInDashboard(page, { __seedOnce: true, budget: 1000, expenses: [], goals: [], debts: [deuda],
    accounts: [{ id: "sab", ent: "sabadell", name: "Cuenta", value: 1500 }],
    settings: { autoPrices: false, theme: "green", lang, textSize: letra } });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}

const HOJAS = {
  "Pregúntame": { hoja: ".aely-help-sheet", campo: ".aely-help-q", boton: ".aely-help-send", texto: "¿Cuánto me queda?",
    abre: async (page) => { await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-help", { detail: {} }))); } },
  "Diálogo con campo": { hoja: ".askback > .tabsheet", campo: ".ask-in", boton: ".askback .ask-btns .btn-primary", texto: "300",
    abre: async (page) => {
      await page.locator('.botnav-tab[data-tour="plan"]').click();
      await page.locator('.v4-plan-tabs [data-seg="deudas"]').click();
      await page.locator('[data-debt-id="d1"]').click();
      await page.locator('.rpt-sheet [data-act="ficha-amortizar"]').click();
    } },
  "Apuntar": { hoja: ".v4-exp-sheet", campo: ".v4-exp-sheet .v4-ficha-concept", boton: ".v4-exp-sheet .v4-cta", texto: "Cena inventada",
    abre: async (page) => {
      await page.locator('.botnav-tab[data-tour="gastos"]').click();
      await page.locator(".botnav-fab").click();
      await expect(page.locator(".v4-exp-sheet .v4-keys button")).toHaveCount(12);
    } },
};
async function abreYEscribe(page, h) {
  await h.abre(page);
  await expect(page.locator(h.hoja)).toBeVisible();
  await page.waitForTimeout(700);   // fin de la entrada de la hoja
  await page.locator(h.campo).click();
}
const teclado = async (page, alto, sube) => { await page.evaluate(([a, s]) => window.__teclado(a, s), [alto, sube || 0]); await page.waitForTimeout(500); };
const mide = (page, h) => page.evaluate((h) => {
  const vv = window.visualViewport, caja = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, x: r.left + r.width / 2 }; };
  const b = caja(h.boton), el = document.elementFromPoint(b.x, b.bottom - 3), boton = document.querySelector(h.boton);
  return { veDesde: vv.offsetTop, veHasta: vv.offsetTop + vv.height, hoja: caja(h.hoja), campo: caja(h.campo), boton: b, seToca: !!el && boton.contains(el) };
}, { hoja: h.hoja, campo: h.campo, boton: h.boton });
const foto = async (page, n) => { await page.screenshot({ path: test.info().outputPath(n + ".png") }); };

async function compruebaEncima(page, h) {
  const m = await mide(page, h);
  expect(m.boton.bottom, "el borde de abajo del botón queda por encima del teclado").toBeLessThanOrEqual(m.veHasta);
  expect(m.boton.bottom, "la hoja no recorta el botón").toBeLessThanOrEqual(m.hoja.bottom + 0.5);
  expect(m.seToca, "el botón se toca hasta su borde").toBe(true);
  expect(m.campo.top, "el campo se ve entero").toBeGreaterThanOrEqual(m.veDesde);
  expect(m.hoja.top, "la hoja no se mete bajo la barra de estado").toBeGreaterThanOrEqual(m.veDesde + (m.veDesde ? 0 : SEGURO_ARRIBA) - 0.5);
  expect(Math.abs(m.hoja.bottom - m.veHasta), "la hoja va pegada al teclado, sin hueco").toBeLessThanOrEqual(1.5);
}

for (const [nombre, h] of Object.entries(HOJAS)) for (const letra of ["small", "normal", "big", "huge"]) {
  test(`${nombre}, letra ${letra}: con el teclado abierto el botón se ve entero`, async ({ page }) => {
    await arranca(page, letra);
    await abreYEscribe(page, h);
    await teclado(page, TECLADO);
    await page.locator(h.campo).fill(h.texto);
    await foto(page, "teclado");
    await compruebaEncima(page, h);
  });
}

for (const [lang, letra] of [["en", "small"], ["ca", "small"], ["en", "huge"], ["ca", "huge"]]) {
  test(`Pregúntame en ${lang}, letra ${letra}: el botón se ve entero`, async ({ page }) => {
    const h = HOJAS["Pregúntame"];
    await arranca(page, letra, lang);
    await abreYEscribe(page, h);
    await teclado(page, TECLADO);
    await page.locator(h.campo).fill(h.texto);
    await compruebaEncima(page, h);
  });
}

for (const letra of ["small", "huge"]) {
  test(`Pregúntame, letra ${letra}: si Chrome desplaza la pantalla para enseñar la caja, tampoco se corta`, async ({ page }) => {
    const h = HOJAS["Pregúntame"];
    await arranca(page, letra);
    await abreYEscribe(page, h);
    await teclado(page, TECLADO, 90);
    await page.locator(h.campo).fill(h.texto);
    await compruebaEncima(page, h);
  });
}

test("Pregúntame: escribiendo quedan el título, la caja y el botón; sin teclado vuelve todo", async ({ page }) => {
  const h = HOJAS["Pregúntame"], hoja = page.locator(h.hoja);
  await arranca(page, "small");
  await abreYEscribe(page, h);
  const antes = await mide(page, h);
  const sobra = [hoja.locator(".aely-help-intro"), hoja.locator(".aely-help-body > .aely-help-topics")];
  for (const l of sobra) await expect(l).toBeVisible();
  await teclado(page, TECLADO);
  for (const l of sobra) await expect(l).toBeHidden();
  await expect(hoja.locator("h1")).toBeVisible();
  await expect(hoja.locator(h.campo)).toBeVisible();
  await expect(hoja.locator(h.boton)).toBeVisible();
  await teclado(page, 0);
  for (const l of sobra) await expect(l).toBeVisible();
  const d = await mide(page, h);
  expect(Math.abs(d.boton.bottom - antes.boton.bottom)).toBeLessThanOrEqual(1);
  // La respuesta no se recoge aunque el teclado siga abierto.
  await teclado(page, TECLADO);
  await hoja.locator(h.campo).fill("¿Cuánto me queda este mes?");
  await hoja.locator(h.boton).click();
  await expect(hoja.locator(".aely-help-answer")).toBeVisible();
  await expect(hoja.locator(".aely-help-phrase")).toBeInViewport();
  await hoja.locator(h.campo).fill("Otra pregunta");
  await compruebaEncima(page, h);
});
