/* Trozo retardado con pulsaciones reales. Se pega detrás de las utilidades de e2e/otra-cuenta.spec.mjs. Datos inventados. */
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
test.use({ timezoneId: "Europe/Madrid" });
const BASE337 = process.env.CUAL === "ret337";
const di = (k, v) => console.log("DATO", process.env.CUAL, k, JSON.stringify(v));
const AYUDA = '[data-sheet="help"]', PROY = "[data-inv-projection] input[type=range]";
// Retiene TODAS las peticiones del fichero hasta que la prueba las suelta.
async function reten(page, f) { const q = []; let suelto = false; await page.route(new RegExp("/" + f.replace(".", "\\.")), (r) => { if (suelto) return r.continue(); q.push(r); });
  return { q, suelta: async () => { suelto = true; for (const r of q.splice(0)) await r.continue().catch(() => {}); } }; }
const ESTADO = { budget: 900, settings: { autoPrices: false, lang: "es", expenseBanks: ["sabadell"] }, expenses: [],
  accounts: [{ id: "sab", ent: "sabadell", name: "Cuenta sintética", value: 1000, role: "diario", spendFrom: true }],
  investments: [{ id: "fondo", name: "Fondo inventado", ent: "myinvestor", cost: 900, value: 1000 }] };
async function arranca(page, est = {}) {
  const errores = []; page.on("pageerror", (e) => errores.push(e.message));
  await seedLoggedInDashboard(page, { ...ESTADO, ...est }); await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 }); await lista(page); await dismissNews(page); return errores;
}
const ardilla = (page) => page.locator(".page-live .ardilla");
const punto = async (loc) => { const b = await loc.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
async function pregunta(page) { const h = page.locator(AYUDA); await h.locator("#help-question").fill("¿Cuánto me queda este mes?"); await h.locator(".aely-help-send").click();
  await expect(h.locator(".aely-help-phrase")).toContainText(/\d/); return (await h.locator(".aely-help-phrase").innerText()).replace(/\s+/g, " "); }

test("A1 ayuda: un toque, 4 s, abre una vez y contesta", async ({ page }) => {
  const r = await reten(page, "ayuda.js"), err = await arranca(page);
  await ardilla(page).tap(); await page.waitForTimeout(4000);
  di("A1 a los 4 s", { hojas: await page.locator(AYUDA).count(), pedidas: r.q.length }); await r.suelta();
  await expect(page.locator(AYUDA)).toHaveCount(1); const f = await pregunta(page); di("A1 frase", f); expect(f).toContain("900"); expect(err).toEqual([]);
});
test("A2 ayuda: doble toque en el mismo punto, una sola hoja y al cerrarla no queda otra", async ({ page }) => {
  const r = await reten(page, "ayuda.js"), err = await arranca(page), [x, y] = await punto(ardilla(page));
  await page.touchscreen.tap(x, y); await page.waitForTimeout(600); await page.touchscreen.tap(x, y); await page.waitForTimeout(3000); await r.suelta();
  const h = page.locator(AYUDA); await expect(h).toHaveCount(1); await h.locator('[data-act="back"]').first().click(); await expect(h).toHaveCount(0);
  await page.waitForTimeout(1500); await expect(h).toHaveCount(0); expect(err).toEqual([]);
});
test("A3 ayuda: mientras espera se apunta un gasto de 12 €; la respuesta tiene que contarlo", async ({ page }) => {
  test.skip(BASE337, "en la 337 la hoja ya está encima: lo mide A5");
  const r = await reten(page, "ayuda.js"), err = await arranca(page);
  await ardilla(page).tap(); const t0 = Date.now(); await page.waitForTimeout(300);
  await page.locator(".botnav-fab").tap(); for (const k of "12") await page.locator('.v4-exp-sheet .v4-keys button[aria-label="' + k + '"]').tap();
  await page.locator(".v4-exp-sheet button").last().tap(); await expect.poll(async () => (await local(page)).gastos.length).toBe(1);
  const ms = Date.now() - t0; await r.suelta(); await expect(page.locator(AYUDA)).toHaveCount(1); const f = await pregunta(page);
  di("A3", { ms, frase: f, inicio: (await page.locator(".page-live .v4-inicio").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 260) });
  expect(f, "888 = 900 − 12").toContain("888"); expect(err).toEqual([]);
});
test("A4 ayuda: mientras espera se va a Gastos; no debe abrirse encima de otra pantalla", async ({ page }) => {
  test.skip(BASE337, "en la 337 la hoja ya está encima: lo mide A5");
  const r = await reten(page, "ayuda.js"); await arranca(page);
  await ardilla(page).tap(); await page.waitForTimeout(500); await pestana(page, "gastos"); await page.waitForTimeout(1500); await r.suelta(); await page.waitForTimeout(1500);
  const n = await page.locator(AYUDA).count(); di("A4 hojas encima de Gastos", n); expect(n).toBe(0);
});
test("A5 ayuda: qué hay en pantalla a los 0,8 s del toque", async ({ page }) => {
  const r = await reten(page, "ayuda.js"); await arranca(page); const [x, y] = await punto(page.locator(".botnav-fab"));
  await ardilla(page).tap(); await page.waitForTimeout(800);
  di("A5", { hojas: await page.locator(AYUDA).count(), fabLibre: await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y).closest(".botnav-fab"), [x, y]) }); await r.suelta();
});
test("A6 ayuda: toque el 31/12 23:59:56, el trozo llega ya en enero", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-31T23:59:30+01:00") });
  const r = await reten(page, "ayuda.js"); await arranca(page, { expenses: [{ id: "g", date: "2026-12-30T12:00:00Z", amount: 100, merchant: "Super inventado", category: "super", ent: "sabadell", source: "manual" }] });
  const ahora = () => page.evaluate(() => Date.now()), MEDIA = Date.parse("2027-01-01T00:00:00+01:00");
  const falta = MEDIA - 4000 - await ahora(); di("A6 margen", falta); if (falta > 0) await page.waitForTimeout(falta);
  const toque = await ahora(); await ardilla(page).tap(); await page.waitForTimeout(Math.max(0, MEDIA + 1500 - await ahora())); await r.suelta();
  await expect(page.locator(AYUDA)).toHaveCount(1); const f = await pregunta(page);
  await page.locator(AYUDA + ' [data-act="back"]').first().click(); await expect(page.locator(AYUDA)).toHaveCount(0); await ardilla(page).tap(); await expect(page.locator(AYUDA)).toHaveCount(1);
  di("A6", { antesDeMedianoche: toque < MEDIA, frase: f, reabierta: await pregunta(page) });
});
test("A7 ayuda: mientras espera se cierra la sesión con los botones; no debe abrirse", async ({ page, context }) => {
  test.skip(BASE337, "en la 337 la hoja ya está encima: lo mide A5");
  const r = await reten(page, "ayuda.js"), nube = await nubeFalsa(context); nube.usuarios.set(DOS, { id: ID2, email: DOS, clave: CLAVE });
  await alta(page, UNO); await efectivo(page, 80); await cierraAvisos(page); await pestana(page, "inicio"); await page.waitForTimeout(800);
  await ardilla(page).tap(); const t0 = Date.now(); await raiz(page).locator(".v4-avatar").first().tap(); await page.getByRole("button", { name: /Ajustes/ }).first().click(); await abreTuCuenta(page);
  await page.locator("button:visible", { hasText: "Cerrar sesión" }).last().click(); await page.locator(".tabsheet button", { hasText: "Cerrar sesión" }).click();
  await expect.poll(() => sesiones(page)).toBe(0); const ms = Date.now() - t0; await r.suelta(); await page.waitForTimeout(2500);
  const n = await page.locator(AYUDA).count(); di("A7", { ms, hojas: n, cuentas: (await local(page)).cuentas }); expect(ms, "dentro de los 8 s de espera").toBeLessThan(8000); expect(n).toBe(0);
});

