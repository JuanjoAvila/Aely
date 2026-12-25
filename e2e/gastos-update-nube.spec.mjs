/* CAMBIAR EL IMPORTE O EL DÍA DE UN GASTO NO PUEDE DEJARLO SIN EXISTIR EN LA NUBE (25/12/2026).
 * Se escribía en dos pasos, borrar la fila y volver a darla de alta: un móvil recién instalado que leyera
 * entre medias no veía el gasto, y si el alta fallaba seguía sin verlo.
 * Aquí cada escritura sobre expenses se RETIENE antes de aplicarse y se mira la nube; luego se deja pasar y
 * se mira otra vez cuando ya está aplicada (la respuesta a la app llega después). Lo que vería un móvil
 * recién instalado se calcula con las mismas funciones de la app (la fila, salvo que su lápida la tape). */
import { test, expect } from "@playwright/test";
import { nubeFalsa } from "./helpers/nube-falsa.mjs";
import { UNO, pestana, idDe, lista, recarga, cierraAvisos, alta, entrar } from "./helpers/sesion.mjs";
import { gastosAbreGasto, padTeclea } from "./fixtures.mjs";
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, serviceWorkers: "block", locale: "es-ES" });
test.describe.configure({ timeout: 180_000 });

export const G = (n) => "00000000-0000-4000-8000-00000000b0" + String(n).padStart(2, "0");
const fila = (uid, n, comercio, importe, mas) => Object.assign({ id: G(n), user_id: uid, fecha: new Date(Date.now() - n * 60000).toISOString(), importe, comercio, cat: "salud", source: "manual", no_card: false, created_at: new Date(Date.now() - 3600000).toISOString() }, mas);
const hoja = (page) => page.locator(".v4-exp-sheet");

