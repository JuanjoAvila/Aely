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
  await nubeFalsa(c, nube); const p = await c.newPage();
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

for (const modo of ["abierta", "recarga", "cerrada"])
  test("lo hecho sin sesión sigue al entrar, una vez, aquí, en la nube y en otro móvil: app " + modo, async ({ page, context, browser }) => {
    const { nube, uno } = await conGastos(page, context, [["Importe", 12], ["Borrado", 20], ["Nombre", 30], ["Fecha", 40], ["Quieto", 50]]);
    await cierraDesdeFuera(page, nube, modo === "cerrada");
    if (modo === "recarga") await recarga(page);
    await apunta(page, 7);
    nube.tablas.expenses.push(fila(uno, 0, "Aviso", 9, { source: "macrodroid" })); // el aviso lo apunta el servidor con el token del móvil
    await subeLimite(page);
    await corrige(page, "Importe", { importe: 15 });
    await corrige(page, "Fecha", { aDia: D1 });
    await renombra(page, "Nombre", "Rebautizado");
    await borra(page, "Borrado");
    await page.waitForTimeout(1500);
    const aqui = await estado(page), aMano = manual(aqui);
    expect(aMano.length, JSON.stringify(aqui)).toBe(1);
    if (modo === "recarga") await recarga(page);
    nube.cerrada = false;
    await entrar(page, UNO); await alFrente(page);
    const quiere = { limite: aqui.limite, gastos: ["Aviso:9", "Fecha:40@" + D1, "Importe:15", "Quieto:50", "Rebautizado:30", ...aMano].sort() };
    expect.soft(await estado(page), "este móvil").toEqual(quiere);
    expect.soft(enNube(nube, uno), "la nube").toEqual(quiere);
    await recarga(page);
    expect.soft(await estado(page), "este móvil, recargado").toEqual(quiere);
    expect.soft(await estado(await otroMovil(browser, nube)), "otro móvil").toEqual(quiere);
  });

for (const ultimo of ["este", "el otro"])
  test("otro aparato toca lo mismo mientras tanto y el último en corregir es " + ultimo, async ({ page, context, browser }) => {
    const { nube, uno } = await conGastos(page, context, [["Importe", 12], ["Mismo", 70], ["MismaFecha", 71], ["DeOtro", 60], ["OtroBorra", 20], ["YoBorro", 21], ["ElBorra", 22], ["Quieto", 50]]);
    const otro = await otroMovil(browser, nube);
    await cierraDesdeFuera(page, nube, false);
    const aqui = async () => {
      await apunta(page, 7); await corrige(page, "Importe", { importe: 15 });
      await corrige(page, "Mismo", { importe: 75 }); await corrige(page, "MismaFecha", { aDia: D1 });
      await borra(page, "YoBorro"); await corrige(page, "ElBorra", { importe: 24 });
    };
    const alli = async () => {
      await apunta(otro, 8); await corrige(otro, "DeOtro", { importe: 65 }); await borra(otro, "OtroBorra");
      await corrige(otro, "Mismo", { importe: 78 }); await corrige(otro, "MismaFecha", { aDia: D2 });
      await corrige(otro, "YoBorro", { importe: 23 }); await borra(otro, "ElBorra");
      await otro.waitForTimeout(2000);
    };
    if (ultimo === "este") { await alli(); await page.waitForTimeout(6000); await aqui(); } else { await aqui(); await page.waitForTimeout(6000); await alli(); }
    nube.cerrada = false;
    await entrar(page, UNO); await alFrente(page); await alFrente(otro); await alFrente(page);
    const mio = ultimo === "este";
    const mira = async (l, donde) => {
      const g = l.gastos, de = (n) => g.filter((x) => x.startsWith(n + ":"));
      expect.soft(de("Mismo"), donde + ": el importe corregido en los dos, una vez y el último").toEqual(["Mismo:" + (mio ? 75 : 78)]);
      expect.soft(de("MismaFecha"), donde + ": y la fecha").toEqual(["MismaFecha:71@" + (mio ? D1 : D2)]);
      expect.soft(de("Importe"), donde).toEqual(["Importe:15"]); expect.soft(de("DeOtro"), donde).toEqual(["DeOtro:65"]);
      expect.soft(de("Quieto"), donde).toEqual(["Quieto:50"]); expect.soft(de("OtroBorra"), donde).toEqual([]);
      expect.soft(manual(l).map((x) => x.split(":").pop()).sort(), donde + ": lo apuntado en cada uno").toEqual(["7", "8"]);
      // Uno borra y el otro corrige: gane quien gane, nunca dos.
      expect.soft(de("YoBorro").length < 2 && de("ElBorra").length < 2, donde + ": " + g.join()).toBe(true);
    };
    const a = await estado(page), n = enNube(nube, uno), b = await estado(otro);
    await mira(a, "este móvil"); await mira(n, "la nube"); await mira(b, "el otro");
    expect.soft(a.gastos, "los tres dicen lo mismo").toEqual(n.gastos); expect.soft(b.gastos).toEqual(n.gastos);
    await recarga(page); await recarga(otro);
    expect.soft((await estado(page)).gastos, "y recargados también").toEqual(enNube(nube, uno).gastos);
    expect.soft((await estado(otro)).gastos).toEqual(enNube(nube, uno).gastos);
  });

for (const como of ["la sesión caída", "sin cobertura"])
  test("con lo corregido sin subir (" + como + ") entra OTRA cuenta: ni lo ve ni se lo lleva, y la primera lo recupera", async ({ page, context }) => {
    const { nube, uno } = await conGastos(page, context, [["Importe", 12], ["Borrado", 20], ["Quieto", 50]]);
    const corta = (r) => (/PATCH|POST|DELETE/.test(r.request().method()) ? r.abort() : r.fallback()), que = /rest\/v1\/(app_state|expenses)/;
    if (como === "sin cobertura") await context.route(que, corta); else await cierraDesdeFuera(page, nube, false);
    await apunta(page, 7);
    const nombre = manual(await estado(page))[0].split(":")[0];
    await corrige(page, nombre, { importe: 9 }); // la fila que la nube no ha visto nunca: nada le impide acabar en otra cuenta
    await corrige(page, "Importe", { importe: 15 }); await borra(page, "Borrado");
    await page.waitForTimeout(1000);
    if (como === "sin cobertura") { await salir(page); await context.unroute(que, corta); }
    nube.cerrada = false;
    await entrar(page, DOS); await alFrente(page);
    expect.soft((await estado(page)).gastos, "la otra cuenta no ve nada").toEqual([]);
    expect.soft(enNube(nube, ID2).gastos, "ni lo tiene en su nube").toEqual([]);
    if (await page.locator(".v4-ob-skip").count()) await empieza(page);
    await cierraAvisos(page); await pestana(page, "gastos"); await alFrente(page);
    expect.soft(enNube(nube, ID2).gastos, "tampoco al pasar por Gastos").toEqual([]);
    await salir(page); await entrar(page, UNO); await alFrente(page);
    const quiere = ["Importe:15", "Quieto:50", nombre + ":9"].sort();
    expect.soft((await estado(page)).gastos, "la primera, al volver").toEqual(quiere);
    expect.soft(enNube(nube, uno).gastos, "y su nube").toEqual(quiere);
    expect.soft(enNube(nube, ID2).gastos).toEqual([]);
  });