async function inversiones(page) { await pestana(page, "cartera"); await page.getByRole("button", { name: /Ver todas tus inversiones/i }).click(); await expect(page.locator("[data-inv-projection-card]")).toBeVisible(); await page.waitForTimeout(700); }
const boton = (page) => page.locator("[data-inv-projection-card] button.v4-mov");
const pinta = async (page) => (await page.locator("[data-inv-projection]").innerText()).replace(/\s+/g, " ");
test("P1 proyección: se pliega mientras espera y no se abre sola", async ({ page }) => {
  const r = await reten(page, "proyeccion.js"), err = await arranca(page); await inversiones(page);
  await boton(page).tap(); await page.waitForTimeout(1500); await boton(page).tap(); await page.waitForTimeout(1500); await r.suelta(); await page.waitForTimeout(1500);
  await expect(page.locator(PROY)).toHaveCount(0); await expect(page.locator(".toast")).toHaveCount(0);
  await boton(page).tap(); await expect(page.locator(PROY)).toHaveCount(1); expect(err).toEqual([]);
});
test("P2 proyección: tres toques seguidos, una sola y abierta", async ({ page }) => {
  const r = await reten(page, "proyeccion.js"), err = await arranca(page); await inversiones(page);
  for (let i = 0; i < 3; i++) { await boton(page).tap(); await page.waitForTimeout(400); } await page.waitForTimeout(2800); await r.suelta();
  await expect(page.locator(PROY)).toHaveCount(1); expect(err).toEqual([]);
});
test("P3 proyección: mientras espera se corrige el valor de la posición a 2.500; pinta lo nuevo", async ({ page }) => {
  const r = await reten(page, "proyeccion.js"), err = await arranca(page); await inversiones(page);
  const fila = page.getByText("Fondo inventado").locator("visible=true").first(); if (!await fila.count()) { await page.locator('[data-broker-key="myinvestor"]:visible').last().tap(); await expect(fila).toBeVisible(); await page.waitForTimeout(600); }
  await boton(page).tap(); const t0 = Date.now(); await fila.tap(); const campo = page.locator(".askback input.ask-in"); await campo.fill("2500"); await campo.press("Enter"); await expect(page.locator(".askback")).toHaveCount(0);
  const ms = Date.now() - t0; await r.suelta(); await expect(page.locator(PROY)).toHaveCount(1); const x = await pinta(page); di("P3", { ms, x: x.slice(-230) }); expect(x).toMatch(/2\.?500/); expect(err).toEqual([]);
});
test("P4 proyección: se sale de la pantalla mientras espera y no pasa nada", async ({ page }) => {
  const r = await reten(page, "proyeccion.js"), err = await arranca(page); await inversiones(page);
  await boton(page).tap(); await page.waitForTimeout(500); await page.goBack(); await page.waitForTimeout(700); await pestana(page, "gastos"); await page.waitForTimeout(1500); await r.suelta(); await page.waitForTimeout(1500);
  di("P4 visibles", await page.locator(PROY + ":visible").count()); await expect(page.locator(PROY + ":visible")).toHaveCount(0); await expect(page.locator(".toast")).toHaveCount(0); expect(err).toEqual([]);
});
test("P5 proyección: toque el 31/12 23:59:56, llega en enero; el eje es el del año en que se pinta", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-31T23:59:20+01:00") }); const r = await reten(page, "proyeccion.js"); await arranca(page); await inversiones(page);
  const ahora = () => page.evaluate(() => Date.now()), MEDIA = Date.parse("2027-01-01T00:00:00+01:00"), falta = MEDIA - 4000 - await ahora(); di("P5 margen", falta); if (falta > 0) await page.waitForTimeout(falta);
  const toque = await ahora(); await boton(page).tap(); await page.waitForTimeout(Math.max(0, MEDIA + 1500 - await ahora())); await r.suelta(); await expect(page.locator(PROY)).toHaveCount(1);
  di("P5", { antesDeMedianoche: toque < MEDIA, anios: (await pinta(page)).match(/\b20[2-9]\d\b/g) });
});
