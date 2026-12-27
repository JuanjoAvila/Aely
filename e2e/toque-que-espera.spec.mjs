/* La Ayuda y el informe del mes van en ficheros aparte. Con la red lenta, entre el toque y tener con qué abrirlos pasan
 * cosas (Chatin, 23/12/2026): aquí el fichero se retiene y se toca de verdad, en Inicio y en Ajustes. Los casos sin
 * navegador, en tests/toque-que-espera; cerrar la sesión y entrar otra cartera, en e2e/otra-cuenta. Datos inventados. */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, serviceWorkers: "block", timezoneId: "Europe/Madrid" });

const gasto = (id, date, amount) => ({ id, date, amount, merchant: "Super inventado", category: "super", ent: "sabadell", source: "manual" });
const ESTADO = { budget: 900, settings: { autoPrices: false, lang: "es", expenseBanks: ["sabadell"] }, expenses: [],
  accounts: [{ id: "sab", ent: "sabadell", name: "Cuenta sintética", value: 1000, role: "diario", spendFrom: true }] };
const AYUDA = '[data-sheet="help"]', FOTO = ".askback.ask-preview";
const espera = (page) => page.locator(".toque-espera"), ardilla = (page) => page.locator(".page-live .ardilla");

async function arranca(page, fichero, mas = {}, hora) {
  const M = { errores: [], pedidas: [] }; let suelto = false;
  page.on("pageerror", (e) => M.errores.push(e.message));
  if (hora) await page.clock.install({ time: new Date(hora) });
  await page.route(new RegExp("/" + fichero + "\\.js"), (r) => suelto ? r.continue() : void M.pedidas.push(r));
  M.llega = async () => { suelto = true; for (const r of M.pedidas.splice(0)) await r.continue(); };
  await page.addInitScript(() => {
    window.__letras = []; const f = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (...a) { if (this.canvas.width === 1080) window.__letras.push(String(a[0])); return f.apply(this, a); };
  });
  await seedLoggedInDashboard(page, { ...ESTADO, ...mas });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  return M;
}
async function ajustes(page) {
  await page.locator(".page-live .v4-avatar").first().tap();
  await page.getByRole("button", { name: /Ajustes/ }).first().tap();
  const fila = page.locator(".set-row:visible", { hasText: "Informe del mes" });
  await expect(fila).toBeVisible(); await page.waitForTimeout(700);
  return fila;
}
const letras = (page) => page.evaluate(() => window.__letras.join(" | ").replace(/\u00a0/g, " "));

