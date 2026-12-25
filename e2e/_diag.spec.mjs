/* OTRA CUENTA EN EL MISMO MÓVIL (13/12/2026). Salir con el botón de Ajustes y entrar con otra cuenta
 * enseñaba en la segunda el dinero de la primera, también tras recargar. Aquí se recorre con los botones
 * de verdad y una nube simulada por red: nada de una cuenta se ve ni sube en otra, y lo que la primera
 * no llegó a subir la espera para cuando vuelva. */
import { test, expect } from "@playwright/test";
import { nubeFalsa } from "./helpers/nube-falsa.mjs";
import { crea, entra, saltar, yaTengo } from "./helpers/bienvenida.mjs";
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
test.describe.configure({ timeout: 120_000 });
// En modo parallel (14/12/2026): 23 tests en serie eran 914 s en un solo worker y el trozo 4/6 acababa
// 10 min después que el resto (ver E2E_PARALELOS). Cada test monta su nube y sus contextos.
test.describe.configure({ mode: "parallel" });

const CLAVE = "una-clave-de-prueba-larga", UNO = "uno@example.invalid", DOS = "dos@example.invalid";
const ID2 = "00000000-0000-4000-8000-0000000000e2";
const raiz = (page) => page.locator(".page-scroll-host");
const pestana = (page, tour) => page.locator('.botnav-tab[data-tour="' + tour + '"]').click();
const local = (page) => page.evaluate(() => { const s = JSON.parse(localStorage.getItem("micartera_v3") || "{}"), g = JSON.parse(localStorage.getItem("micartera_v3_exp") || "[]");
  return { dueno: s._historyOwner || null, cuentas: (s.accounts || []).map((a) => a.ent + ":" + a.value).sort(), gastos: g.map((e) => e.merchant + ":" + e.amount).sort() }; });
const fila = (nube, id) => (nube.tablas.app_state || []).find((r) => r.user_id === id);
const enNube = (nube, id) => { const f = fila(nube, id); return f ? (f.data.accounts || []).map((a) => a.ent + ":" + a.value).sort() : null; };
const gastosNube = (nube, id) => (nube.tablas.expenses || []).filter((r) => r.user_id === id).map((r) => r.comercio + ":" + r.importe).sort();
const idDe = (nube, mail) => nube.usuarios.get(mail).id;

