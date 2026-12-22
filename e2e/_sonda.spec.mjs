/* LA SESIÓN SE CIERRA DESDE FUERA (22/12/2026). Al cambiar la contraseña en otro aparato, Supabase echa a
 * los demás y el móvil se queda sin sesión sin que nadie toque nada. Aquí se apunta, se corrige y se borra
 * con la sesión cerrada, y al volver a entrar tiene que seguir todo, una sola vez, en el móvil, en la nube
 * y en otro móvil de la misma cuenta. */
import { test, expect } from "@playwright/test";
import { nubeFalsa } from "./helpers/nube-falsa.mjs";
import { gastosAbreGasto, padTeclea } from "./fixtures.mjs";
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
test.describe.configure({ mode: "parallel", timeout: 180_000 });

const CLAVE = "una-clave-de-prueba-larga", UNO = "uno@example.invalid", DOS = "dos@example.invalid";
const ID2 = "00000000-0000-4000-8000-0000000000e2";
const raiz = (page) => page.locator(".page-scroll-host");
const pestana = (page, tour) => page.locator('.botnav-tab[data-tour="' + tour + '"]').click();
const idDe = (nube, mail) => nube.usuarios.get(mail).id;
const dia = (d) => String(d).slice(8, 10);
// Cada gasto en una línea: los que cambian de fecha llevan el día detrás, para verlo también.
const linea = (n, x, d) => n + ":" + Number(x) + (/Fecha/.test(n) ? "@" + dia(d) : "");
const estado = async (page) => { const s = await page.evaluate(() => { const x = mcLoadRaw(mcStateKey()) || {}, del = expenseDeletedSet(x);
  return { limite: x.budget, gastos: (x.expenses || []).filter((e) => !expenseIsTombstoned(e, del)).map((e) => [e.merchant, e.amount, e.date]) }; });
  return { limite: s.limite, gastos: s.gastos.map((g) => linea(...g)).sort() }; };
const enNube = (nube, id) => ({ limite: ((nube.tablas.app_state || []).find((r) => r.user_id === id) || { data: {} }).data.budget,
  gastos: (nube.tablas.expenses || []).filter((r) => r.user_id === id).map((r) => linea(r.comercio, r.importe, r.fecha)).sort() });

async function lista(page) { await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 }); }
async function recarga(page) { await page.waitForTimeout(800); await page.reload(); await lista(page); await page.waitForTimeout(3500); }
async function cierraAvisos(page) {
  await page.getByRole("button", { name: /^(Entendido|Got it|D'acord)$/i }).first().click({ timeout: 1500 }).catch(() => {});
  if (await page.locator(".wn-panel .bk-x").count()) await page.locator(".wn-panel .bk-x").click(); // las novedades, al entrar en un móvil nuevo
}
async function empieza(page) {
  await page.locator(".v4-ob-skip").click();
  await page.locator(".tour-btns button").first().click({ timeout: 10_000 });
  await expect(page.locator(".tour-wrap")).toHaveCount(0);
}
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
const sesiones = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => /auth-token$/.test(k)).length);
async function entrar(page, mail) {
  const bienvenida = page.locator(".v4-ob-link");
  if (await bienvenida.count()) await bienvenida.nth(0).click();
  else { await cierraAvisos(page); await pestana(page, "inicio"); await raiz(page).locator(".v4-avatar").first().click(); await page.locator('[data-act="perfil-entrar"]').click(); }
  await page.locator('input[type="email"]').fill(mail);
  await page.locator('input[type="password"]').fill(CLAVE);
  await page.locator('input[type="password"] ~ button').first().click();
  await expect.poll(() => sesiones(page)).toBe(1);
  await page.waitForTimeout(4500); // la mezcla con la nube va después de entrar
}
// La sesión caduca con la app abierta (vuelta a primer plano) o con la app cerrada (al abrirla otra vez).
async function cierraDesdeFuera(page, nube, conLaAppCerrada) {
  nube.cerrada = true;
  await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /auth-token$/.test(x)), s = JSON.parse(localStorage.getItem(k));
    s.expires_at = Math.floor(Date.now() / 1000) - 60; localStorage.setItem(k, JSON.stringify(s)); });
  if (conLaAppCerrada) { await page.reload(); await lista(page); }
  else await page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange", { bubbles: true })); });
  await expect.poll(() => sesiones(page), { timeout: 15_000 }).toBe(0);
  await page.waitForTimeout(1500);
}
async function apunta(page, n) {
  await cierraAvisos(page);
  await page.locator(".botnav-fab").click();
  for (const k of String(n)) await page.locator('.v4-exp-sheet .v4-keys button[aria-label="' + k + '"]').click();
  await page.locator(".v4-exp-sheet button").last().click();
  await expect(page.locator(".v4-exp-sheet")).toHaveCount(0);
}
const G = (n) => "00000000-0000-4000-8000-00000000a0" + String(n).padStart(2, "0");
const fila = (uid, n, comercio, importe, mas) => Object.assign({ id: G(n), user_id: uid, fecha: new Date(Date.now() - n * 1000).toISOString(), importe, comercio, cat: "salud", source: "manual", no_card: false, created_at: new Date().toISOString() }, mas);
const hoja = (page) => page.locator(".v4-exp-sheet");

