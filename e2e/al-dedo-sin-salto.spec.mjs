import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, installFixtureClock } from "./fixtures.mjs";
import { dedo, GESTOS } from "./helpers/dedo.mjs";

/* LO QUE SIGUE AL DEDO (26/12/2026): hojas, páginas, secciones, filas, el perfil y el calendario. Que nada salte al empezar, que
   al soltar no se frene para luego acelerar, y que lo que vuelve se deje coger donde está. Cada prueba es un fallo medido en la
   4.26.389 con el reloj de mentira de `helpers/dedo.mjs`; entre paréntesis, la cifra de entonces. */
test.use({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 3.5 });
const SUAVE = GESTOS["a medias, vuelve"], RAPIDO = GESTOS["rápido"];

const ajustes = { autoPrices: false, theme: "green", lang: "es", simpleMode: false };
const GASTOS = { budget: 1000, fixed: [], debts: [], goals: [], settings: { ...ajustes, expenseBanks: ["trade_republic"] },
  accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "diario", spendFrom: true }],
  expenses: Array.from({ length: 30 }, (_, i) => ({ id: "s" + i, date: "2026-09-" + String(25 - Math.floor(i / 2)).padStart(2, "0") + "T10:00:00Z", amount: 9 + i, category: "super", merchant: "Tienda " + (i + 1), source: "manual", ent: "trade_republic" })) };

async function abre(page, estado) {
  await installFixtureClock(page);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, { __seedOnce: true, ...estado });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
}
/** Espera a que `mira` esté a la vista y quieto, y dice dónde ponerle el dedo: cerca de su borde de arriba. */
async function quieta(page, mira) {
  const l = page.locator(mira).first();
  await l.waitFor(); await page.waitForTimeout(700);
  return { x0: 206, y0: (await l.boundingBox()).y + 22, eje: "y", mira };
}
const pasos = (r) => r.x.slice(1).map((v, k) => (v == null || r.x[k] == null ? 0 : v - r.x[k]));

/** Con el dedo puesto va pegada a él: ni un paso de golpe ni uno en contra. `toque`: cuál; `desde`: el fotograma en que ya se
 *  sabe hacia dónde va (antes, lo que aún volvía sigue volviendo). `sentido` -1 si lo medido mengua al tirar. */
function pegada(r, { toque = 0, desde = 0, sentido = 1, tope = 3.6 } = {}) {
  const con = pasos(r).slice(r.empieza[toque] + desde, r.sueltas[toque]).map((v) => v * sentido), lee = con.map((v) => v.toFixed(1)).join(" ");
  expect(Math.max(...con), "se mueve con el dedo: " + lee).toBeGreaterThan(0.5);
  expect(Math.max(...con), "arranca de golpe: " + lee).toBeLessThan(tope);
  expect(Math.min(...con), "va contra el dedo: " + lee).toBeGreaterThan(-0.1);
}
/** Al soltar no se frena para luego acelerar. Se mira lo más que baja antes de volver a subir, en veces la velocidad del dedo,
 *  y solo mientras sigue hacia donde iba. Por debajo del 60 % se ve como un tirón. */
function sinBache(r) {
  const k0 = r.sueltas[0], todos = pasos(r), v = todos[k0 - 1], tras = [];
  for (const p of todos.slice(k0)) { if (p * Math.sign(v) < -0.3) break; tras.push(Math.abs(p)); }
  const hondo = Math.min(1, ...tras.map((p, k) => (Math.max(0, ...tras.slice(k + 1)) > p * 1.1 + 0.3 ? p / Math.abs(v) : 1)));
  expect(hondo, "dedo a " + v.toFixed(1) + " y al soltar " + tras.slice(0, 9).map((p) => p.toFixed(1)).join(" ")).toBeGreaterThan(0.6);
}

const APUNTAR = ".v4-exp-sheet";
test("una hoja arranca pegada al dedo (9 px de golpe), y si aún volvía se coge donde está", async ({ page }) => {
  await abre(page, GASTOS);
  await page.locator(".botnav-fab").click();
  const en = await quieta(page, APUNTAR);
  const r = await dedo(page, { ...en, ...SUAVE, luego: [{ espera: 3, x0: en.x0, y0: en.y0 + 22, ...SUAVE }] });
  pegada(r);
  pegada(r, { toque: 1, desde: 3 });
  expect(Math.abs(r.x.at(-1) - r.x[0]), "vuelve a su sitio").toBeLessThan(0.5);
});

