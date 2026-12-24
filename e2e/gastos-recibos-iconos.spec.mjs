import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosRoot, gastosCifra } from "./fixtures.mjs";

/* EL ICONO DE CADA GASTO Y DE CADA RECIBO (órdenes 173 y 175.2, 24/12/2026): el logo si la marca es segura; si no, el icono de su
   categoría; en «Otros», sus iniciales. Y un recibo con el texto del banco se lee con el nombre de la marca, sin tocar el dato.
   Datos inventados. Reloj de las fixtures: 26/9/2026. */

test.beforeEach(async ({ page }) => { await installFixtureClock(page); });
test.use({ viewport: { width: 412, height: 915 }, hasTouch: true });

const g = (id, dia, merchant, amount, category, ex) => Object.assign({ id, date: `2026-${dia}T12:00:00Z`, amount, category, merchant, source: "ob", ent: "sabadell" }, ex);
const r = (id, name, amount, day, category) => ({ id, name, amount, freq: "mes", day, account: "sabadell", category });
const datos = (settings) => ({
  budget: 1200, debts: [], flows: [], oneoffs: [], bankTx: [],
  settings: Object.assign({ autoPrices: false, theme: "green", lang: "es", expenseBanks: ["sabadell"] }, settings),
  accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 3000, role: "ambos", spendFrom: true }],
  fixed: [r("luz", "GC RE OCTOPUS ENERGY", 48.2, 27, "luz"), r("mia", "Mi Vodafone de siempre", 20, 28, "telefonia"), r("gim", "Gimnasio Lumbre", 29.9, 29, "deporte"), r("otr", "Zorba Lum", 18, 30, "otros")],
  expenses: [g("ike", "09-26", "IKEA", 67.5, "hogar"), g("caf", "09-26", "Cafetería Nube", 3.4, "bares"), g("zor", "09-25", "Zorba Lum", 15, "otros"), g("par", "09-25", "Ikeana Lum", 9, "compras"),
    g("oc8", "08-27", "GC RE OCTOPUS ENERGY", 48.2, "luz"), g("vo8", "08-28", "Mi Vodafone de siempre", 20, "telefonia", { obName: "VODAFONE ES" })],
});

async function abre(page, settings) {
  const errores = []; page.on("pageerror", (e) => errores.push(e.message));
  await seedLoggedInDashboard(page, datos(settings));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  return errores;
}
async function enGastos(page) { await page.locator('.botnav-tab[data-tour="gastos"]').click(); await expect(gastosCifra(page)).toBeVisible(); }
async function enPlan(page) {
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  const due = page.locator('.page-scroll-host [data-testid="plan-due"]').first();
  await expect(due).toBeVisible();
  const mas = page.locator(".page-scroll-host").getByTestId("pr6-due-more");
  if (await mas.count()) await mas.first().click();
  return due;
}
const gasto = (page, id) => gastosRoot(page).locator(`[data-expense-id="${id}"]`);
const ico = (loc) => loc.locator(".ico-de").first();
const nombre = (fila) => fila.locator(".pr6-nm").evaluate((e) => { const c = e.cloneNode(true); c.querySelector(".pr6-ic")?.remove(); return c.textContent; });

test("Gastos: cada fila y su ficha llevan el logo, el icono de su categoría o sus iniciales", async ({ page }) => {
  const errores = await abre(page);
  await enGastos(page);
  await expect(ico(gasto(page, "ike"))).toHaveAttribute("data-marca", "ikea");
  await expect(ico(gasto(page, "ike")).locator("svg path")).not.toHaveCount(0);
  for (const id of ["caf", "par"]) await expect(ico(gasto(page, id))).toHaveAttribute("data-ico", "cat");
  await expect(ico(gasto(page, "zor"))).toHaveText("ZL");
  // Del mismo tamaño las tres: la lista no baila.
  for (const id of ["ike", "caf", "zor"]) expect((await ico(gasto(page, id)).boundingBox()).width).toBeCloseTo(46, 0);

  for (const [id, atr, es, texto] of [["ike", "data-marca", "ikea", "IKEA"], ["caf", "data-ico", "cat", "Cafetería Nube"]]) {
    await gasto(page, id).click();
    const cab = page.locator(".v4-ficha-con");
    await expect(ico(cab)).toHaveAttribute(atr, es);
    await expect(cab.locator(".v4-ficha-concept")).toHaveValue(texto);
    // El icono va pegado al nombre y los dos, centrados.
    const [i, n] = [await ico(cab).boundingBox(), await cab.locator(".v4-ficha-concept").boundingBox()];
    expect(n.x - i.x - i.width).toBeLessThan(14);
    expect(Math.abs((i.x + n.x + n.width) / 2 - 206)).toBeLessThan(3);
    await page.goBack();
    await expect(cab).toHaveCount(0);
  }
  expect(errores).toEqual([]);
});