test("Ayuda: la espera se ve sin tapar la app, y la respuesta cuenta lo apuntado mientras", async ({ page }) => {
  const M = await arranca(page, "ayuda");
  await ardilla(page).tap();
  await expect(espera(page)).toContainText("Abriendo…");
  const caja = await espera(page).getByRole("button").boundingBox();
  expect(caja.height).toBeGreaterThanOrEqual(44);
  await page.locator(".botnav-fab").tap();
  await expect(espera(page), "encima de otra hoja no se ve").toHaveCount(0);
  for (const k of "12") await page.locator('.v4-exp-sheet .v4-keys button[aria-label="' + k + '"]').tap();
  await page.locator(".v4-exp-sheet button").last().tap();
  await expect(page.locator(".v4-exp-sheet")).toHaveCount(0);
  // Apuntar deja en Gastos: allí ni se ve la espera ni se abriría. De vuelta en Inicio sigue en pie.
  await expect(espera(page)).toHaveCount(0);
  await page.locator('.botnav-tab[data-tour="inicio"]').tap(); await expect(espera(page)).toBeVisible();
  await M.llega();
  const hoja = page.locator(AYUDA);
  await expect(hoja).toHaveCount(1);
  await hoja.locator("#help-question").fill("¿Cuánto me queda este mes?"); await hoja.locator(".aely-help-send").tap();
  await expect(hoja.locator(".aely-help-phrase"), "900 − 12").toContainText("888");
  expect(M.errores).toEqual([]);
});
test("Ayuda: Cancelar, o irse a Gastos, y no se abre sola; doble toque, una", async ({ page }) => {
  const M = await arranca(page, "ayuda");
  await ardilla(page).tap(); await espera(page).getByRole("button", { name: "Cancelar" }).tap();
  await expect(espera(page)).toHaveCount(0);
  await ardilla(page).tap(); await expect(espera(page)).toBeVisible();
  await page.locator('.botnav-tab[data-tour="gastos"]').tap();
  await expect(espera(page)).toHaveCount(0);
  await M.llega(); await page.waitForFunction(() => typeof HelpAssistant === "function"); await page.waitForTimeout(800);
  await expect(page.locator(AYUDA)).toHaveCount(0);
  await page.locator('.botnav-tab[data-tour="inicio"]').tap(); await page.waitForTimeout(700);
  const b = await ardilla(page).boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.touchscreen.tap(x, y); await page.touchscreen.tap(x, y);
  await expect(page.locator(AYUDA)).toHaveCount(1);
  expect(M.errores).toEqual([]);
});
test("Ajustes: el informe tocado el 31 y llegado en enero es el de diciembre", async ({ page }) => {
  const M = await arranca(page, "informe", { expenses: [gasto("g", "2026-12-30T12:00:00Z", 100)] }, "2026-12-31T23:50:00+01:00");
  const fila = await ajustes(page);
  await page.clock.setFixedTime(new Date("2026-12-31T23:59:58+01:00"));
  await fila.tap();
  await page.clock.setFixedTime(new Date("2027-01-01T00:00:01+01:00"));
  await expect(espera(page)).toBeVisible();
  await M.llega();
  await expect(page.locator(FOTO + " img.ask-img")).toBeVisible();
  await expect(page.locator(FOTO).getByRole("dialog")).toHaveAttribute("aria-label", "Diciembre 2026");
  expect(await letras(page)).toMatch(/Diciembre 2026 .*\| 100 € /);
  await page.locator(FOTO).getByRole("button", { name: "Cerrar" }).tap(); await expect(page.locator(FOTO)).toHaveCount(0);
  expect(M.errores).toEqual([]);
});
test("Ajustes: si se sale mientras espera, el informe no aparece encima de otra pantalla", async ({ page }) => {
  const M = await arranca(page, "informe", {}, "2026-12-15T12:00:00+01:00");
  await (await ajustes(page)).tap(); await expect(espera(page)).toBeVisible();
  await page.goBack(); await expect(espera(page)).toHaveCount(0);
  await M.llega(); await page.waitForFunction(() => typeof informeMes === "function"); await page.waitForTimeout(800);
  await expect(page.locator(FOTO)).toHaveCount(0); expect(await letras(page)).toBe("");
  expect(M.errores).toEqual([]);
});
test("Inicio: doble toque en el mes cerrado, una sola imagen y de su mes", async ({ page }) => {
  const M = await arranca(page, "informe", { budgetByMonth: { "2026-11": 900 }, expenses: [gasto("n", "2026-11-10T12:00:00Z", 40), gasto("d", "2026-12-01T12:00:00Z", 7)] }, "2026-12-02T12:00:00+01:00");
  const boton = page.locator("[data-tour='closed-month'] .btn-primary");
  await boton.scrollIntoViewIfNeeded(); await boton.tap(); await page.waitForTimeout(600); await boton.tap();
  await M.llega();
  await expect(page.locator(FOTO).getByRole("dialog")).toHaveAttribute("aria-label", "Noviembre 2026");
  const l = await letras(page); expect(l).toContain("40 €"); expect(l.match(/Noviembre 2026/g)).toHaveLength(1);
  await page.locator(FOTO).getByRole("button", { name: "Cerrar" }).tap(); await page.waitForTimeout(800);
  await expect(page.locator(FOTO), "no queda otra detrás").toHaveCount(0);
  expect(M.errores).toEqual([]);
});