const recibo = (id, name, amount, day) => ({ id, name, amount, freq: "mes", day, account: "sabadell" });
const PLAN = { budget: 1200, bankTx: [], oneoffs: [], aportaciones: [], assets: [], settings: { ...ajustes, expenseBanks: ["sabadell"] },
  accounts: [{ id: "bank", ent: "sabadell", name: "Cuenta", role: "ambos", value: 3000, spendFrom: true }],
  flows: [{ id: "nom", kind: "income", name: "Nómina", amount: 1000, to: "sabadell", day: 28 }],
  expenses: [{ id: "n1", date: "2026-09-03T10:00:00.000Z", amount: -3000, category: "ingreso", merchant: "Nómina Empresa SL", ent: "sabadell", source: "manual" }],
  debts: [{ id: "de", name: "Deuda sintética", monthly: 197, amort: 250, value: 5000, account: "sabadell", day: 28, asOf: 2026 * 12 + 7 }],
  goals: [{ id: "g1", name: "Viaje", emoji: "✈️", target: 3000, saved: 100, deadline: "2027-08", monthly: 50 }],
  fixed: [recibo("luz", "Luz", 50, 27), ...Array.from({ length: 12 }, (_, i) => recibo("r" + i, "Recibo sintético " + (i + 1), 10 + i, 27 + (i % 4)))] };
test("al soltar, una hoja sigue a la velocidad del dedo: la más alta y la más baja (se paraba en seco)", async ({ page }) => {
  await abre(page, PLAN);
  await page.locator(".botnav-fab").click();
  sinBache(await dedo(page, { ...(await quieta(page, APUNTAR)), ...RAPIDO }));
  await expect(page.locator(APUNTAR)).toHaveCount(0);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await page.locator('.page-live .v4-screen > [data-seg="recibos"] [data-recibo="fixed_luz"]').first().click();
  sinBache(await dedo(page, { ...(await quieta(page, '.v4-sheet[data-sheet="recibo"]')), ...RAPIDO }));
});

test("un tirón corto y rápido también baja la hoja (rebotaba)", async ({ page }) => {
  await abre(page, GASTOS);
  await page.locator(".botnav-fab").click();
  const r = await dedo(page, { ...(await quieta(page, APUNTAR)), ...GESTOS["tirón corto"] });
  sinBache(r);
  expect(r.sigue, "la hoja se va").toBe(false);
});

test("con algo tocado o escrito en Apuntar, un tirón corto no la cierra; uno largo, sí", async ({ page }) => {
  await abre(page, GASTOS);
  await page.locator(".botnav-fab").click();
  const hoja = page.locator(APUNTAR), corto = async () => dedo(page, { ...(await quieta(page, APUNTAR)), ...GESTOS["tirón corto"] });
  await hoja.locator(".v4-keys button", { hasText: "7" }).click();
  const r = await corto();
  expect(r.sigue, "la hoja sigue ahí").toBe(true);
  expect(Math.abs(r.x.at(-1) - r.x[0]), "y vuelve a su sitio").toBeLessThan(0.5);
  await expect(hoja.locator(".v4-ficha-amount")).toContainText("7");
  expect((await dedo(page, { ...(await quieta(page, APUNTAR)), ...RAPIDO })).sigue, "un tirón largo la cierra").toBe(false);
  // Abierta de nuevo y sin tocar nada, el corto vuelve a valer.
  await page.locator(".botnav-fab").click();
  expect((await corto()).sigue).toBe(false);
});

const abreBancos = (page) => page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-banks", { detail: { focus: null } })));
test("si el sistema corta el gesto, la hoja vuelve andando (41 px de golpe)", async ({ page }) => {
  await abre(page, { investments: [], settings: { ...ajustes, brokersOn: ["kraken"] }, __cloudRows: { broker_links: [] } });
  await abreBancos(page);
  await page.locator('[data-broker-api="kraken"] [data-act="bx-open"]').click();
  const r = await dedo(page, { ...(await quieta(page, '[data-broker-api-sheet="kraken"]')), ...SUAVE, cancela: true });
  expect(Math.max(...pasos(r).slice(r.sueltas[0]).map(Math.abs)), "ningún salto al volver").toBeLessThan(12);
  expect(Math.abs(r.x.at(-1) - r.x[0]), "vuelve a su sitio").toBeLessThan(0.5);
});

