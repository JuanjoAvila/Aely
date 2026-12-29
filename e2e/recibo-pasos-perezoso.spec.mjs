import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* AÑADIR Y EDITAR UN RECIBO VA APARTE DEL INDEX (25/12/2026): src/lazy/recibo-pasos.js → public/recibo-pasos.js. Lo que hace
   cada paso ya lo cubren `plan-recibos-t4/t5/t6` y `recibo-*`. Aquí, lo que podía romper sacarla: que abra al añadir y al
   editar, también sin red; y que, si la pieza no está, se diga, no se escriba nada y reintentar la abra. */
const LUZ = { id: "luz", name: "Luz", amount: 50, freq: "mes", day: 28, account: "sabadell" };
const hoja = (page) => page.locator('.v4-sheet[data-sheet="recibo-pasos"]');
const ficha = (page) => page.locator('.v4-sheet[data-sheet="recibo"]');
const aviso = (page) => page.locator(".askback");
const cargada = (page) => page.evaluate(() => typeof window.ReciboPasos);
const enCache = (page) => page.evaluate(async () => {
  let n = 0;
  for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) if (new URL(r.url).pathname.endsWith("/recibo-pasos.js")) n++;
  return n;
});
const guardado = (page) => page.evaluate(() => { const s = mcLoadRaw(mcStateKey()); return JSON.stringify([s.fixed || [], s.oneoffs || [], s.flows || []]); });

async function lista(page) {
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}
async function entra(page, fixed = [LUZ]) {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await seedLoggedInDashboard(page, { __seedOnce: true, bankTx: [], debts: [], flows: [], oneoffs: [], expenses: [], fixed,
    settings: { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] }, accounts: [{ id: "bank", ent: "sabadell", role: "fijos", value: 3000 }] });
  await page.goto("/");
  await lista(page);
  await page.waitForFunction(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller), null, { timeout: 30_000 });
  await expect.poll(() => enCache(page), { timeout: 30_000 }).toBeGreaterThan(0);
  return errores;
}
const recibos = (page) => page.locator('.page-live .v4-screen > [data-seg="recibos"]');
const alPlan = (page) => page.locator('.botnav-tab[data-tour="plan"]').click();
// Sin copia y sin red, sw.js contesta con index.html: es lo que deja un precacheo a medias.
async function sinPieza(page, context) {
  await page.evaluate(async () => { for (const k of await caches.keys()) await (await caches.open(k)).delete("./recibo-pasos.js"); });
  expect(await enCache(page)).toBe(0);
  await context.setOffline(true);
}
async function tusRecibos(page) {
  await alPlan(page);
  await recibos(page).getByTestId("plan-due").getByTestId("plan-todos").click();
  await expect(page.locator('[data-bills-manage] [data-act="bill-add"]').first()).toBeVisible();
}
const anade = (page) => page.locator('[data-bills-manage] [data-act="bill-add"]').first().click();
// En Tus recibos, tocar la fila entra directo a editar; la ficha de en medio solo sale en Recibos.
const edita = (page) => page.locator('[data-bills-manage] [data-bill-id="luz"]').first().click();
async function abreLosDos(page) {
  await anade(page);
  await expect(hoja(page)).toHaveAttribute("data-paso", "0", { timeout: 15_000 });
  await expect(hoja(page).locator('[data-rp4="name"]').first()).toHaveValue("");
  await page.goBack();
  await expect(hoja(page)).toHaveCount(0);
  await edita(page);
  await expect(hoja(page)).toBeVisible({ timeout: 15_000 });
  await expect(hoja(page)).toContainText("Luz");
}

test("con red: no se carga al arrancar, y añadir y editar abren", async ({ page }) => {
  const errores = await entra(page);
  const html = await page.evaluate(async () => (await fetch("./index.html")).text());
  expect(html.includes("function ReciboPasos(")).toBe(false);
  expect(html.includes("function PuertaReciboPasos(")).toBe(true);
  expect(await cargada(page)).toBe("undefined");
  await tusRecibos(page);
  await abreLosDos(page);
  expect(await page.locator('script[src^="recibo-pasos.js"]').count()).toBe(1);
  expect(errores).toEqual([]);
});

test("sin red desde antes de abrirla la primera vez: añadir y editar abren igual", async ({ page, context }) => {
  const errores = await entra(page);
  await context.setOffline(true);
  await page.reload();
  await lista(page);
  await tusRecibos(page);
  await abreLosDos(page);
  await expect(aviso(page)).toHaveCount(0);
  expect(errores).toEqual([]);
});

test("sin la pieza: lo dice, no escribe nada, y reintentar con red la abre", async ({ page, context }) => {
  const errores = await entra(page);
  await sinPieza(page, context);
  const antes = await guardado(page);
  await tusRecibos(page);
  await anade(page);
  await expect(aviso(page)).toBeVisible({ timeout: 20_000 });
  await expect(hoja(page)).toHaveCount(0);
  // Reintentar todavía sin red: vuelve a decirlo.
  // Se marca el que hay, porque sin red el nuevo sale casi al instante y nunca se ven cero.
  await aviso(page).evaluate((el) => { el.dataset.viejo = "1"; });
  await aviso(page).locator(".btn-primary").click();
  await expect(page.locator(".askback:not([data-viejo])")).toBeVisible({ timeout: 20_000 });
  expect(await guardado(page), "nada escrito").toBe(antes);
  await context.setOffline(false);
  await aviso(page).locator(".btn-primary").click();
  await expect(hoja(page)).toHaveAttribute("data-paso", "0", { timeout: 20_000 });
  await expect(aviso(page)).toHaveCount(0);
  expect(await guardado(page), "abrir no escribe").toBe(antes);
  expect(errores.filter((m) => !/Unexpected token/.test(m))).toEqual([]);
});

/* Desde Recibos, cerrar los pasos cierra también Tus recibos: con el aviso ya cerraba, y «Reintentar» no abría nada y dejaba la
   hoja pendiente para la próxima vez que se entrase (lo vio el verificador, 25/12). */
for (const [nombre, fixed, toca, modo] of [
  ["editar desde su ficha en Recibos", [LUZ], async (page) => {
    await recibos(page).getByTestId("plan-due").locator('[data-recibo="fixed_luz"]').click();
    await ficha(page).locator('[data-act="editar"]').click();
  }, "edit"],
  ["«Empezar» con el plan vacío", [], (page) => recibos(page).getByTestId("plan-empezar").click(), "add"],
]) {
  test("sin la pieza, " + nombre + ": cancelar vuelve a Recibos y reintentar con red la abre", async ({ page, context }) => {
    const errores = await entra(page, fixed);
    await sinPieza(page, context);
    const antes = await guardado(page);
    await alPlan(page);
    await toca(page);
    await expect(aviso(page)).toBeVisible({ timeout: 20_000 });
    await aviso(page).locator(".btn-ghost").click();
    await expect(aviso(page)).toHaveCount(0);
    await expect(page.locator("[data-bills-manage]")).toHaveCount(0);
    await expect(hoja(page)).toHaveCount(0);
    await toca(page);
    await expect(aviso(page)).toBeVisible({ timeout: 20_000 });
    await context.setOffline(false);
    await aviso(page).locator(".btn-primary").click();
    await expect(hoja(page)).toHaveAttribute("data-modo", modo, { timeout: 20_000 });
    await page.goBack();
    await expect(hoja(page)).toHaveCount(0);
    expect(await guardado(page), "nada escrito").toBe(antes);
    expect(errores.filter((m) => !/Unexpected token/.test(m))).toEqual([]);
  });
}