const MOVIL = { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, serviceWorkers: "block", locale: "es-ES" };
// TEMPORAL: trazas metidas al servir la página, sin tocar el código.
async function trazas(c) { await c.route((u) => u.hostname === "127.0.0.1" && (u.pathname === "/" || u.pathname === "/index.html"), async (route) => {
  const r = await route.fetch(); let h = await r.text(); let n = 0;
  const mete = (re, tras) => { h = h.replace(re, (m) => { n++; return m + tras; }); };
  mete(/const syncCloudExpenses=function\(\)\{/, "console.log('SONDA sync vuelo='+!!wP.current+' '+(wOwner.current&&Date.now()-wOwner.current.startedAt)+' conf='+!!obConfirmedMerge(stateRef.current,null,sessionRef.current&&sessionRef.current.user&&sessionRef.current.user.id));");
  mete(/cloud\.peekStateRevision\(\)\.then\(function\(rev\)\{/, "console.log('SONDA rev '+rev+' conocida '+conocida+' ref '+cloudUpdatedAtRef.current+' puerta '+puerta());");
  mete(/const read=cloudReadRef\.current;(?=\s*if\(!read)/g, "console.log('SONDA onVis '+!!read+' '+(read&&read.ready)+' pull='+!!cloudPullRef.current);");
  console.log("TRAZAS", n); await route.fulfill({ response: r, body: h }); }); }
const alFrente = async (page) => { await page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange", { bubbles: true })); }); await page.waitForTimeout(3000); };
const D1 = "03", D2 = "05"; // dos días del mes en curso a los que se mueve un gasto
// Se corrige con la ficha de verdad: el teclado añade detrás de la cifra que hay, así que primero se borra.
async function corrige(page, nombre, { importe, aDia }) {
  await cierraAvisos(page); await pestana(page, "gastos");
  await gastosAbreGasto(page, nombre);
  if (importe != null) {
    await hoja(page).locator(".v4-ficha-amount").click();
    for (let n = 0; n < 5; n++) await hoja(page).locator(".v4-keys button").nth(11).click();
    await padTeclea(hoja(page), String(importe)); await page.waitForTimeout(400);
  }
  if (aDia) { await hoja(page).getByTestId("exp-date").click(); await page.locator(".mc-cal-day").getByText(String(Number(aDia)), { exact: true }).click(); await page.waitForTimeout(400); }
  await hoja(page).locator(".v4-ficha-done").click(); await expect(hoja(page)).toHaveCount(0);
}
async function renombra(page, nombre, nuevo) {
  await pestana(page, "gastos"); await gastosAbreGasto(page, nombre);
  await hoja(page).locator(".v4-ficha-concept").fill(nuevo); await hoja(page).locator(".v4-ficha-concept").press("Enter");
  await hoja(page).locator(".v4-ficha-done").click(); await expect(hoja(page)).toHaveCount(0);
}
async function borra(page, nombre) {
  await pestana(page, "gastos"); await gastosAbreGasto(page, nombre);
  await hoja(page).locator(".v4-ficha-del").click(); await page.locator(".askback .btn-primary").click(); await expect(hoja(page)).toHaveCount(0);
}
async function subeLimite(page) {
  await cierraAvisos(page); await pestana(page, "inicio");
  const cta = raiz(page).locator(".btn.cta"), aro = raiz(page).locator(".v42-cycle").first();
  await expect(cta.or(aro).first()).toBeVisible();
  if (await cta.count()) await cta.first().click(); else await aro.click();
  await page.locator(".v4-budget-sheet button[aria-label='+']").click();
  await page.locator(".v4-budget-sheet .v4-cta").click();
  await expect(page.locator(".v4-budget-sheet")).toHaveCount(0);
}
async function salir(page) { // Perfil → Ajustes → Tu cuenta → Cerrar sesión, como en otra-cuenta
  await cierraAvisos(page); await pestana(page, "inicio"); await raiz(page).locator(".v4-avatar").first().click();
  await page.getByRole("button", { name: /Ajustes/ }).first().click();
  const cuenta = page.locator("button.set-row:visible", { hasText: "Tu cuenta" }).last();
  if (!await cuenta.evaluate((b) => b.nextElementSibling.classList.contains("open"))) await cuenta.click();
  await page.locator("button:visible", { hasText: "Cerrar sesión" }).last().click();
  await page.locator(".tabsheet button", { hasText: "Cerrar sesión" }).click();
  await expect.poll(() => sesiones(page)).toBe(0);
  await page.waitForTimeout(1500);
}
async function otroMovil(browser, nube) {
  const c = await browser.newContext(Object.assign({ baseURL: test.info().project.use.baseURL }, MOVIL));
  await nubeFalsa(c, nube); await trazas(c); const p = await c.newPage();
  await p.goto("/"); await lista(p); await entrar(p, UNO);
  return p;
}
async function conGastos(page, context, filas) {
  const nube = await nubeFalsa(context);
  nube.usuarios.set(DOS, { id: ID2, email: DOS, clave: CLAVE });
  await alta(page, UNO); const uno = idDe(nube, UNO);
  await expect.poll(() => (nube.tablas.app_state || []).length).toBe(1);
  nube.tablas.expenses = filas.map(([nombre, importe], i) => fila(uno, i + 1, nombre, importe));
  await recarga(page);
  await expect.poll(async () => (await estado(page)).gastos.length, { timeout: 20_000 }).toBe(filas.length);
  return { nube, uno };
}
const manual = (l) => l.gastos.filter((g) => !/^(Importe|Borrado|Nombre|Rebautizado|Fecha|Quieto|Aviso|Mismo|MismaFecha|DeOtro|OtroBorra|YoBorro|El)/.test(g));

test("sonda", async ({ page, context, browser }) => {
  const { nube, uno } = await conGastos(page, context, [["Importe", 12], ["Quieto", 50]]);
  const otro = await otroMovil(browser, nube); await cierraAvisos(otro);
  const log = [], t0 = Date.now();
  otro.on("request", (r) => { if (/supabase/.test(r.url())) log.push((Date.now() - t0) + " " + r.method() + " " + r.url().split("/v1/")[1].slice(0, 60)); });
  otro.on("console", (m) => { if (/SONDA/.test(m.text())) log.push((Date.now() - t0) + " " + m.text()); });
  await corrige(page, "Importe", { importe: 15 }); await page.waitForTimeout(3000);
  log.push("FRENTE 1"); await alFrente(otro); log.push(JSON.stringify((await estado(otro)).gastos)); await otro.waitForTimeout(4000);
  log.push("FRENTE 2"); await alFrente(otro); log.push(JSON.stringify((await estado(otro)).gastos), JSON.stringify(enNube(nube, uno).gastos));
  console.log(log.join("\n"));
});