export async function conGastos(page, context, filas) {
  const nube = await nubeFalsa(context);
  // La nube real dice su hora en cada respuesta. Sin ella la corrección se escribe como antes, en dos pasos, a propósito.
  nube.conHora = true;
  await alta(page, UNO); const uno = idDe(nube, UNO);
  await expect.poll(() => (nube.tablas.app_state || []).length).toBe(1);
  nube.tablas.expenses = filas.map(([nombre, importe, mas], i) => fila(uno, i + 1, nombre, importe, mas));
  await recarga(page);
  await expect.poll(() => page.evaluate(() => ((mcLoadRaw(mcStateKey()) || {}).expenses || []).length), { timeout: 20_000 }).toBe(filas.length);
  return { nube, uno };
}
export async function corrige(page, nombre, { importe, aDia }) {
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
export const copia = (nube, uid) => ({ filas: JSON.parse(JSON.stringify(nube.tablas.expenses || [])), st: JSON.parse(JSON.stringify(((nube.tablas.app_state || []).find((r) => r.user_id === uid) || {}).data || {})), uid });
// Lo que ve un móvil recién instalado de cada gasto vigilado: cuántas veces y con qué valor.
export const visto = (page, c, ids) => page.evaluate(({ filas, st, uid, ids }) => {
  const del = expenseDeletedSet(st || {});
  return ids.map((id) => filas.filter((r) => r.user_id === uid && r.id === id).map(expenseFromRow).filter((e) => !expenseIsTombstoned(e, del)).map((e) => e.amount + "@" + String(e.date).slice(0, 10)));
}, Object.assign({ ids }, c));
export async function mira(page, fotos, ids) {
  const out = [];
  for (const f of fotos) out.push({ paso: f.paso, ve: await visto(page, f.c, ids) });
  return out;
}

// Cada escritura de expenses deja foto justo antes de aplicarse. "despues" se toma en la siguiente foto
// estable (antes de la escritura siguiente o al final), cuando la anterior ya está aplicada.
export async function retiene(context, nube, uid, fotos, antes) {
  await context.route(/rest\/v1\/expenses/, async (route) => {
    const req = route.request(), m = req.method();
    if (m === "GET" || m === "OPTIONS" || m === "HEAD") return route.fallback();
    fotos.push({ paso: "antes " + m, c: copia(nube, uid) });
    const que = antes ? await antes(req, m) : "pasa";
    if (que === "falla") { fotos.push({ paso: "falla sin aplicar " + m, c: copia(nube, uid) }); return route.abort("connectionreset"); }
    await route.fallback();
    if (que === "pierde") return route.abort("connectionreset");
  });
}

test("un móvil recién instalado que lee en cada punto intermedio ve el gasto una vez, viejo o nuevo", async ({ page, context }) => {
  const { nube, uno } = await conGastos(page, context, [["Panaderia", 10], ["Quieto", 50]]);
  const fotos = [];
  await retiene(context, nube, uno, fotos);
  await corrige(page, "Panaderia", { importe: 12 });
  await expect.poll(() => (nube.tablas.expenses || []).filter((r) => r.id === G(1)).map((r) => Number(r.importe)), { timeout: 20_000 }).toEqual([12]);
  await page.waitForTimeout(3000);
  fotos.push({ paso: "fin", c: copia(nube, uno) });
  const vistas = await mira(page, fotos, [G(1)]);
  console.log("FOTOS " + JSON.stringify(vistas));
  expect(vistas.length).toBeGreaterThanOrEqual(2);
  for (const v of vistas) expect.soft(v.ve[0].length, v.paso + " " + JSON.stringify(v.ve)).toBe(1);
});

const MOVIL = { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, serviceWorkers: "block", locale: "es-ES" };
async function otroMovil(browser, nube) {
  const c = await browser.newContext(Object.assign({ baseURL: test.info().project.use.baseURL }, MOVIL));
  await nubeFalsa(c, nube); const p = await c.newPage();
  await p.goto("/"); await lista(p); await entrar(p, UNO);
  return p;
}
async function cifras(page) {
  const r = {};
  for (const p of ["inicio", "gastos"]) {
    await cierraAvisos(page); await pestana(page, p); await page.waitForTimeout(1500);
    r[p] = await page.locator('[data-pag="' + (p === "inicio" ? "dash" : p) + '"]').evaluate((v) => [...v.querySelectorAll("*")].filter((x) => !x.children.length && x.getClientRects().length)
      .map((x) => x.textContent.trim()).filter((x) => /€/.test(x)));
  }
  return r;
}
const alFrente = async (page) => { await page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange", { bubbles: true })); }); await page.waitForTimeout(3000); };

test("cambiar el día: en cada punto intermedio el gasto está una vez", async ({ page, context }) => {
  const { nube, uno } = await conGastos(page, context, [["Panaderia", 10], ["Quieto", 50]]);
  const fotos = [];
  await retiene(context, nube, uno, fotos);
  const dia = ["03", "05", "07"].find((d) => Number(d) !== new Date().getDate());
  await corrige(page, "Panaderia", { aDia: dia });
  await expect.poll(() => (nube.tablas.expenses || []).filter((r) => r.id === G(1)).map((r) => String(r.fecha).slice(8, 10)), { timeout: 20_000 }).toEqual([dia]);
  await page.waitForTimeout(3000);
  fotos.push({ paso: "fin", c: copia(nube, uno) });
  const vistas = await mira(page, fotos, [G(1)]);
  console.log("FOTOS DIA " + JSON.stringify(vistas));
  expect(vistas.some((v) => /PATCH/.test(v.paso))).toBe(true);
  for (const v of vistas) expect.soft(v.ve[0].length, v.paso + " " + JSON.stringify(v.ve)).toBe(1);
});

test("regla 8: de 10 a 12, los dos móviles acaban con el mismo saldo y el mismo gastado del mes", async ({ page, context, browser }) => {
  const { nube } = await conGastos(page, context, [["Panaderia", 10], ["Quieto", 50]]);
  const otro = await otroMovil(browser, nube);
  const antes = await cifras(otro);
  await corrige(page, "Panaderia", { importe: 12 });
  await expect.poll(() => (nube.tablas.expenses || []).filter((r) => r.id === G(1)).map((r) => Number(r.importe)), { timeout: 20_000 }).toEqual([12]);
  // Al volver a primer plano se leen los gastos, no el estado: la lápida de la versión vieja llega con el estado,
  // al abrir la app. Sin ella el otro móvil aún tiene su copia de 10 y la ve junto a la de 12.
  await otro.reload(); await lista(otro); await otro.waitForTimeout(4000);
  await alFrente(page);
  const a = await cifras(page), b = await cifras(otro);
  console.log("CIFRAS " + JSON.stringify({ antes, a, b }));
  expect(a).toEqual(b);
  expect(JSON.stringify(a)).not.toEqual(JSON.stringify(antes));
  expect((nube.tablas.expenses || []).filter((r) => r.comercio === "Panaderia").length).toBe(1);
  await otro.context().close();
});

/* SIN RED Y CON EL RELOJ 5 MIN ATRASADO (25/12/2026). Otro móvil corrige el importe y DESPUÉS este, sin red, pone
 * una nota y otro importe. Es el último: al volver manda el suyo, y la nota va con él. Con la hora de cada móvil
 * ganaba el otro, y con el UPDATE de solo lo tocado la nota no llegaba. */
for (const cierra of [false, true])
  test("sin red y con el reloj atrasado: la nota y el importe del último llegan" + (cierra ? " (cerrando la app)" : ""), async ({ page, context, browser }) => {
    await context.addInitScript((off) => { const D = Date; window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } }; }, -300000);
    let red = true;
    const { nube } = await conGastos(page, context, [["Panaderia", 10, { nota: null, nota_edit: false }], ["Quieto", 50]]);
    nube.conHora = true; await recarga(page);
    await context.route(/\.supabase\.co\//, (route) => red ? route.fallback() : route.abort("internetdisconnected"));
    const otro = await otroMovil(browser, nube);
    const enNube = () => (nube.tablas.expenses || []).filter((r) => r.comercio === "Panaderia").map((r) => [Number(r.importe), r.nota]);
    red = false;
    await corrige(otro, "Panaderia", { importe: 12 });
    await expect.poll(enNube, { timeout: 20_000 }).toEqual([[12, null]]);
    await cierraAvisos(page); await pestana(page, "gastos"); await gastosAbreGasto(page, "Panaderia");
    await hoja(page).getByRole("button", { name: /Nota/ }).last().click();
    await page.locator(".v4-exp-note-in").fill("la mia"); await page.locator(".v4-exp-note-in").press("Tab");
    await hoja(page).locator(".v4-ficha-done").click(); await expect(hoja(page)).toHaveCount(0);
    await corrige(page, "Panaderia", { importe: 15 });
    await page.waitForTimeout(1500); expect(enNube()).toEqual([[12, null]]);
    if (cierra) await recarga(page);
    red = true;
    await page.evaluate(() => window.dispatchEvent(new Event("online"))); await alFrente(page);
    await recarga(page);
    await expect.poll(enNube, { timeout: 20_000 }).toEqual([[15, "la mia"]]);
    for (const m of [otro, page, otro]) await recarga(m);
    expect(enNube()).toEqual([[15, "la mia"]]);
    for (const m of [page, otro]) expect(await m.evaluate(() => { const s = loadState(), del = expenseDeletedSet(s);
      return s.expenses.filter((e) => e.merchant === "Panaderia" && !expenseIsTombstoned(e, del)).map((e) => [e.amount, e.note, !!e.notePending]); })).toEqual([[15, "la mia", false]]);
    await otro.context().close();
  });
