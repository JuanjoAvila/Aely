import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* «TUS RECIBOS» VA APARTE DEL INDEX (30/12/2026): src/lazy/gestionar-recibos.js → public/gestionar-recibos.js. Lo que hace la
   pantalla ya lo cubren `plan-gestionar`, `recibos-gestionar-v6` y `ola-root`. Aquí, lo que podía romper sacarla: que abra por
   sus dos puertas (Recibos y, en modo sencillo, Ajustes), también si se toca antes de que llegue y sin red; que mientras llega se
   pueda dejar; y que, si no está, se diga y reintentar la abra. */
const PIEZA = "gestionar-recibos.js";
const hub = (page) => page.locator("[data-bills-manage]");
const aviso = (page) => page.locator(".askback");
const abriendo = (page) => page.getByTestId("trozo-abriendo");
const cargada = (page) => page.evaluate(() => typeof window.BillsManagePush);
const pestana = (page, id) => page.locator('.botnav-tab[data-tour="' + id + '"]');
const todos = (page) => page.locator('.page-live .v4-screen > [data-seg="recibos"]').getByTestId("plan-due").getByTestId("plan-todos");
const enCache = (page) => page.evaluate(async (pieza) => {
  let n = 0;
  for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) if (new URL(r.url).pathname.endsWith("/" + pieza)) n++;
  return n;
}, PIEZA);

async function lista(page) {
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}
async function siembra(page, simpleMode) {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await seedLoggedInDashboard(page, { __seedOnce: true, bankTx: [], debts: [], flows: [], oneoffs: [], expenses: [],
    fixed: [{ id: "luz", name: "Luz", amount: 50, freq: "mes", day: 28, account: "sabadell" }],
    settings: { autoPrices: false, theme: "green", lang: "es", simpleMode: !!simpleMode, expenseBanks: ["sabadell"] },
    accounts: [{ id: "bank", ent: "sabadell", role: "fijos", value: 3000 }] });
  await page.goto("/");
  await lista(page);
  return errores;
}
const conCache = async (page) => {
  await page.waitForFunction(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller), null, { timeout: 30_000 });
  await expect.poll(() => enCache(page), { timeout: 30_000 }).toBeGreaterThan(0);
};
async function porRecibos(page) { await pestana(page, "plan").click(); await todos(page).click(); }
async function porAjustes(page) {
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
  const b = page.getByRole("button", { name: /Cambiar mis recibos/i });
  await expect(b).toBeVisible({ timeout: 15_000 });
  await b.evaluate((el) => { el.scrollIntoView({ block: "center" }); el.click(); });
}
const PUERTAS = [["Recibos", false, porRecibos], ["Ajustes, en modo sencillo", true, porAjustes]];
async function abierta(page) {
  await expect(hub(page)).toHaveCount(1, { timeout: 15_000 });
  await expect(hub(page).locator('[data-bill-id="luz"]')).toBeVisible();
  await expect(abriendo(page)).toHaveCount(0);
}

test("no va en el index ni se pide al arrancar, y con Recibos a la vista se pide sola", async ({ page }) => {
  const errores = await siembra(page);
  await conCache(page);
  const html = await page.evaluate(async () => (await fetch("./index.html")).text());
  for (const n of ["BillsManagePush", "BillsItemSheet", "BillsAddWizard"]) expect(html.includes("function " + n + "("), n).toBe(false);
  expect(html.includes("function PuertaGestionar(")).toBe(true);
  expect(await cargada(page)).toBe("undefined");
  await pestana(page, "plan").click();
  await expect.poll(() => cargada(page), { timeout: 15_000 }).toBe("function");
  await expect(hub(page)).toHaveCount(0);
  await todos(page).click();
  await abierta(page);
  expect(await page.locator('script[src^="' + PIEZA + '"]').count()).toBe(1);
  expect(errores).toEqual([]);
});

