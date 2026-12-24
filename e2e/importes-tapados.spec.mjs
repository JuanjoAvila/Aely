import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, estadoHeredado } from "./fixtures.mjs";

/* TAPAR LOS IMPORTES (22/12/2026): el ojo vive en Ajustes y en Inicio se hace tocando el total.
   Se mide lo que se puede romper sin que nadie avise: que algo salte de sitio al tocar, que el lector
   de pantalla diga la cifra tapada y que una cuenta vacía se quede sin vuelta atrás. */
test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 800 } });
const AJUSTES = { autoPrices: false, theme: "green", lang: "es" };
const CUENTA = { accounts: [{ id: "c1", ent: "sabadell", name: "Cuenta sintética", value: 1234.56 }] };
const DESCONOCIDO = { ...CUENTA, obAccounts: [{ id: "x", ent: "revolut", name: "Divisa sin cambio", value: 10, cur: "XXX" }] };
const HOY = Date.parse("2026-09-26T12:00:00Z");
// Datos inventados: noventa días sumando o restando lo mismo, para que la diferencia con hace un mes salga larga.
const conPaso = (value, paso) => ({ accounts: [{ ...CUENTA.accounts[0], value }], accountBalanceHistory: { "acc:c1": Array.from({ length: 90 }, (_, i) =>
  ({ day: new Date(HOY - (89 - i) * 864e5).toISOString().slice(0, 10), value: value - (89 - i) * paso })) } });
const VACIA = { accounts: [], expenses: [], obAccounts: [], investments: [], assets: [], debts: [], budget: 0, history: [] };
const hero = (page) => page.locator(".page-live").getByTestId("inicio-net-current");
const total = (page) => hero(page).locator(".v4-hero-amt");
const ojo = (page) => page.locator(".settings-push.open").getByTestId("ojo-importes");

async function lista(page) {
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}
async function abre(page, estado, settings) {
  await page.clock.install({ time: HOY });
  await seedLoggedInDashboard(page, { ...estado, settings: { ...AJUSTES, ...settings } });
  await page.goto("/");
  await lista(page);
}
async function abreAjustes(page) {
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
  await expect(page.locator(".settings-push.open .set-search-in")).toBeVisible();
}

// Arriba y alto de la tarjeta y de cada una de sus filas; `salto` es lo que más se ha movido.
const filas = (page) => hero(page).evaluate((el) => [el, ...el.children].flatMap((n) => { const r = n.getBoundingClientRect(); return [r.top, r.height]; }));
const salto = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

for (const [caso, estado] of [
  ["con gráfica", estadoHeredado("2026-09-26")],
  ["sin histórico", CUENTA],
  ["total desconocido", DESCONOCIDO],
]) for (const textSize of ["small", "huge"]) {
  test(`tocar el total tapa y enseña sin que nada salte · ${caso} · ${textSize}`, async ({ page }) => {
    await abre(page, estado, { textSize });
    await expect(hero(page).locator(".v42-net-chart")).toHaveCount(caso === "con gráfica" ? 1 : 0);
    const nombre = await total(page).getAttribute("aria-label"), antes = await filas(page);
    expect(nombre).toMatch(caso === "total desconocido" ? /^Ocultar importes$/ : /^-?[\d.]+,\d\d €\. Ocultar importes$/);
    await total(page).tap();
    await expect(total(page)).toHaveAttribute("aria-label", "Enseñar importes");
    const aviso = hero(page).locator(".v42-net-toca");
    await expect(aviso).toHaveText("Toca para verlos");
    await expect(aviso).toBeVisible();
    expect(await hero(page).innerText()).not.toMatch(/\d\s?€/);
    expect(salto(antes, await filas(page))).toBeLessThan(0.5);
    // Quien lee «Toca para verlos» toca ahí: también vale.
    await aviso.tap();
    await expect(total(page)).toHaveAttribute("aria-label", nombre);
  });
}

// Con «Enorme», una cifra larga ocupa dos renglones y los puntos uno: la fila tiene que guardar su alto.
for (const [caso, width, estado, fila, texto, dosRenglones] of [
  ["la diferencia", 320, conPaso(111111, -111111), ".v42-net-delta", "3.444.441 € menos que el mes pasado", 45],
  ["el total", 360, conPaso(8888888, 1111), ".v4-hero-amt", "8.888.888,00 €", 100],
]) test(`con «Enorme» y ${caso} en dos renglones tampoco salta nada`, async ({ page }) => {
  await page.setViewportSize({ width, height: 800 });
  await abre(page, estado, { textSize: "huge" });
  await expect(hero(page).locator(fila)).toHaveText(texto);
  const antes = await filas(page);
  expect((await hero(page).locator(fila).boundingBox()).height, "el caso es de dos renglones").toBeGreaterThan(dosRenglones);
  for (const nombre of ["Enseñar importes", /Ocultar importes$/]) {
    await total(page).tap();
    await expect(total(page)).toHaveAttribute("aria-label", nombre);
    expect(salto(antes, await filas(page))).toBeLessThan(0.5);
  }
});

