/* OTRA CUENTA EN EL MISMO MÓVIL (13/12/2026). Salir con el botón de Ajustes y entrar con otra cuenta
 * enseñaba en la segunda el dinero de la primera, también tras recargar. Aquí se recorre con los botones
 * de verdad y una nube simulada por red: nada de una cuenta se ve ni sube en otra, y lo que la primera
 * no llegó a subir la espera para cuando vuelva. */
import { test, expect } from "@playwright/test";
import { nubeFalsa } from "./helpers/nube-falsa.mjs";
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
test.describe.configure({ timeout: 120_000 });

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
  await page.locator(".v4-ob-link").nth(1).click();
  await page.locator('input[type="email"]').fill(mail);
  await page.locator('input[type="password"]').fill(CLAVE);
  await page.getByTestId("auth-accept").locator("input").check();
  await page.getByRole("button", { name: /^(Crear cuenta|Create account|Crea un compte)$/ }).click();
  await expect(page.getByTestId("auth-title")).toHaveCount(0);
  await empieza(page);
}
async function empieza(page) {
  await page.locator(".v4-ob-skip").click();
  await page.locator(".tour-btns button").first().click({ timeout: 10_000 });
  await expect(page.locator(".tour-wrap")).toHaveCount(0);
}
async function perfil(page) {
  await cierraAvisos(page); await pestana(page, "inicio");
  await raiz(page).locator(".v4-avatar").first().click();
}
const sesiones = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => /auth-token$/.test(k)).length);
async function salir(page) { // Perfil → Ajustes → Tu cuenta → Cerrar sesión, y confirmar
  await perfil(page);
  await page.getByRole("button", { name: /Ajustes/ }).first().click();
  await page.locator("button:visible", { hasText: "Tu cuenta" }).last().click();
  await page.locator("button:visible", { hasText: "Cerrar sesión" }).last().click();
  await page.locator(".tabsheet button", { hasText: "Cerrar sesión" }).click();
  await expect.poll(() => sesiones(page)).toBe(0);
  await page.waitForTimeout(1500); // Ajustes se cierra con un Atrás del historial
}
async function entrar(page, mail) {
  const bienvenida = page.locator(".v4-ob-link");
  if (await bienvenida.count()) await bienvenida.nth(0).click();
  else { await perfil(page); await page.locator('[data-act="perfil-entrar"]').click(); }
  await page.locator('input[type="email"]').fill(mail);
  await page.locator('input[type="password"]').fill(CLAVE);
  await page.locator('input[type="password"] ~ button').first().click();
  await expect.poll(() => sesiones(page)).toBe(1);
  await page.waitForTimeout(4500); // la mezcla con la nube va después de entrar
}
async function efectivo(page, n) {
  await cierraAvisos(page);
  await pestana(page, "cartera");
  const ya = raiz(page).locator("[data-account-id]").first(); // con efectivo ya creado, entra más dinero por su ficha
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
async function apunta(page, n) { // un gasto por el teclado de la app
  await cierraAvisos(page);
  await page.locator(".botnav-fab").click();
  for (const k of String(n)) await page.locator('.v4-exp-sheet .v4-keys button[aria-label="' + k + '"]').click();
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

for (const filaDos of [false, true]) for (const recargas of [false, true])
  test("la cuenta 2 " + (filaDos ? "con" : "sin") + " fila en la nube no ve ni sube lo de la 1" + (recargas ? ", recargando en cada paso" : ""), async ({ page, context }) => {
    const nube = await conUno(page, context, filaDos), suyas = filaDos ? ["efectivo:25"] : [];
    await salir(page); if (recargas) await recarga(page);
    await entrar(page, DOS); if (recargas) await recarga(page);
    await limpiaParaDos(page, nube, suyas);
    await page.waitForTimeout(4000); await recarga(page);
    await limpiaParaDos(page, nube, suyas);
    if (await page.locator(".v4-ob-skip").count()) await empieza(page);
    await cierraAvisos(page); await pestana(page, "cartera");
    await expect(raiz(page)).not.toContainText("80,00");
    // Y la 1, al volver, encuentra lo suyo y nada de la 2.
    await salir(page); if (recargas) await recarga(page);
    await entrar(page, UNO); if (recargas) await recarga(page);
    const l = await local(page);
    expect(l.cuentas).toEqual(["efectivo:80"]); expect(importes(l)).toEqual([12]);
    expect(enNube(nube, idDe(nube, UNO))).toEqual(["efectivo:80"]);
    expect(enNube(nube, ID2) || []).toEqual(suyas);
  });

for (const otra of [true, false]) test("lo que la 1 no llegó a subir la espera: sale sin cobertura, " + (otra ? "entra la 2 " : "") + "y vuelve", async ({ page, context }) => {
  const nube = await conUno(page, context, false), conRed = await sinSubir(context);
  await efectivo(page, 50); await apunta(page, 7);
  const antes = (await expect.poll(async () => (await local(page)).gastos.length).toBe(2), (await local(page)).cuentas);
  expect(antes).not.toEqual(["efectivo:80"]);
  await salir(page); await conRed();
  if (otra) { await entrar(page, DOS); await limpiaParaDos(page, nube, []); await recarga(page);
    if (await page.locator(".v4-ob-skip").count()) await empieza(page); await efectivo(page, 5);
    await expect.poll(() => enNube(nube, ID2)).toEqual(["efectivo:5"]); await salir(page); }
  await entrar(page, UNO);
  const l = await local(page);
  console.log("uno:", JSON.stringify({ l, antes, n1: enNube(nube, idDe(nube, UNO)) }));
  expect(l.cuentas).toEqual(antes); expect(importes(l).sort((a, b) => a - b)).toEqual([7, 12]);
  await expect.poll(() => enNube(nube, idDe(nube, UNO)), { timeout: 15_000 }).toEqual(antes);
  await expect.poll(() => gastosNube(nube, idDe(nube, UNO)).length, { timeout: 15_000 }).toBe(2);
  if (otra) expect(enNube(nube, ID2)).toEqual(["efectivo:5"]);
});

test("sin cobertura al entrar la 2 tampoco se ve lo de la 1, y al volver la red no pisa la nube de la 2", async ({ page, context }) => {
  const nube = await conUno(page, context, true);
  await salir(page);
  await context.route(/rest\/v1\//, (r) => r.abort());
  await entrar(page, DOS);
  const l = await local(page);
  expect(l.cuentas).toEqual([]); expect(importes(l)).toEqual([]);
  await context.unroute(/rest\/v1\//);
  await recarga(page); await page.waitForTimeout(3000);
  await limpiaParaDos(page, nube, ["efectivo:25"]);
});

test("una invitada que luego entra se lleva lo suyo", async ({ page, context }) => {
  const nube = await nubeFalsa(context);
  nube.usuarios.set(DOS, { id: ID2, email: DOS, clave: CLAVE });
  await page.goto("/"); await lista(page); await empieza(page); await efectivo(page, 30);
  await expect.poll(async () => (await local(page)).cuentas).toEqual(["efectivo:30"]);
  await entrar(page, DOS);
  expect((await local(page)).cuentas).toEqual(["efectivo:30"]);
  await expect.poll(() => enNube(nube, ID2)).toEqual(["efectivo:30"]);
});

test("las sesiones de bróker y el teléfono de la 1 no pasan a la 2", async ({ page, context }) => {
  await context.addInitScript(() => { window.__fuera = window.__fuera || [];
    const p = (n, extra) => Object.assign({ status: async () => ({ connected: false }) }, extra);
    window.MiCarteraTR = p("tr", { logout: async () => { window.__fuera.push("tr"); return { ok: true }; }, sync: async () => ({ ok: false }) }); });
  await conUno(page, context, false);
  await page.evaluate(() => { localStorage.setItem("mc_tr_phone", "+34600000000"); localStorage.setItem("_miExpired", "1"); localStorage.setItem("_miLoginAt", "1"); });
  await salir(page); await entrar(page, UNO);
  expect(await page.evaluate(() => [localStorage.getItem("mc_tr_phone"), window.__fuera]), "la misma cuenta conserva la suya").toEqual(["+34600000000", []]);
  await salir(page); await entrar(page, DOS);
  expect(await page.evaluate(() => [localStorage.getItem("mc_tr_phone"), localStorage.getItem("_miExpired"), localStorage.getItem("_miLoginAt"), window.__fuera])).toEqual([null, null, null, ["tr"]]);
});
