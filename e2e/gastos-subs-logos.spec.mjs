import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosRoot, gastosCifra, gastosSeccion } from "./fixtures.mjs";

/* LOS LOGOS DE SUSCRIPCIONES (orden 173, 24/12/2026). Cada cobro lleva el logo de su marca si es segura; si no, el icono de lo
   que es; y en «Otros», sus iniciales. Se mira en la lista, la ficha, «Añadir una incluida» y el lienzo del calendario; y sin
   la tabla (sin red y sin caché) la pantalla sigue entera. Datos inventados. Reloj de las fixtures: 26/9/2026. */

test.beforeEach(async ({ page }) => { await installFixtureClock(page); });
test.use({ viewport: { width: 412, height: 915 }, hasTouch: true });

const serie = (id, merchant, dia, ms, amount, category) => ms.map((m, i) =>
  ({ id: id + i, date: `2026-0${m}-${dia}T12:00:00Z`, amount, category, merchant, source: "ob", ent: "trade_republic" }));
const datos = {
  budget: 1000,
  settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["trade_republic"] },
  accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "ambos", spendFrom: true }],
  fixed: [{ id: "mov", name: "Movistar", amount: 55, freq: "mes", day: 28, account: "trade_republic", category: "telefonia" }],
  subsDentro: [{ id: "d1", nombre: "HBO Max", category: "suscripciones", recibo: "mov", desde: 2026 * 12 + 5 }, { id: "q1", preg: "mov", en: 1 }],
  expenses: [].concat(
    serie("nf", "NETFLIX.COM", "14", [6, 7, 8, 9], 12.99, "suscripciones"), serie("yt", "Google YouTube", "27", [5, 6, 7, 8], 11.99, "suscripciones"),
    serie("dn", "Disney Plus", "29", [5, 6, 7, 8], 9.99, "suscripciones"), serie("nx", "Netflixia Lum", "30", [5, 6, 7, 8], 7, "suscripciones"),
    serie("st", "Storytel", "28", [5, 6, 7, 8], 8.99, "suscripciones"),
    serie("ot", "Zorba Lum", "29", [5, 6, 7, 8], 30, "otros")),
};

/** Abre Suscripciones con un contador de trazos vectoriales en los lienzos y la lista de lo que se pide fuera. */
async function abre(page) {
  const errores = [], logos = [];
  page.on("pageerror", (e) => errores.push(e.message));
  page.on("request", (q) => { if (/\.(svg|png|webp|ico)(\?|$)|logo|icon/i.test(q.url()) && !q.url().startsWith("http://127.0.0.1") && !q.url().startsWith("http://localhost") && !/^(data|blob):/.test(q.url())) logos.push(q.url()); });
  await page.addInitScript(() => {
    window.__trazos = 0; const P = CanvasRenderingContext2D.prototype, fill = P.fill;
    P.fill = function (x) { if (x instanceof Path2D) window.__trazos++; return fill.apply(this, arguments); };
  });
  await seedLoggedInDashboard(page, datos);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await expect(gastosCifra(page)).toBeVisible();
  await gastosSeccion(page, "subs");
  await expect(gastosRoot(page).locator('[data-cal][data-listo="1"]')).toBeVisible();
  return { errores, logos };
}
const fila = (page, nombre) => gastosRoot(page).getByTestId("sub-lista").getByTestId("sub-fila").filter({ hasText: nombre });
const ico = (loc) => loc.locator(".ico-de").first();