for (const tapado of [false, true]) test(`el dedo sobre la gráfica ni tapa ni enseña · ${tapado ? "tapados" : "a la vista"}`, async ({ page }) => {
  await abre(page, conPaso(1234.56, 1.11), { ocultarImportes: tapado });
  const grafica = hero(page).locator(".v42-net-chart"), fecha = hero(page).getByTestId("inicio-net-date");
  const igual = () => expect(total(page)).toHaveAttribute("aria-label", tapado ? "Enseñar importes" : /^1\.234,56 €\. Ocultar importes$/);
  await igual();
  // El toque se cuenta: Chrome se come el que llega justo después de arrastrar, y entonces esto no probaría nada.
  await grafica.evaluate((el) => el.addEventListener("click", () => { el.dataset.toque = "1"; }));
  await grafica.tap();
  await expect(grafica).toHaveAttribute("data-toque", "1");
  await igual();
  const caja = await grafica.boundingBox(), cdp = await page.context().newCDPSession(page);
  const dedo = (type, x) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: x ? [{ x: caja.x + x * caja.width, y: caja.y + 35 }] : [] });
  await dedo("touchStart", 0.3);
  for (const x of [0.4, 0.5, 0.6]) await dedo("touchMove", x);
  await expect(fecha).toBeVisible();
  if (tapado) expect(await hero(page).innerText()).not.toMatch(/\d\s?€/);
  await dedo("touchEnd");
  await expect(fecha).toHaveCount(0);
  await igual();
});

for (const [caso, estado] of [["con cifra", CUENTA], ["con «—»", DESCONOCIDO]]) test(`el total tiene 44 px de dedo con la letra pequeña · ${caso}`, async ({ page }) => {
  await abre(page, estado, { textSize: "small" });
  // Se pregunta quién recibe el toque a 22 px del centro: ni la «i» ni la gráfica le pueden comer sitio.
  expect(await total(page).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return [[-21.9, 0], [21.9, 0], [0, -21.9], [0, 21.9]].map(([x, y]) => el.contains(document.elementFromPoint(r.left + r.width / 2 + x, r.top + r.height / 2 + y)));
  })).toEqual([true, true, true, true]);
});

for (const [lang, aviso, ver, ocultar] of [["en", "Tap to show", "Show amounts", /\. Hide amounts$/], ["ca", "Toca per veure’ls", "Mostra els imports", /\. Amagar imports$/]])
  test(`el aviso y los nombres del total · ${lang}`, async ({ page }) => {
    await abre(page, CUENTA, { lang });
    await expect(total(page)).toHaveAttribute("aria-label", ocultar);
    await total(page).tap();
    await expect(hero(page).locator(".v42-net-toca")).toHaveText(aviso);
    await expect(total(page)).toHaveAttribute("aria-label", ver);
  });

test("el ojo está en Ajustes y no en Inicio, y lo tapado sigue tapado al recargar", async ({ page }) => {
  await abre(page, { ...CUENTA, __seedOnce: true }); // sin esto la recarga vuelve a sembrar
  await expect(page.locator(".page-live").getByTestId("ojo-importes")).toHaveCount(0);
  await total(page).tap();
  await expect.poll(() => page.evaluate(() => mcLoadRaw(mcStateKey()).settings.ocultarImportes)).toBe(true);
  await page.reload();
  await lista(page);
  await expect(total(page)).toHaveAttribute("aria-label", "Enseñar importes");
  await abreAjustes(page);
  await expect(ojo(page)).toHaveAttribute("aria-pressed", "true");
  await ojo(page).tap();
  await expect(ojo(page)).toHaveAttribute("aria-pressed", "false");
});

test("con teclado: foco a la vista, Intro tapa y Espacio enseña", async ({ page }) => {
  await abre(page, CUENTA);
  const enfocado = () => total(page).evaluate((el) => el === document.activeElement);
  for (let i = 0; i < 20 && !(await enfocado()); i++) await page.keyboard.press("Tab");
  expect(await enfocado()).toBe(true);
  expect(await total(page).evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("solid");
  await page.keyboard.press("Enter");
  await expect(total(page)).toHaveAttribute("aria-label", "Enseñar importes");
  await page.keyboard.press("Space");
  await expect(total(page)).toHaveAttribute("aria-label", /Ocultar importes$/);
});

for (const tapado of [false, true]) test(`cuenta vacía ${tapado ? "ya tapada: el ojo de Ajustes sale" : "sin tapar: ni atajo ni ojo"}`, async ({ page }) => {
  await abre(page, VACIA, { ocultarImportes: tapado });
  await expect(total(page)).toHaveCount(0);
  await abreAjustes(page);
  await expect(ojo(page)).toHaveCount(tapado ? 1 : 0);
});
