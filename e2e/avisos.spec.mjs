import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosAbreGasto } from "./fixtures.mjs";

/* «Contar un problema» (orden 69): los dos botones, la cola sin red y que nadie más lo vea. Datos inventados. */
const GASTO = { id: "e2e-aviso", date: "2026-09-26T09:00:00Z", amount: 12.4, category: "restaurante", ent: "sabadell", merchant: "Bar inventado" };
async function abre(page, { admin = true, canal = "beta", cache = "e2e-user" } = {}) {
  await seedLoggedInDashboard(page, { settings: { lang: "es", autoPrices: false }, expenses: [GASTO], __cloudRows: { profiles: [{ is_admin: admin }] } });
  await page.addInitScript(({ canal, cache }) => {
    if (localStorage._e2eAvisos) return;
    localStorage._e2eAvisos = "1"; localStorage._mcChannel = canal;
    if (cache) localStorage._mcAdminProfile = JSON.stringify({ uid: cache, isAdmin: true });
  }, { canal, cache });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
}
const avisos = (page) => page.evaluate(() => (window.__e2eCloudRows.app_events || []).filter((f) => f.kind === "aviso"));
async function abreFicha(page) {
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await gastosAbreGasto(page, "Bar inventado");
  await expect(page.locator(".v4-exp-sheet")).toBeVisible();
}
async function abreAjustes(page) {
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
  await expect(page.locator(".settings-push.open .set-card").first()).toBeVisible();
}

test("desde la ficha: se elige, se escribe y sale una fila con el movimiento", async ({ page }) => {
  const errores = []; page.on("pageerror", (e) => errores.push(e.message));
  await abre(page); await abreFicha(page);
  await page.getByTestId("exp-aviso").click();
  const hoja = page.getByTestId("avisos");
  await expect(hoja).toContainText("Bar inventado");
  await expect(page.getByTestId("aviso-enviar")).toBeDisabled();
  await page.getByTestId("aviso-importe").click();
  await hoja.locator("textarea").fill("Pone 12,40 y eran 2,40");
  await page.getByTestId("aviso-enviar").click();
  await expect(page.getByTestId("aviso-estado")).toHaveText("Enviado");
  const filas = await avisos(page), d = JSON.parse(filas[0].detail);
  expect(filas).toHaveLength(1);
  expect([d.tipo, d.texto, d.mov.id, d.mov.amount]).toEqual(["importe", "Pone 12,40 y eran 2,40", "e2e-aviso", 12.4]);
  // Atrás cierra la hoja y deja la ficha donde estaba.
  await page.evaluate(() => history.back());
  await expect(hoja).toHaveCount(0);
  await expect(page.locator(".v4-exp-sheet")).toBeVisible();
  expect(errores).toEqual([]);
});

test("desde Ajustes sin red: se guarda, sobrevive a recargar y al volver sale una sola vez", async ({ page }) => {
  await abre(page);
  await page.evaluate(() => { window.__avisoReal = cloud.aviso; cloud.aviso = () => Promise.reject(new Error("sin red")); });
  await abreAjustes(page);
  await page.locator(".settings-push.open .set-row", { hasText: "Contar un problema" }).click();
  await page.getByTestId("aviso-idea").click();
  await page.getByTestId("aviso-enviar").click();
  await expect(page.getByTestId("aviso-estado")).toHaveText("Pendiente de enviar");
  expect(await avisos(page)).toHaveLength(0);
  await page.reload();
  await expect.poll(async () => (await avisos(page)).length, { timeout: 30_000 }).toBe(1);
  await page.evaluate(() => { window.dispatchEvent(new Event("offline")); window.dispatchEvent(new Event("online")); });
  await page.waitForTimeout(1500);
  expect(await avisos(page)).toHaveLength(1);
});