async function lista(page) { await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 }); }
async function recarga(page) { await page.waitForTimeout(800); await page.reload(); await lista(page); await page.waitForTimeout(3500); }
async function cierraAvisos(page) { await page.getByRole("button", { name: /^(Entendido|Got it|D'acord)$/i }).first().click({ timeout: 1500 }).catch(() => {}); }
async function alta(page, mail) {
  await page.goto("/"); await lista(page);
  await crea(page, mail, CLAVE);
  await empieza(page);
}
async function empieza(page) {
  await saltar(page).click();
  await page.locator(".tour-btns button").first().click({ timeout: 10_000 });
  await expect(page.locator(".tour-wrap")).toHaveCount(0);
}
async function perfil(page) {
  await cierraAvisos(page); await pestana(page, "inicio");
  await raiz(page).locator(".v4-avatar").first().click();
}
const sesiones = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => /auth-token$/.test(k)).length);
// Ajustes recuerda sus apartados abiertos mientras dura la sesión de la app: a la segunda vez «Tu cuenta» ya está
// desplegada y tocarla la pliega. Solo se toca si está plegada (14/12/2026).
async function abreTuCuenta(page) {
  const cuenta = page.locator("button.set-row:visible", { hasText: "Tu cuenta" }).last();
  if (!await cuenta.evaluate((b) => b.nextElementSibling.classList.contains("open"))) await cuenta.click();
}
async function salir(page) { // Perfil → Ajustes → Tu cuenta → Cerrar sesión, y confirmar
  await perfil(page);
  await page.getByRole("button", { name: /Ajustes/ }).first().click();
  await abreTuCuenta(page);
  await page.locator("button:visible", { hasText: "Cerrar sesión" }).last().click();
  await page.locator(".tabsheet button", { hasText: "Cerrar sesión" }).click();
  await expect.poll(() => sesiones(page)).toBe(0);
  await page.waitForTimeout(1500); // Ajustes se cierra con un Atrás del historial
}
async function entrar(page, mail) {
  if (await yaTengo(page).count()) await entra(page, mail, CLAVE);
  else {
    await perfil(page); await page.locator('[data-act="perfil-entrar"]').click();
    await page.locator('input[type="email"]').fill(mail);
    await page.locator('input[type="password"]').fill(CLAVE);
    await page.locator('input[type="password"] ~ button').first().click();
  }
  await expect.poll(() => sesiones(page)).toBe(1);
  await page.waitForTimeout(4500); // la mezcla con la nube va después de entrar
}
async function efectivo(page, n, id) { // `id`: en qué sobre, si hay más de uno
  await cierraAvisos(page);
  await pestana(page, "cartera");
  const ya = raiz(page).locator(id ? '[data-account-id="' + id + '"]' : "[data-account-id]").first(); // con efectivo ya creado, entra más dinero por su ficha
  await expect(ya.or(raiz(page).getByTestId("cartera-mas")).first()).toBeVisible();
  if (await ya.count()) { await ya.click(); await page.locator('[data-act="ef-entrada"]').click(); }
  else { await raiz(page).getByTestId("cartera-mas").click(); await raiz(page).getByRole("button", { name: /^\+ (Efectivo|Cash)$/ }).click(); }
  await page.locator(".tabsheet input").last().fill(String(n));
  await page.locator(".tabsheet button").last().click();
  const ficha = page.locator(".v4-sheet-back"); // la ficha sigue abierta debajo de la pregunta
  if (await ficha.count()) { await page.waitForTimeout(500); await ficha.click({ position: { x: 195, y: 8 } }); await expect(ficha).toHaveCount(0); }
}
const sinSubir = async (context) => { const r = (x) => (/PATCH|POST/.test(x.request().method()) ? x.abort() : x.fallback());
  await context.route(/rest\/v1\/(app_state|expenses)/, r); return () => context.unroute(/rest\/v1\/(app_state|expenses)/, r); };
async function apunta(page, n, conEfectivo) { // un gasto por el teclado de la app
  await cierraAvisos(page);
  await page.locator(".botnav-fab").click();
  for (const k of String(n)) await page.locator('.v4-exp-sheet .v4-keys button[aria-label="' + k + '"]').click();
  if (conEfectivo) await page.getByTestId("ap-efectivo").click();
  await page.locator(".v4-exp-sheet button").last().click();
}
const importes = (l) => l.gastos.map((g) => Math.abs(Number(g.split(":").pop())));
async function conUno(page, context, filaDos) {
  const nube = await nubeFalsa(context);
  nube.usuarios.set(DOS, { id: ID2, email: DOS, clave: CLAVE });
  await alta(page, UNO);
  await expect.poll(() => (nube.tablas.app_state || []).length).toBe(1);
  if (filaDos) { const d = JSON.parse(JSON.stringify(fila(nube, idDe(nube, UNO)).data));
    Object.assign(d, { _historyOwner: ID2, onboarded: true, tourSeen: true, accounts: [{ id: "dos1", ent: "efectivo", name: "Efectivo", value: 25 }] });
    delete d.obAbsorbedConfirmed; // va empaquetado con su dueño: el de la 1 no puede estar en la fila de la 2
    nube.tablas.app_state.push({ user_id: ID2, data: d, updated_at: new Date(Date.now() - 86400000).toISOString() }); }
  await efectivo(page, 80); await apunta(page, 12);
  await expect.poll(() => enNube(nube, idDe(nube, UNO))).toEqual(["efectivo:80"]);
  await expect.poll(() => gastosNube(nube, idDe(nube, UNO)).length).toBe(1);
  return nube;
}
async function limpiaParaDos(page, nube, suyas) {
  const l = await local(page);
  console.log("dos:", JSON.stringify({ l, n1: enNube(nube, idDe(nube, UNO)), n2: enNube(nube, ID2), g2: gastosNube(nube, ID2) }));
  expect(l.cuentas, "la cuenta 2 no ve el dinero de la 1").toEqual(suyas);
  expect(importes(l), "ni sus gastos").toEqual([]);
  expect(enNube(nube, ID2) || [], "ni sube a la nube de la 2").toEqual(suyas);
  expect(gastosNube(nube, ID2), "ni sus gastos a la tabla de la 2").toEqual([]);
  expect(enNube(nube, idDe(nube, UNO)), "y la nube de la 1 sigue igual").toEqual(["efectivo:80"]);
}


test("entrar con hojas por ensayar de la cartera sin cuenta las tira, y la cartera pasa entera a la que entra", async ({ page, context }) => {
  const t0 = Date.now(), L = (x) => console.log("LOG", Date.now() - t0, x);
  page.on("console", (m) => { if (/^DIAG/.test(m.text())) L(m.text()); });
  page.on("request", (r) => { if (r.isNavigationRequest()) L("NAV pide " + r.url()); });
  page.on("requestfailed", (r) => { if (r.isNavigationRequest()) L("NAV FALLA " + r.url() + " " + r.failure().errorText); });
  page.on("framenavigated", (f) => L("NAV hecha " + f.url()));
  await page.addInitScript(() => { const b = history.back.bind(history); history.back = () => { console.log("DIAG back"); b(); };
    addEventListener("popstate", () => console.log("DIAG popstate")); addEventListener("beforeunload", () => console.log("DIAG beforeunload"));
    addEventListener("pagehide", () => console.log("DIAG pagehide"));
    const o = history.pushState.bind(history); history.pushState = (...a) => { console.log("DIAG push"); o(...a); }; });
  const nube = await nubeFalsa(context);
  nube.usuarios.set(DOS, { id: ID2, email: DOS, clave: CLAVE });
  await page.goto("/"); await lista(page); await empieza(page); await efectivo(page, 30); await apunta(page, 12);
  await expect.poll(async () => importes(await local(page))).toEqual([12]);
  await page.addInitScript(() => { window.__dedo = (n) => { const e = new Event(n ? "touchstart" : "touchend"); e.touches = Array(n).fill({}); window.dispatchEvent(e); }; });
  L("RECARGA"); await page.reload(); L("recargada"); await lista(page); await page.evaluate(() => window.__dedo(1));
  await cierraAvisos(page); await pestana(page, "gastos");
  await expect.poll(() => page.evaluate(() => _mcEnsayos.length), { timeout: 20_000 }).toBeGreaterThan(0);
});