test("una hoja que aún sube se deja coger (seguía subiendo contra el dedo)", async ({ page }) => {
  await abre(page, GASTOS);
  await page.addStyleTag({ content: APUNTAR + "{animation-duration:4s !important}" });
  await page.locator(".botnav-fab").click();
  await page.locator(APUNTAR).waitFor();
  const y = await page.locator(APUNTAR).evaluate((e) => { for (const a of e.getAnimations()) { a.pause(); a.currentTime = 1200; } return e.getBoundingClientRect().top; });
  expect(y, "se la coge a medio subir").toBeGreaterThan(200);
  pegada(await dedo(page, { x0: 206, y0: y + 22, eje: "y", mira: APUNTAR, ...SUAVE }), { desde: 3 });
});

const BANCOS = { x0: 80, y0: 500, eje: "x", mira: ".v4-banks-push.open" };
test("volver atrás arrastrando arranca pegado al dedo (12 px de golpe), y si aún volvía se coge donde está", async ({ page }) => {
  await abre(page, PLAN);
  await abreBancos(page); await quieta(page, BANCOS.mira);
  const r = await dedo(page, { ...BANCOS, ...SUAVE, luego: [{ espera: 3, x0: BANCOS.x0, y0: BANCOS.y0, ...SUAVE }] });
  pegada(r);
  pegada(r, { toque: 1, desde: 4 });
  expect(Math.abs(r.x.at(-1) - r.x[0]), "vuelve a su sitio").toBeLessThan(0.5);
});

test("al soltar, la página que se va sigue a la velocidad del dedo (caía a la mitad y volvía a acelerar)", async ({ page }) => {
  await abre(page, PLAN);
  await abreBancos(page); await quieta(page, BANCOS.mira);
  const r = await dedo(page, { ...BANCOS, ...RAPIDO });
  sinBache(r);
  expect(r.sigue, "la página se va").toBe(false);
});

test("con el atrás de Android, la página también sigue a la velocidad que traía (se paraba y pegaba un tirón)", async ({ page }) => {
  await abre(page, PLAN);
  await abreBancos(page); await quieta(page, BANCOS.mira);
  const r = await dedo(page, { ...BANCOS, nativo: true, pasos: Array(30).fill(6), resto: 0 });
  sinBache(r);
  expect(r.sigue, "la página se va").toBe(false);
});

test("cambiar de sección tirando arranca pegado al dedo (7 px de golpe), y si aún volvía se coge donde está", async ({ page }) => {
  await abre(page, PLAN);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  const mira = '.page-live .v4-screen > [data-seg][aria-hidden="false"]', x0 = 206, y0 = 260;
  await quieta(page, mira);
  const r = await dedo(page, { x0, y0, eje: "y", mira, ...SUAVE, luego: [{ espera: 3, x0, y0, ...SUAVE }] });
  pegada(r);
  pegada(r, { toque: 1, desde: 4 });
  expect(Math.abs(r.x.at(-1) - r.x[0]), "vuelve a su sitio").toBeLessThan(0.5);
});

const GENTE = ["Yo", "Ana", "Marta", "Leo"];
const VIAJE = { shared: [{ id: "vj1", name: "Londres", emoji: "✈️", people: GENTE, viaje: { desde: "2026-09-14", hasta: "2026-09-17", yo: "Yo", pagos: [], descartados: [], cerrado: null },
  expenses: [{ id: "x1", desc: "Vuelos", amount: 412, payer: "Yo", parts: GENTE, date: "2026-09-14T08:00:00" }, { id: "x2", desc: "Apartamento", amount: 480, payer: "Ana", parts: GENTE, date: "2026-09-14T15:00:00" }] }] };
const izquierda = (g) => ({ ...g, pasos: g.pasos.map((v) => -v), resto: -g.resto });
async function abreViaje(page) {
  await abre(page, VIAJE);
  await page.evaluate(() => window.dispatchEvent(new Event("mc-open-shared")));
  await page.locator(".sh-card").filter({ hasText: "Londres" }).click();
  await page.getByTestId("viaje").waitFor();
}
/** La primera fila de una lista, puesta a media pantalla. Se marca lo que se mueve: la lista puede cambiar al soltar. */
async function filaDe(page, lista, x0) {
  const l = page.locator(`[data-testid="${lista}"] .vj-row`).first();
  await l.waitFor(); await page.waitForTimeout(500);
  await l.evaluate((e) => { e.scrollIntoView({ block: "center" }); (e.closest(".ae-sw-fg") || e).setAttribute("data-mide", "1"); });
  await page.waitForTimeout(350);
  return { x0, y0: (await l.boundingBox()).y + 26, eje: "x", puntero: true, mira: "[data-mide]" };
}
test("una fila que se desliza va pegada al dedo (10 px de golpe) y al soltar no se para", async ({ page }) => {
  await abreViaje(page);
  const en = await filaDe(page, "viaje-gastos", 330), g = izquierda(SUAVE);
  const r = await dedo(page, { ...en, ...g, luego: [{ espera: 3, x0: en.x0, y0: en.y0, ...g }] });
  pegada(r, { sentido: -1 });
  pegada(r, { toque: 1, desde: 3, sentido: -1 });
  await page.waitForTimeout(400);
  sinBache(await dedo(page, { ...en, ...izquierda(RAPIDO) }));
});