for (const [nombre, sencillo, abre] of PUERTAS) {
  test("por " + nombre + ", sin red y sin haberla abierto nunca: abre, y Atrás la cierra", async ({ page, context }) => {
    const errores = await siembra(page, sencillo);
    await conCache(page);
    await context.setOffline(true);
    await page.reload();
    await lista(page);
    await abre(page);
    await abierta(page);
    await expect(aviso(page)).toHaveCount(0);
    await page.goBack();
    await expect(hub(page)).toHaveCount(0);
    await expect(pestana(page, "plan")).toHaveClass(/active/);
    expect(errores).toEqual([]);
  });

  test("por " + nombre + ", sin la pieza: lo dice, cancelar no deja nada y reintentar con red la abre", async ({ page, context }) => {
    const errores = await siembra(page, sencillo);
    await conCache(page);
    // Sin copia y sin red, sw.js contesta con index.html: es lo que deja un precacheo a medias.
    await page.evaluate(async (pieza) => { for (const k of await caches.keys()) await (await caches.open(k)).delete("./" + pieza); }, PIEZA);
    expect(await enCache(page)).toBe(0);
    await context.setOffline(true);
    await abre(page);
    await expect(aviso(page)).toBeVisible({ timeout: 20_000 });
    await aviso(page).locator(".btn-ghost").click();
    await expect(aviso(page)).toHaveCount(0);
    await expect(hub(page)).toHaveCount(0);
    // Otro toque vuelve a intentarlo, y reintentar sin red vuelve a decirlo.
    await abre(page);
    await expect(aviso(page)).toBeVisible({ timeout: 20_000 });
    await aviso(page).evaluate((el) => { el.dataset.viejo = "1"; });
    await aviso(page).locator(".btn-primary").click();
    await expect(page.locator(".askback:not([data-viejo])")).toBeVisible({ timeout: 20_000 });
    await context.setOffline(false);
    await aviso(page).locator(".btn-primary").click();
    await abierta(page);
    await expect(aviso(page)).toHaveCount(0);
    expect(errores.filter((m) => !/Unexpected token/.test(m))).toEqual([]);
  });
}

test.describe("tocar antes de que llegue", () => {
  // Con el service worker, la pieza sale de su caché y no hay forma de retenerla.
  test.use({ serviceWorkers: "block" });
  async function retenida(page, sencillo) {
    let suelta; const puerta = new Promise((ok) => { suelta = ok; });
    await page.route("**/" + PIEZA + "*", async (r) => { await puerta; await r.continue(); });
    return [await siembra(page, sencillo), suelta];
  }
  for (const [nombre, sencillo, abre] of PUERTAS) {
    test("por " + nombre + ": dice «Abriendo…» y al llegar abre", async ({ page }) => {
      const [errores, suelta] = await retenida(page, sencillo);
      await abre(page);
      await expect(abriendo(page)).toBeVisible();
      await expect(hub(page)).toHaveCount(0);
      suelta();
      await abierta(page);
      expect(errores).toEqual([]);
    });
  }
  test("Atrás o irse a otra pestaña lo dejan: al llegar no se abre encima", async ({ page }) => {
    const [errores, suelta] = await retenida(page);
    await porRecibos(page);
    await expect(abriendo(page)).toBeVisible();
    await page.goBack();
    await expect(abriendo(page)).toHaveCount(0);
    await expect(pestana(page, "plan")).toHaveClass(/active/);
    await todos(page).click();
    await expect(abriendo(page)).toBeVisible();
    await pestana(page, "gastos").click();
    await expect(abriendo(page)).toHaveCount(0);
    suelta();
    await expect.poll(() => cargada(page)).toBe("function");
    await page.waitForTimeout(500);
    await expect(hub(page)).toHaveCount(0);
    // Y con la pieza ya puesta, el siguiente toque abre como siempre.
    await porRecibos(page);
    await abierta(page);
    expect(errores).toEqual([]);
  });
  /* En Android la barra no marca Plan hasta que la página para, y quien se iba antes no contaba como salir de Plan: la pantalla se
     abría encima de Gastos (30/12). «Todos» se toca desde la página en cuanto existe, que desde aquí se tarda más que ese viaje. */
  for (const ms of [0, 16, 50, 100, 200]) for (const llega of ["mucho después", "a la vez"]) {
    test("irse a otra pestaña a los " + ms + " ms la deja, si llega " + llega, async ({ page }) => {
      const [errores, suelta] = await retenida(page);
      await page.exposeFunction("sueltaPieza", suelta);
      await page.evaluate(async ([ms, aLaVez]) => {
        const barra = (id) => document.querySelector('.botnav-tab[data-tour="' + id + '"]');
        barra("plan").click();
        let b; const fin = Date.now() + 5000;
        while (!(b = document.querySelector('[data-seg="recibos"] [data-testid="plan-todos"]')) && Date.now() < fin) await new Promise(requestAnimationFrame);
        b.click();
        await new Promise((ok) => setTimeout(ok, ms));
        barra("gastos").click();
        if (aLaVez) window.sueltaPieza();
      }, [ms, llega === "a la vez"]);
      await expect(pestana(page, "gastos")).toHaveClass(/active/);
      if (llega !== "a la vez") {
        // Pasado de sobra el plazo de «Abriendo…» (300 ms): ni aviso ahora ni pantalla al llegar.
        await page.waitForTimeout(800);
        await expect(abriendo(page)).toHaveCount(0);
        suelta();
      }
      await expect.poll(() => cargada(page)).toBe("function");
      await page.waitForTimeout(500);
      await expect(hub(page)).toHaveCount(0);
      await expect(abriendo(page)).toHaveCount(0);
      await expect(pestana(page, "gastos")).toHaveClass(/active/);
      expect(errores).toEqual([]);
    });
  }
});