test("dos pestañas: ninguna pisa el aviso de la otra y cada uno sale una sola vez", async ({ page, context }) => {
  const otra = await context.newPage();
  await abre(page); await abre(otra);
  for (const p of [page, otra]) await p.evaluate(() => { window.__avisoReal = cloud.aviso; cloud.aviso = () => Promise.reject(new Error("sin red")); });
  await abreAjustes(page);
  await page.locator(".settings-push.open .set-row", { hasText: "Contar un problema" }).click();
  await page.getByTestId("aviso-idea").click();
  // Con el formulario ya abierto, la otra pestaña guarda el suyo.
  await otra.evaluate(() => mcAvisosGuarda("e2e-user", [{ id: "av-otra", tipo: "falta", texto: "", at: "2026-09-20T10:00:00Z", ver: "4.0.0" }].concat(mcAvisosLee("e2e-user"))));
  await page.getByTestId("aviso-enviar").click();
  await expect(page.getByTestId("aviso-estado")).toHaveText(["Pendiente de enviar", "Pendiente de enviar"]);
  await otra.evaluate(() => trozoCarga("paneles.js", "AvisosHoja"));
  for (const p of [page, otra]) await p.evaluate(() => { cloud.aviso = window.__avisoReal; });
  await expect.poll(async () => { await Promise.all([page, otra].map((p) => p.evaluate(() => avisosVacia()))); return page.evaluate(() => mcAvisosLee("e2e-user").some(mcAvisoPendiente)); }).toBe(false);
  const ids = (await avisos(page)).concat(await avisos(otra)).map((f) => f.message);
  expect(ids).toHaveLength(2); expect(new Set(ids).size).toBe(2);
  await expect(page.getByTestId("aviso-estado")).toHaveText(["Enviado", "Enviado"]);
});

test.describe("con un arreglo publicado", () => {
// El service worker responde con su copia de avisos-resueltos.json y se salta el page.route.
test.use({ serviceWorkers: "block" });
test("arreglado: dice la versión, pregunta y manda la respuesta", async ({ page }) => {
  await page.route("**/avisos-resueltos.json", (r) => r.fulfill({ json: [{ id: "av-e2e", v: "4.0.0" }] }));
  await abre(page);
  // El build sin sellar es "dev", que no se compara con ninguna versión.
  await page.evaluate(() => { CONFIG.APP_VERSION = "4.1.0"; });
  await page.evaluate(() => mcAvisosGuarda("e2e-user", [{ id: "av-e2e", tipo: "falta", texto: "", at: "2026-09-20T10:00:00Z", ver: "3.0.0", ok: true }]));
  await abreAjustes(page);
  await page.locator(".settings-push.open .set-row", { hasText: "Contar un problema" }).click();
  await expect(page.getByTestId("aviso-estado")).toHaveText("Arreglado en la versión 4.0.0");
  await page.getByTestId("aviso-no").click();
  await expect(page.getByTestId("aviso-estado")).toHaveText("Arreglado en la versión 4.0.0 · Te sigue fallando");
  await expect.poll(async () => (await avisos(page)).map((f) => JSON.parse(f.detail)).map((d) => [d.re, d.va])).toEqual([["av-e2e", false]]);
});
});

for (const [quien, op] of [["la beta de un familiar", { admin: false, cache: null }], ["la seña de otra cuenta", { admin: false, cache: "otra" }], ["el canal estable", { canal: "stable" }]])
  test("no se ve ni se envía con " + quien, async ({ page }) => {
    await abre(page, op);
    await abreAjustes(page);
    await expect(page.locator(".settings-push.open .set-row", { hasText: "Contar un problema" })).toHaveCount(0);
    await page.evaluate(() => history.back());
    await expect(page.locator(".settings-push.open")).toHaveCount(0);
    await abreFicha(page);
    await expect(page.locator(".v4-exp-sheet .v4-ficha-adjust")).toBeVisible();
    await expect(page.getByTestId("exp-aviso")).toHaveCount(0);
    expect(await avisos(page)).toHaveLength(0);
  });