test("tras Marcar pagado, la fila vuelve a su sitio andando (338 px de golpe)", async ({ page }) => {
  await abreViaje(page);
  await page.locator('[data-tab="viaje-cierre"]').click();
  const r = await dedo(page, { ...(await filaDe(page, "viaje-liquidar", 80)), ...RAPIDO });
  expect(Math.max(...r.x.filter((v) => v != null)) - r.x[0], "la acción se dispara").toBeGreaterThan(250);
  expect(Math.max(...pasos(r).slice(r.sueltas[0]).map(Math.abs)), "ningún salto al volver").toBeLessThan(120);
});

const PERFIL = { x0: 206, eje: "w", dedoEje: "y", mira: ".profile-pull", sinHuella: true };
async function abrePerfil(page) {
  await page.locator(".v4-avatar:visible").first().click();
  await expect(page.locator(".profile-pull")).toHaveClass(/open/);
  await page.waitForTimeout(900);
}
test("el perfil se abre y se cierra pegado al dedo (13 px de golpe), y si aún volvía se coge donde está", async ({ page }) => {
  await abre(page, GASTOS);
  pegada(await dedo(page, { ...PERFIL, y0: 200, ...SUAVE }), { tope: 6 });
  await expect(page.locator(".profile-pull")).not.toHaveClass(/open/);
  await abrePerfil(page);
  const r = await dedo(page, { ...PERFIL, y0: 40, ...SUAVE, luego: [{ espera: 3, x0: 206, y0: 60, ...SUAVE }] });
  pegada(r, { sentido: -1, tope: 6 });
  pegada(r, { toque: 1, desde: 3, sentido: -1, tope: 6 });
  expect(Math.abs(r.x.at(-1) - r.x[0]), "vuelve a su sitio").toBeLessThan(0.5);
});

test("al soltar, el perfil sigue a la velocidad del dedo al abrir y al cerrar (se paraba en seco)", async ({ page }) => {
  await abre(page, GASTOS);
  sinBache(await dedo(page, { ...PERFIL, y0: 200, ...RAPIDO }));
  await expect(page.locator(".profile-pull")).toHaveClass(/open/);
  await page.waitForTimeout(900);
  sinBache(await dedo(page, { ...PERFIL, y0: 40, ...RAPIDO }));
  await expect(page.locator(".profile-pull")).not.toHaveClass(/open/);
});

test("al pasar a un mes de seis semanas, el calendario no empuja lo de debajo (46 px)", async ({ page }) => {
  await abre(page, { shared: [], expenses: [] });
  await page.evaluate(() => window.dispatchEvent(new Event("mc-open-shared")));
  await page.locator('[data-act="viaje-nuevo"]').click(); await page.waitForTimeout(600);
  await page.locator('[data-vj="desde"]').click();
  const cal = page.getByTestId("mc-cal"), dias = cal.locator(".mc-cal-days"), titulo = cal.locator(".mc-cal-title");
  await dias.evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(500);
  const antes = await cal.boundingBox(), mes = await titulo.textContent();
  expect(await dias.locator("> *").count(), "septiembre de 2026 cabe en cinco semanas").toBeLessThanOrEqual(35);
  await dedo(page, { x0: 80, y0: (await dias.boundingBox()).y + 66, eje: "x", puntero: true, mira: '[data-testid="mc-cal"] .mc-cal-title', ...RAPIDO });
  await expect(titulo).not.toHaveText(mes);
  expect(await dias.locator("> *").count(), "agosto de 2026 necesita seis").toBeGreaterThan(35);
  expect((await cal.boundingBox()).height).toBeCloseTo(antes.height, 0);
});