test("cada cobro lleva el logo de su marca, el icono de lo que es o sus iniciales", async ({ page }) => {
  const { errores, logos } = await abre(page);
  await expect(ico(fila(page, /youtube/i))).toHaveAttribute("data-marca", "youtube");
  await expect(ico(fila(page, /youtube/i)).locator("svg path")).not.toHaveCount(0);
  // Las de cuadro entero: el fondo de la marca tapa el cuadro blanco de lado a lado.
  await expect(ico(fila(page, /disney/i))).toHaveAttribute("data-marca", "disneyplus");
  const sobra = await ico(fila(page, /disney/i)).evaluate((e) => { const c = e.getBoundingClientRect(), g = e.querySelector("svg").getBoundingClientRect(); return [c.left - g.left, g.right - c.right, c.top - g.top, g.bottom - c.bottom]; });
  sobra.forEach((x) => expect(x).toBeCloseTo(0, 1));
  // Conocida pero sin su logo guardado, y una que solo se parece: nunca un logo.
  for (const n of [/storytel/i, /netflixia/i]) await expect(ico(fila(page, n))).toHaveAttribute("data-ico", "cat");
  await expect(ico(fila(page, /zorba/i))).toHaveAttribute("data-ico", "ini");
  await expect(ico(fila(page, /zorba/i))).toHaveText("ZL");
  // Lo que va dentro de un recibo conserva su aro, y a la derecha se ve de quién es.
  const dentro = fila(page, "HBO Max");
  await expect(dentro.locator(".cs-va > .ico-de")).toHaveAttribute("data-marca", "hbomax");
  await expect(dentro.locator(".cs-am .ico-de")).toHaveAttribute("data-marca", "movistar");
  await expect(fila(page, /youtube/i).locator(".cs-va")).toHaveCount(0);
  // El calendario los pinta también.
  await expect.poll(() => page.evaluate(() => window.__trazos)).toBeGreaterThan(3);

  await dentro.click();
  const cab = page.locator('[data-sheet="sub-ficha"] .cs-cab .cs-va > .ico-de');
  await expect(cab).toHaveAttribute("data-marca", "hbomax");
  await page.goBack();
  await expect(page.locator('[data-sheet="sub-ficha"]')).toHaveCount(0);

  await page.locator(".cs-nueva").click();
  const nueva = page.locator('[data-sheet="sub-nueva"]');
  await expect(nueva.getByRole("button", { name: "Netflix", exact: true }).locator(".ico-de")).toHaveAttribute("data-marca", "netflix");
  await expect(nueva.getByRole("button", { name: "Prime Video", exact: true }).locator(".ico-de")).toHaveAttribute("data-marca", "primevideo");
  expect(logos, "ningún logo se pide fuera").toEqual([]);
  expect(errores).toEqual([]);
});

// Sin el service worker: si no, sirve la tabla desde su caché y el corte de red no se nota (que es justo lo que hace en el móvil).
test.describe("cuando la tabla no está", () => {
  test.use({ serviceWorkers: "block" });
  test("sin la tabla de marcas la pantalla sigue entera, con el icono de cada categoría", async ({ page }) => {
    await page.route("**/marcas.js*", (r) => r.abort());
    const { errores } = await abre(page);
    await expect(ico(fila(page, /youtube/i))).toHaveAttribute("data-ico", "cat");
    await expect(ico(fila(page, /zorba/i))).toHaveText("ZL");
    await expect(fila(page, "HBO Max").locator(".cs-va > .ico-de")).toHaveAttribute("data-ico", "cat");
    expect(await page.evaluate(() => window.__trazos)).toBe(0);
    expect(errores).toEqual([]);
  });

  test("la tabla que llega tarde repinta la lista y el calendario", async ({ page }) => {
    let suelta; const espera = new Promise((r) => { suelta = r; });
    await page.route("**/marcas.js*", async (r) => { await espera; await r.continue(); });
    await abre(page);
    await expect(ico(fila(page, /youtube/i))).toHaveAttribute("data-ico", "cat");
    expect(await page.evaluate(() => window.__trazos)).toBe(0);
    suelta();
    await expect(ico(fila(page, /youtube/i))).toHaveAttribute("data-marca", "youtube");
    await expect.poll(() => page.evaluate(() => window.__trazos)).toBeGreaterThan(0);
  });
});
