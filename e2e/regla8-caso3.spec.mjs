/* CAMBIAR EL IMPORTE O EL DÍA DE UN GASTO NO PUEDE DEJARLO SIN EXISTIR EN LA NUBE (25/12/2026).
 * Se escribía en dos pasos, borrar la fila y volver a darla de alta: un móvil recién instalado que leyera
 * entre medias no veía el gasto, y si el alta fallaba seguía sin verlo.
 * Aquí cada escritura sobre expenses se RETIENE antes de aplicarse y se mira la nube; luego se deja pasar y
 * se mira otra vez cuando ya está aplicada (la respuesta a la app llega después). Lo que vería un móvil
 * recién instalado se calcula con las mismas funciones de la app (la fila, salvo que su lápida la tape). */
import { test, expect } from "@playwright/test";
import { nubeFalsa } from "./helpers/nube-falsa.mjs";
import { UNO, pestana, idDe, lista, recarga, cierraAvisos, alta } from "./helpers/sesion.mjs";
import { entrar } from "./helpers/sesion-b.mjs";
import fs from "node:fs"; import path from "node:path";
import { gastosAbreGasto, padTeclea } from "./fixtures.mjs";
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, serviceWorkers: "block", locale: "es-ES" });
test.describe.configure({ timeout: 330_000 });

const G = (n) => "00000000-0000-4000-8000-00000000b0" + String(n).padStart(2, "0");
const fila = (uid, n, comercio, importe, mas) => Object.assign({ id: G(n), user_id: uid, fecha: new Date(Date.now() - n * 60000).toISOString(), importe, comercio, cat: "salud", source: "manual", no_card: false, created_at: new Date(Date.now() - 3600000).toISOString() }, mas);
const hoja = (page) => page.locator(".v4-exp-sheet");

