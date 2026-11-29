import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";

/* Deudas y Metas (dueño, 29/11): (1) como en Recibos, tocar la cifra de la cabecera abre «A dónde va tu sueldo», no solo la
   «i»; (2) en la hoja de alta, bajar con el dedo y volver a subir (se le olvidó el nombre) la CERRABA: el scroll de la hoja
   vive en `.rp4-body` y el gesto miraba el `scrollTop` de la hoja exterior, siempre 0, así que subir contaba como tirón de
   cierre. Cifras inventadas; reloj del 26/09/2026. */
const YM = 2026 * 12 + 8;
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const accounts = [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 2380, role: "diario", spendFrom: true }];
const nomina = { id: "n1", date: "2026-09-03T10:00:00.000Z", amount: -3000, category: "ingreso", merchant: "Nómina Empresa SL", ent: "sabadell", source: "manual" };
const prestamo = { id: "d1", ent: "familia", name: "Préstamo del piso", value: 12000, original: 12000, monthly: 260, months: 40, day: 28, asOf: YM - 6, account: "sabadell" };
const viaje = { id: "g1", name: "Viaje", emoji: "✈️", target: 3000, saved: 100, deadline: "2027-08", monthly: 50 };
const base = (extra = {}) => Object.assign({ __seedOnce: true, bankTx: [], flows: [], oneoffs: [], settings, accounts, budget: 1200, expenses: [nomina],
  fixed: [{ id: "r1", name: "Comunidad", amount: 95, freq: "mes", day: 28, account: "sabadell" }], debts: [prestamo], goals: [viaje], assets: [],
  aportaciones: [], reservaLog: [] }, extra);

const estado = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("micartera_v3")));
const pad = async (hoja, txt) => { for (const ch of txt) await hoja.locator('.v4-keys button[aria-label="' + ch + '"]').click(); };
async function abre(page, estadoInicial) {
  await installFixtureClock(page);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, estadoInicial);
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
}
const seg = (page, s) => page.locator('.v4-plan-tabs [data-seg="' + s + '"]').click();

test("Deudas y Metas: tocar la cifra abre el desglose, como en Recibos, y la «i» sigue funcionando", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abre(page, base());
  const hoja = page.getByTestId("plan-reparto-hoja");
  const cierra = async () => { await hoja.locator(".rpt-sx").click(); await expect(hoja).toHaveCount(0); };
  for (const [s, resumen] of [["deudas", "debts-summary"], ["metas", "goals-summary"]]) {
    await seg(page, s);
    const zona = page.getByTestId("plan-cifras-" + s);
    await expect(zona).toBeVisible();
    // La zona es la de Recibos: cifra y línea de debajo, de lado a lado de la cabecera.
    const [z, r] = await Promise.all([zona.boundingBox(), page.getByTestId(resumen).boundingBox()]);
    expect(Math.abs(z.width - r.width)).toBeLessThan(2);
    await expect(zona.locator(".rpt-big")).toHaveCount(1);
    await expect(zona.locator(".rpt-hs")).toHaveCount(1);
    // Centro y derecha de la zona.
    for (const fx of [0.5, 0.92]) {
      await page.mouse.click(z.x + z.width * fx, z.y + z.height / 2);
      await expect(hoja).toBeVisible();
      await cierra();
    }
    await page.getByTestId("plan-reparto-info-" + s).click();
    await expect(hoja).toBeVisible();
    await cierra();
  }
});

for (const caso of [
  { nombre: "deuda", seg: "deudas", act: "debt-add", form: "debt-add-form", attr: "data-debt-add", cifra: "value", extra: "monthly" },
  { nombre: "meta", seg: "metas", act: "goal-new", form: "goal-add-form", attr: "data-goal-add", cifra: "target" },
]) {
  test("Alta de " + caso.nombre + ": bajar y volver a subir con el dedo no cierra la hoja, y se puede terminar", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "El gesto táctil real usa CDP");
    // Pantalla baja: así la hoja tiene scroll por dentro, como en su móvil con «Más datos» o el teclado.
    await page.setViewportSize({ width: 360, height: 560 });
    await abre(page, base({ debts: [], goals: caso.nombre === "meta" ? [viaje] : [] }));
    await seg(page, caso.seg);
    await page.locator('[data-act="' + caso.act + '"]').first().click();
    const hoja = page.getByTestId(caso.form);
    await expect(hoja).toBeVisible();
    await page.waitForTimeout(600);
    const cuerpo = hoja.locator(".rp4-body");
    expect(await cuerpo.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeGreaterThan(40);
    const caja = await cuerpo.boundingBox();
    const x = caja.x + caja.width / 2, y = caja.y + caja.height * 0.55;
    const cdp = await page.context().newCDPSession(page);
    const toque = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts });
    const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

    // Baja por el contenido (dedo hacia arriba).
    await toque("touchStart", [{ x, y }]);
    for (let i = 1; i <= 8; i++) { await toque("touchMove", [{ x, y: y - i * 20 }]); await frame(); }
    await toque("touchEnd", []);
    await page.waitForTimeout(300);
    // Si el WebView de pruebas no desplazó con el gesto, se deja bajado igual: lo que se mide es la vuelta.
    if (await cuerpo.evaluate((el) => el.scrollTop) < 20) await cuerpo.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    expect(await cuerpo.evaluate((el) => el.scrollTop)).toBeGreaterThan(20);

    // Vuelve a subir (dedo hacia abajo), de un tirón largo: ese gesto es del scroll, no de la hoja.
    await toque("touchStart", [{ x, y: caja.y + 20 }]);
    for (let i = 1; i <= 10; i++) { await toque("touchMove", [{ x, y: caja.y + 20 + i * 25 }]); await frame(); }
    await toque("touchEnd", []);
    await page.waitForTimeout(700);
    await cdp.detach();
    await expect(hoja).toBeVisible();

    // Y se termina el alta.
    await cuerpo.evaluate((el) => { el.scrollTop = 0; });
    await hoja.locator("[" + caso.attr + '="name"]').fill("Bici");
    await hoja.locator("[" + caso.attr + '="' + caso.cifra + '"]').click();
    await pad(hoja, "600");
    if (caso.extra) { await hoja.locator("[" + caso.attr + '="' + caso.extra + '"]').click(); await pad(hoja, "50"); }
    await hoja.locator('[data-act="hoja-guardar"]').click();
    await expect(hoja).toHaveCount(0);
    const lista = caso.nombre === "meta" ? "goals" : "debts";
    await expect.poll(async () => ((await estado(page))[lista] || []).some((d) => d.name === "Bici")).toBe(true);
  });
}

test("Alta de deuda: tirar hacia abajo desde la cabecera la sigue cerrando", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "El gesto táctil real usa CDP");
  await page.setViewportSize({ width: 360, height: 560 });
  await abre(page, base({ debts: [] }));
  await seg(page, "deudas");
  await page.locator('[data-act="debt-add"]').first().click();
  const hoja = page.getByTestId("debt-add-form");
  await expect(hoja).toBeVisible();
  await page.waitForTimeout(600);
  const cab = await hoja.locator(".rp4-top").boundingBox();
  const x = cab.x + cab.width / 2, y = cab.y + cab.height / 2;
  const cdp = await page.context().newCDPSession(page);
  const toque = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts });
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await toque("touchStart", [{ x, y }]);
  for (let i = 1; i <= 10; i++) { await toque("touchMove", [{ x, y: y + i * 20 }]); await frame(); }
  await toque("touchEnd", []);
  await expect(hoja).toHaveCount(0, { timeout: 1600 });
  await cdp.detach();
});
