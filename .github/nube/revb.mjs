// Banco revB-prod: vuelta atras 4579c9ffb (399) sobre la 330 y la candidata 3af773a01 (12), con service worker real.
// Cada paso mira lo que pinta la pagina (version), que pieza sirve el worker (sha1 contra la carpeta de esa version)
// y que los datos sembrados siguen igual. Un control al principio demuestra que el banco ve la diferencia entre versiones.
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
const R = { 330: process.env.P330, 12: process.env.P12, 399: process.env.P399 };
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
const leeIdx = (v) => fs.readFileSync(R[v] + "/index.html", "utf8");
const APPV = Object.fromEntries([330, 12, 399].map((v) => [v, (leeIdx(v).match(/APP_VERSION: ?"([^"]*)"/) || [])[1] || "?"]));
const SWV = Object.fromEntries([330, 12, 399].map((v) => [v, (fs.readFileSync(R[v] + "/sw.js", "utf8").match(/const VERSION ?= ?"([^"]*)"/) || [])[1] || "?"]));
const sha1 = (b) => crypto.createHash("sha1").update(b).digest("hex");
const SIEMBRA = {
  __seedOnce: true, settings: { lang: "es", autoPrices: false, theme: "green" },
  accounts: [{ id: "sab", ent: "sabadell", name: "Cuenta sintetica", value: 1234.56, role: "diario", spendFrom: true }, { id: "efe", ent: "efectivo", name: "Efectivo", value: 77.7, role: "fijos" }],
  expenses: Array.from({ length: 60 }, (_, i) => ({ id: "s" + i, date: new Date(Date.now() - i * 864e5).toISOString().slice(0, 10) + "T12:00:00Z", amount: 1 + i / 100, merchant: "Sintetico " + i, category: "super", ent: "sabadell", source: "manual" })),
  goals: [{ id: "m1", name: "Meta sintetica", target: 500, saved: 50 }],
};
const duerme = (ms) => new Promise((ok) => setTimeout(ok, ms));
const txt = (e) => String(e && e.message || e).replace(/\u001b\[[0-9;]*m/g, "").split("\n")[0].slice(0, 160);
// Servidor con raiz conmutable: cada peticion se sirve de la carpeta de la version que «publicamos» en ese momento.
function servidor(ver) {
  const s = { raiz: R[ver], cortarOn: false, cortarTras: 0, nJs: 0, cortadas: 0, cambia: null, pedidas: [] };
  s.srv = http.createServer((req, res) => {
    let ruta = decodeURIComponent(new URL(req.url, "http://x").pathname); if (ruta.endsWith("/")) ruta += "index.html";
    if (ruta === "/__ls.html") { res.writeHead(200, { "content-type": "text/html", "cache-control": "no-store" }); res.end("<!doctype html><title>ls</title>"); return; }
    if (s.cortarOn && /\.js$/.test(ruta) && ruta !== "/sw.js" && ++s.nJs > s.cortarTras) { s.cortadas++; req.socket.destroy(); return; }
    const c = s.cambia && s.cambia(ruta);
    if (c && c.st) { s.pedidas.push(ruta + " " + c.st); res.writeHead(c.st, { "cache-control": "no-store" }); res.end("nope"); return; }
    const f = c && c.file ? c.file : path.join(s.raiz, ruta);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.pedidas.push(ruta + " 404"); res.writeHead(404, { "cache-control": "no-store" }); res.end("nope"); return; }
    s.pedidas.push(ruta + " 200"); res.writeHead(200, { "content-type": TIPOS[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" }); res.end(fs.readFileSync(f));
  });
  return new Promise((ok) => s.srv.listen(0, "127.0.0.1", () => { s.url = `http://127.0.0.1:${s.srv.address().port}/`; s.cierra = () => { s.srv.closeAllConnections(); return new Promise((o) => s.srv.close(o)); }; ok(s); }));
}
async function listo(page) {
  await page.waitForFunction(() => !document.getElementById("mc-load") && document.querySelector(".botnav"), null, { timeout: 20_000 });
  await dismissNews(page).catch(() => {}); await expect(page.locator(".botnav")).toBeVisible({ timeout: 8000 });
}
// Pestana nueva con los datos sembrados la primera vez (el guardo evita resembrar y «salvar» datos perdidos).
async function abre(ctx, url, errores) {
  const page = await ctx.newPage(); page.on("pageerror", (e) => errores.push(txt(e)));
  await page.addInitScript(() => { try { if (localStorage.getItem("zz_sembrado")) sessionStorage.setItem("_e2eSeeded", "1"); } catch (e) {} });
  await seedLoggedInDashboard(page, { ...SIEMBRA });
  let fallo = ""; try { await page.goto(url, { timeout: 30_000 }); await listo(page); } catch (e) { fallo = txt(e); }
  return { page, fallo };
}
const version = (page) => page.evaluate(() => (document.documentElement.outerHTML.match(/APP_VERSION: ?"([^"]*)"/) || [])[1] || "?").catch(() => "?");
const estadoSw = (page) => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return r ? [r.installing && "installing", r.waiting && "waiting", r.active && "active"].filter(Boolean).join("+") : "sin registro"; }).catch(() => "?");
const datos = (page) => page.evaluate(() => { const g = new Set(), c = []; for (const k of Object.keys(localStorage)) { if (!k.startsWith("micartera")) continue; let v; try { v = JSON.parse(localStorage.getItem(k)); } catch (e) { continue; } for (const x of (Array.isArray(v) ? v : (v && v.expenses) || [])) if (x && x.id) g.add(String(x.id)); for (const x of (v && v.accounts) || []) c.push(x.id + "|" + x.value); } return { gastos: g.size, cuentas: [...new Set(c)].sort().join(","), marca: localStorage.getItem("zz_revb_marca") }; }).catch(() => null);
const igual = (a, b) => !!a && !!b && a.gastos === b.gastos && a.cuentas === b.cuentas && a.marca === "intacta";
// Piezas que el worker sirve (portada + shell de la carpeta de esa version) frente a los bytes de esa carpeta: [] = todo suyo.
function shell(ver) { const dir = R[ver], sw = fs.readFileSync(dir + "/sw.js", "utf8"), i = sw.indexOf("const SHELL"); return [...new Set(["index.html", ...[...sw.slice(i, sw.indexOf("];", i)).matchAll(/"\.\/([^"]+)"/g)].map((m) => m[1])])].filter((f) => fs.existsSync(dir + "/" + f) && fs.statSync(dir + "/" + f).isFile()); }
async function mezcla(page, ver) {
  const lista = shell(ver);
  const got = await page.evaluate(async (l) => { const o = {}; for (const f of l) { try { const r = await fetch("./" + f); if (!r.ok) { o[f] = "HTTP" + r.status; continue; } const d = await crypto.subtle.digest("SHA-1", await r.arrayBuffer()); o[f] = [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join(""); } catch (e) { o[f] = "ERR"; } } return o; }, lista).catch(() => null);
  if (!got) return ["NO LEIDO"];
  const mal = lista.filter((f) => got[f] !== sha1(fs.readFileSync(R[ver] + "/" + f))).map((f) => f + "=" + String(got[f]).slice(0, 8));
  if (mal.length) {
    // Lo que la persona ve: claves crudas tipo tab_algo, «undefined» o [object Object] en el texto visible, y errores de pagina.
    const vis = await page.evaluate(() => { const t = document.body ? document.body.innerText : ""; return { largo: t.length, claves: (t.match(/\b[a-z]{2,}_[a-z_]{2,}\b/g) || []).slice(0, 4), roto: /undefined|\[object/.test(t) }; }).catch(() => null);
    console.log(`REVB pieza-ajena | ${ver} | ${mal.join(",")} | visible=${JSON.stringify(vis)}`);
  }
  return mal;
}
// Abre pestanas como lo haria la persona (cerrar y abrir) hasta que la pagina enseñe la version pedida.
async function hastaVer(ctx, url, ver, errores, intentos = 10) {
  const vistas = [];
  for (let i = 0; i < intentos; i++) {
    const { page, fallo } = await abre(ctx, url, errores);
    const v = fallo ? "FALLO " + fallo : await version(page);
    vistas.push(v.slice(0, 28));
    if (v === APPV[ver]) return { page, vistas };
    await page.close(); await duerme(5000);
  }
  return { page: null, vistas };
}
function linea(caso, paso, ver, mz, dat, base, errs, vistas) {
  console.log(`REVB ${caso} | ${paso} | pagina=${ver} | mezcla=${JSON.stringify(mz)} | datos=${igual(dat, base) ? "iguales" : JSON.stringify(dat)} | errores=${errs.length} ${errs.slice(0, 2).join(" ; ")} | vistas=${Array.isArray(vistas) ? vistas.join(">") : vistas}`);
}
const base0 = async (page) => { await page.evaluate(() => localStorage.setItem("zz_revb_marca", "intacta")); return datos(page); };

test.setTimeout(25 * 60_000);

test("control: las tres versiones son distintas y el banco las distingue", async () => {
  console.log("REVB versiones APP=" + JSON.stringify(APPV) + " SW=" + JSON.stringify(SWV));
  expect(new Set(Object.values(APPV)).size, "APP_VERSION repetida: el banco seria ciego").toBe(3);
  expect(new Set(Object.values(SWV)).size, "VERSION del sw repetida: cachés que chocan").toBe(3);
});

// a) 330 > 12 > 399, red normal
test("a: 330 > 12 > 399 con red normal", async ({ browser }) => {
  const ctx = await browser.newContext(); const srv = await servidor(330); const errs = [];
  try {
    let h = await hastaVer(ctx, srv.url, 330, errs); expect(h.page, "arranca 330").not.toBeNull();
    const base = await base0(h.page); const ctl = await mezcla(h.page, 12);
    console.log("REVB a control | pieza de 330 contra carpeta de 12 | diferencias=" + ctl.length);
    expect(ctl.length, "el control tiene que salir rojo").toBeGreaterThan(0);
    await h.page.close();
    for (const v of [12, 399]) {
      srv.raiz = R[v]; h = await hastaVer(ctx, srv.url, v, errs);
      if (!h.page) { linea("a", "-> " + v, "ninguna", [], null, base, errs, h.vistas); expect(h.page, "llega a " + v).not.toBeNull(); }
      const mz = await mezcla(h.page, v), dat = await datos(h.page);
      linea("a", "-> " + v, v, mz, dat, base, errs, h.vistas + " sw=" + await estadoSw(h.page));
      console.log("REVB a pedidas-sin-exito " + v + ": " + srv.pedidas.filter((x) => / (404|500)$/.test(x)).slice(0, 8).join(" ; "));
      expect.soft(mz, "piezas de otra version").toEqual([]); expect.soft(igual(dat, base), "datos").toBe(true);
      await h.page.close();
    }
  } finally { await ctx.close(); await srv.cierra(); }
});

// b) 12 > 399 con la red cortada a mitad; abrir sin red; volver la red
test("b: 12 > 399 con red cortada a mitad, sin red y vuelta", async ({ browser }) => {
  const ctx = await browser.newContext(); const srv = await servidor(330); const errs = [];
  try {
    let h = await hastaVer(ctx, srv.url, 330, errs); const base = await base0(h.page); await h.page.close();
    srv.raiz = R[12]; h = await hastaVer(ctx, srv.url, 12, errs); expect(h.page, "llega a 12").not.toBeNull(); await h.page.close();
    srv.raiz = R[399]; srv.cortarOn = true; srv.cortarTras = 6; srv.nJs = 0;
    h = await abre(ctx, srv.url, errs); await duerme(15000); await h.page.close();
    console.log("REVB b | cortadas=" + srv.cortadas + " de scripts con la red a medias");
    await ctx.setOffline(true);
    h = await abre(ctx, srv.url, errs); const v1 = h.fallo ? "FALLO " + h.fallo : await version(h.page);
    const mz1 = h.fallo ? ["sin abrir"] : await mezcla(h.page, 12), dat1 = h.fallo ? null : await datos(h.page);
    linea("b", "sin red", 12, mz1, dat1, base, errs, [v1 + " sw=" + (h.fallo ? "?" : await estadoSw(h.page))]);
    expect.soft(h.fallo, "abre sin red").toBe(""); expect.soft(v1, "sin red enseña 12").toBe(APPV[12]);
    expect.soft(mz1, "sin red, piezas de 12").toEqual([]); expect.soft(igual(dat1, base), "datos sin red").toBe(true);
    await h.page.close();
    await ctx.setOffline(false); srv.cortarOn = false;
    h = await hastaVer(ctx, srv.url, 399, errs); expect(h.page, "vuelve a 399").not.toBeNull();
    const mz2 = await mezcla(h.page, 399), dat2 = await datos(h.page);
    linea("b", "vuelta de la red", 399, mz2, dat2, base, errs, h.vistas);
    expect.soft(mz2, "piezas de otra version").toEqual([]); expect.soft(igual(dat2, base), "datos").toBe(true);
    await h.page.close();
  } finally { await ctx.close(); await srv.cierra(); }
});

// c) aparato a medias en 330 > 12 (manda la 330) cuando se publica la 399
test("c: a medias en 330 > 12, se publica 399", async ({ browser }) => {
  const ctx = await browser.newContext(); const srv = await servidor(330); const errs = [];
  try {
    let h = await hastaVer(ctx, srv.url, 330, errs); const base = await base0(h.page); await h.page.close();
    srv.raiz = R[12]; srv.cortarOn = true; srv.cortarTras = 6; srv.nJs = 0;
    h = await abre(ctx, srv.url, errs); await duerme(15000);
    const est = h.fallo ? "?" : await estadoSw(h.page); await h.page.close();
    srv.cortarOn = false;
    h = await hastaVer(ctx, srv.url, 330, errs); expect(h.page, "sigue en 330").not.toBeNull();
    const mz1 = await mezcla(h.page, 330), dat1 = await datos(h.page);
    linea("c", "a medias, sigue 330 (sw " + est + ")", 330, mz1, dat1, base, errs, h.vistas);
    expect.soft(mz1, "piezas de otra version").toEqual([]); expect.soft(igual(dat1, base), "datos").toBe(true);
    await h.page.close();
    srv.raiz = R[399];
    h = await hastaVer(ctx, srv.url, 399, errs); expect(h.page, "llega a 399").not.toBeNull();
    const mz2 = await mezcla(h.page, 399), dat2 = await datos(h.page);
    linea("c", "publicada 399", 399, mz2, dat2, base, errs, h.vistas);
    expect.soft(mz2, "piezas de otra version").toEqual([]); expect.soft(igual(dat2, base), "datos").toBe(true);
    await h.page.close();
  } finally { await ctx.close(); await srv.cierra(); }
});

// d) 12 > 399 con dos ventanas abiertas
test("d: 12 > 399 con dos ventanas abiertas", async ({ browser }) => {
  const ctx = await browser.newContext(); const srv = await servidor(330); const errs = [];
  try {
    let h = await hastaVer(ctx, srv.url, 330, errs); const base = await base0(h.page); await h.page.close();
    srv.raiz = R[12]; h = await hastaVer(ctx, srv.url, 12, errs); expect(h.page, "llega a 12").not.toBeNull(); await h.page.close();
    const a = await hastaVer(ctx, srv.url, 12, errs); const b = await abre(ctx, srv.url, errs);
    expect(a.page && !b.fallo, "dos ventanas de 12").toBeTruthy();
    srv.raiz = R[399]; await duerme(15000);
    await a.page.reload({ timeout: 30_000 }).catch(() => {}); await duerme(3000);
    const vA = await version(a.page), vB = await version(b.page);
    const mzA = await mezcla(a.page, 12), mzB = await mezcla(b.page, 12);
    linea("d", "ventana A recargada con B abierta", "A=" + vA + " B=" + vB, mzA.concat(mzB), await datos(a.page), base, errs, []);
    expect.soft(vA, "A sigue en 12 mientras B esta abierta").toBe(APPV[12]);
    expect.soft(mzA.concat(mzB), "piezas de otra version").toEqual([]);
    await a.page.close(); await b.page.close();
    h = await hastaVer(ctx, srv.url, 399, errs); expect(h.page, "al cerrar, llega a 399").not.toBeNull();
    const mz2 = await mezcla(h.page, 399), dat2 = await datos(h.page);
    linea("d", "cerradas las dos", 399, mz2, dat2, base, errs, h.vistas);
    expect.soft(mz2, "piezas de otra version").toEqual([]); expect.soft(igual(dat2, base), "datos").toBe(true);
    await h.page.close();
  } finally { await ctx.close(); await srv.cierra(); }
});

// e1) 399 con tour.js dando 404
test("e1: 399 con tour.js en 404", async ({ browser }) => {
  const ctx = await browser.newContext(); const srv = await servidor(330); const errs = [];
  try {
    let h = await hastaVer(ctx, srv.url, 330, errs); const base = await base0(h.page); await h.page.close();
    srv.raiz = R[12]; h = await hastaVer(ctx, srv.url, 12, errs); await h.page.close();
    srv.raiz = R[399]; srv.cambia = (r) => (r === "/tour.js" ? { st: 404 } : null);
    h = await hastaVer(ctx, srv.url, 399, errs, 6);
    const v = h.page ? await version(h.page) : "ninguna";
    const mz = h.page ? await mezcla(h.page, v === APPV[12] ? 12 : 399) : ["sin abrir"], dat = h.page ? await datos(h.page) : null;
    linea("e1", "tour.js 404", v, mz, dat, base, errs, h.vistas);
    expect(h.page, "abre").not.toBeNull(); expect.soft(mz, "piezas de una sola version").toEqual([]); expect.soft(igual(dat, base), "datos").toBe(true);
  } finally { await ctx.close(); await srv.cierra(); }
});

// e2) 399 con tour.js de la 12 (control: el banco tiene que ver la mezcla)
test("e2: 399 con tour.js de la 12", async ({ browser }) => {
  const ctx = await browser.newContext(); const srv = await servidor(330); const errs = [];
  try {
    let h = await hastaVer(ctx, srv.url, 330, errs); const base = await base0(h.page); await h.page.close();
    srv.raiz = R[12]; h = await hastaVer(ctx, srv.url, 12, errs); await h.page.close();
    srv.raiz = R[399]; srv.cambia = (r) => (r === "/tour.js" ? { file: R[12] + "/tour.js" } : null);
    h = await hastaVer(ctx, srv.url, 399, errs, 6);
    const v = h.page ? await version(h.page) : "ninguna";
    const mz = h.page ? await mezcla(h.page, 399) : ["sin abrir"], dat = h.page ? await datos(h.page) : null;
    linea("e2", "tour.js de la 12 dentro de 399", v, mz, dat, base, errs, h.vistas);
    expect(h.page, "abre").not.toBeNull(); expect.soft(mz, "piezas de una sola version").toEqual([]);
  } finally { await ctx.close(); await srv.cierra(); }
});

// c-ctl) control sin nada nuestro: la 330 tal cual, pero el servidor le da UN fichero de la 399 (release-notes.json).
// Si el worker viejo de la 330 ya guarda lo que le llega de red, aqui aparece la pieza ajena sin tocar la 12 ni la 399.
test("c-ctl: 330 sola, release-notes.json de la 399 por red", async ({ browser }) => {
  const ctx = await browser.newContext(); const srv = await servidor(330); const errs = [];
  try {
    let h = await hastaVer(ctx, srv.url, 330, errs); const base = await base0(h.page); await h.page.close();
    srv.cambia = (r) => (r === "/release-notes.json" ? { file: R[399] + "/release-notes.json" } : null);
    h = await abre(ctx, srv.url, errs); await duerme(15000); await h.page.close();
    srv.cambia = null;
    h = await hastaVer(ctx, srv.url, 330, errs); expect(h.page, "sigue en 330").not.toBeNull();
    const mz = await mezcla(h.page, 330), dat = await datos(h.page);
    linea("c-ctl", "330 con release-notes de 399 por red", 330, mz, dat, base, errs, h.vistas);
    console.log("REVB c-ctl | control pre-existente: la 330 sin codigo nuevo guarda lo que le llega de red = " + (mz.length ? "SI" : "NO"));
    await h.page.close();
  } finally { await ctx.close(); await srv.cierra(); }
});