test("Recibos: el icono en cada fila y el nombre limpio solo a la vista; el dato, el buscador y las cifras, iguales", async ({ page }) => {
  const errores = await abre(page);
  const due = await enPlan(page), fila = (id) => due.locator(`[data-recibo="fixed_${id}"]`);
  await expect.poll(() => nombre(fila("luz"))).toBe("Octopus Energy");
  await expect(fila("luz")).toHaveAttribute("aria-label", /^Octopus Energy · Luz · /);
  await expect(ico(fila("luz"))).toHaveAttribute("data-ico", "cat");
  // El suyo se queda como él lo puso, aunque el logo se sepa.
  expect(await nombre(fila("mia"))).toBe("Mi Vodafone de siempre");
  await expect(ico(fila("mia"))).toHaveAttribute("data-marca", "vodafone");
  await expect(ico(fila("gim"))).toHaveAttribute("data-ico", "cat");
  await expect(ico(fila("otr"))).toHaveText("ZL");
  await expect(fila("luz").locator(".am")).toHaveText(/48,20/);

  await fila("luz").click();
  const ficha = page.locator(".pr6-ficha-n").last();
  await expect(ficha).toContainText("Octopus Energy");
  await expect(ficha.locator(".ico-de")).toHaveAttribute("data-ico", "cat");
  await page.goBack();

  await due.getByTestId("plan-todos").click();
  const hub = page.locator(".v4-bills-row");
  await expect(hub.filter({ hasText: "Octopus Energy" })).toHaveCount(1);
  // Buscar por lo que escribe el banco sigue encontrándolo: mira el nombre guardado.
  await page.getByPlaceholder("Buscar un recibo").fill("gc re");
  await expect(hub).toHaveCount(1);
  await expect(hub).toContainText("Octopus Energy");
  const guardado = await page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3")).fixed.map((f) => [f.id, f.name, f.amount]));
  expect(guardado).toEqual(datos().fixed.map((f) => [f.id, f.name, f.amount]));
  expect(errores).toEqual([]);
});

test("Recibos en modo sencillo: lo mismo", async ({ page }) => {
  await abre(page, { simpleMode: true });
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  const fila = page.locator('.page-scroll-host [data-testid="plan-due"] .v4-mov').filter({ hasText: "48,20" });
  await expect(fila.locator(".nm-title")).toContainText("Octopus Energy");
  await expect(ico(fila)).toHaveAttribute("data-ico", "cat");
});

// Sin el service worker: si no, sirve la tabla desde su caché y el corte de red no se nota.
test.describe("cuando la tabla no está", () => {
  test.use({ serviceWorkers: "block" });
  test("sin tabla, el icono de la categoría y el nombre de siempre; al llegar, se repinta sin mover nada", async ({ page }) => {
    let suelta; const espera = new Promise((ok) => { suelta = ok; });
    await page.route("**/marcas.js*", async (ruta) => { await espera; await ruta.continue(); });
    const errores = await abre(page);
    await enGastos(page);
    await expect(ico(gasto(page, "ike"))).toHaveAttribute("data-ico", "cat");
    await expect(ico(gasto(page, "zor"))).toHaveText("ZL");
    const caja = () => gasto(page, "caf").boundingBox();
    const antes = await caja();
    suelta();
    await expect(ico(gasto(page, "ike"))).toHaveAttribute("data-marca", "ikea");
    expect(await caja()).toEqual(antes);
    expect(errores).toEqual([]);
  });
  test("sin red y sin la tabla, Recibos sigue entero", async ({ page }) => {
    await page.route("**/marcas.js*", (ruta) => ruta.abort());
    const errores = await abre(page);
    const due = await enPlan(page);
    const mia = due.locator('[data-recibo="fixed_mia"]');
    await expect(ico(mia)).toHaveAttribute("data-ico", "cat");
    expect(await nombre(due.locator('[data-recibo="fixed_luz"]'))).toBe("GC RE OCTOPUS ENERGY");
    expect(errores).toEqual([]);
  });
});