async function conGastos(page, context, filas) {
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
const copia = (nube, uid) => ({ filas: JSON.parse(JSON.stringify(nube.tablas.expenses || [])), st: JSON.parse(JSON.stringify(((nube.tablas.app_state || []).find((r) => r.user_id === uid) || {}).data || {})), uid });
// Lo que ve un móvil recién instalado de cada gasto vigilado: cuántas veces y con qué valor.
const visto = (page, c, ids) => page.evaluate(({ filas, st, uid, ids }) => {
  const del = expenseDeletedSet(st || {});
  return ids.map((id) => filas.filter((r) => r.user_id === uid && r.id === id).map(expenseFromRow).filter((e) => !expenseIsTombstoned(e, del)).map((e) => e.amount + "@" + String(e.date).slice(0, 10)));
}, Object.assign({ ids }, c));
async function mira(page, fotos, ids) {
  const out = [];
  for (const f of fotos) out.push({ paso: f.paso, ve: await visto(page, f.c, ids) });
  return out;
}

// Cada escritura de expenses deja foto justo antes de aplicarse. "despues" se toma en la siguiente foto
// estable (antes de la escritura siguiente o al final), cuando la anterior ya está aplicada.
async function retiene(context, nube, uid, fotos, antes) {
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

const MOVIL = { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, serviceWorkers: "block", locale: "es-ES" };
async function otroMovil(browser, nube, log) {
  const c = await browser.newContext(Object.assign({ baseURL: test.info().project.use.baseURL }, MOVIL));
  await nubeFalsa(c, nube);
  const base = new URL(test.info().project.use.baseURL).origin, dir = path.resolve("otra/public"), tipo = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
  await c.route((u) => u.origin === base, (r) => { let n = decodeURIComponent(new URL(r.request().url()).pathname); if (n.endsWith("/")) n += "index.html"; const f = path.join(dir, n);
    return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: tipo[path.extname(f)] || "application/octet-stream" }) : r.fulfill({ status: 404, body: "" }); });
  const p = await c.newPage(); red(p, "B", log);
  await p.goto("/"); await lista(p); console.log("VERSION B " + await p.evaluate(() => "aviso=" + (typeof gastoSinExplicar) + " metas381=" + (typeof goalAvisosPaso))); await entrar(p, UNO);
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


const T0 = Date.now();
// Lo que tiene guardado un móvil de Panaderia, sus lápidas y lo que enseña en pantalla.
const foto = (p) => p.evaluate(() => { const s = mcLoadRaw(mcStateKey()) || {}, del = expenseDeletedSet(s), f = (e) => [String(e.id).slice(-3), e.amount, String(e.date).slice(0, 19), expenseIsTombstoned(e, del) ? "tapado" : "vivo"];
  return { t: Date.now(), exp: (s.expenses || []).filter((e) => e.merchant === "Panaderia").map(f), lap: (s.deleted || []).map((d) => typeof d === "string" ? d : JSON.stringify(d)), rev: s._stateSync && s._stateSync.revision || null }; });
const deNube = (nube) => ({ exp: (nube.tablas.expenses || []).filter((r) => r.comercio === "Panaderia").map((r) => [r.id.slice(-3), Number(r.importe), r.fecha, r.created_at]),
  lap: (((nube.tablas.app_state || [])[0] || {}).data || {}).deleted || [], rev: ((nube.tablas.app_state || [])[0] || {}).updated_at });
const red = (p, quien, log) => p.on("response", async (r) => { if (r.request().method() !== "PATCH" || !/rest\/v1\/app_state/.test(r.url())) return; let n = "?", f = null; try { const j = await r.json(); n = Array.isArray(j) ? j.length : 1; } catch (e) {} try { f = JSON.stringify([r.request().postDataJSON().data.metasFirma || null, r.request().postDataJSON().data.metasQuitadas || null]).slice(0, 200); } catch (e) {} log.push([Date.now() - T0, quien, "RESP", r.status(), n, f]); }) && p.on("request", (r) => { const m = /rest\/v1\/(app_state|expenses)(\?.*)?$/.exec(r.url()); if (!m || r.method() === "OPTIONS") return;
  let lap; try { const d = r.postDataJSON(); lap = d && d.data && (d.data.deleted || []).length; } catch (e) {}
  log.push([Date.now() - T0, quien, r.method(), m[1], (/select=[^&]*/.exec(r.url()) || [""])[0].slice(7, 40), lap]); });
const graba = (p) => p.evaluate(() => { const g = window.__g = [], mira = () => { const s = mcLoadRaw(mcStateKey()) || {}, del = expenseDeletedSet(s), v = JSON.stringify((s.expenses || []).filter((e) => e.merchant === "Panaderia" && !expenseIsTombstoned(e, del)).map((e) => e.amount).sort());
  if (!g.length || g[g.length - 1][1] !== v) g.push([Date.now(), v]); }; mira(); setInterval(mira, 250); });
const cambios = async (p, t) => (await p.evaluate(() => window.__g)).map(([x, v]) => [x - t, v]);

/* CASO 3 DE LA REGLA 8 (26/12/2026). Los dos móviles ya han subido lo suyo y A está al día: su subida con la lápida entra a la
 * primera, sin choque. B ha leído el estado justo antes y, si no tiene nada que subir, no choca ni relee.
 * «recien»: B acaba de entrar. «asentado»: B además ha recargado una vez, para que no le quede nada propio por subir. */
for (const asentado of [false, true]) test("caso 3 " + (asentado ? "asentado" : "recien"), async ({ page, context, browser }) => {
  const log = [], sale = { asentado };
  const { nube } = await conGastos(page, context, [["Panaderia", 10], ["Quieto", 50]]);
  console.log("VERSION A " + await page.evaluate(() => "aviso=" + (typeof gastoSinExplicar) + " metas381=" + (typeof goalAvisosPaso)));
  red(page, "A", log); const otro = await otroMovil(browser, nube, log); sale.dentro = Date.now() - T0;
  const antes = await cifras(otro);
  if (asentado) { await otro.reload(); await lista(otro); await otro.waitForTimeout(6000); }
  await page.reload(); await lista(page); await page.waitForTimeout(5000); sale.quieto = Date.now() - T0;
  await corrige(page, "Panaderia", { importe: 12 });
  await expect.poll(() => (nube.tablas.expenses || []).filter((r) => r.id === G(1)).map((r) => Number(r.importe)), { timeout: 20_000 }).toEqual([12]);
  sale.subido = Date.now() - T0; sale.nubeAlSubir = deNube(nube);
  await otro.reload(); await lista(otro); const t = Date.now(); sale.lista = t - T0; await graba(otro);
  await otro.waitForTimeout(4000);
  sale.b4 = await foto(otro); sale.nube4 = deNube(nube);
  await alFrente(page);
  const a = await cifras(page), b = await cifras(otro);
  sale.igual = JSON.stringify(a) === JSON.stringify(b); sale.a = a.gastos; sale.b = b.gastos; sale.medido = Date.now() - t;
  const hasta = async (ms) => { const q = t + ms - Date.now(); if (q > 0) await otro.waitForTimeout(q); };
  await hasta(10000); sale.b10 = await foto(otro);
  await hasta(30000); sale.b30 = await foto(otro); sale.pant30 = (await cifras(otro)).gastos; sale.nube30 = deNube(nube);
  if (process.env.MC_LARGO !== "0") { await hasta(62000); sale.b60 = await foto(otro); sale.pant60 = (await cifras(otro)).gastos; }
  sale.cambios1 = await cambios(otro, t);
  sale.nubeFin = deNube(nube);
  sale.log = log;
  console.log("MEDIDA " + JSON.stringify(sale));
  expect(a).toEqual(b);
  await otro.context().close();
});
