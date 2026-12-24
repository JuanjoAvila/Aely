import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
import { sellarCsp } from "../scripts/csp-sellar.mjs";
const T = process.env.RUNNER_TEMP, SAL = process.env.SALIDA;
const R = { p330: T + "/p330/public", p343: T + "/p343/public", p356: T + "/p356/public", esta: path.resolve("public"), p330r: T + "/p330r/public" }; // p330r: la receta de vuelta (codigo de la 330 + sw.js y sello de esta)
const PROD = fs.readFileSync("VERSION", "utf8").trim() === "4.26.343";
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
async function servidor() {
  const s = { v: "1.0.1", raiz: R.p330, corta: () => false, dadas: [], cortadas: [], urls: [], cambia: null };
  const srv = http.createServer((req, res) => {
    let ruta = decodeURIComponent(new URL(req.url, "http://x").pathname); if (ruta.endsWith("/")) ruta += "index.html";
    if (ruta === "/__ls.html") { res.writeHead(200, { "content-type": "text/html", "cache-control": "no-store" }); res.end("<!doctype html><title>ls</title>"); return; }
    const cambio = s.cambia && s.cambia(ruta);
    if (cambio) { s.cortadas.push(ruta); res.writeHead(cambio.st, { "content-type": cambio.tipo || "text/html", "cache-control": "no-store" }); res.end(cambio.c || ""); return; }
    if (s.corta(ruta)) { s.cortadas.push(ruta); req.socket.destroy(); return; }
    const f = path.join(s.raiz, ruta);
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
    let c = fs.readFileSync(f);
    if (ruta === "/sw.js" || ruta === "/index.html") {
      c = c.toString("utf8").replace(/const VERSION ?= ?"[^"]+";/, `const VERSION = "${s.v}-2026-12-24-abc123def";`).replace(/APP_VERSION: ?"[^"]*"/, `APP_VERSION: "${s.v}"`);
      if (ruta === "/index.html") c = sellarCsp(c).html;
      if (ruta === "/sw.js" && s.raiz === R.p330) c = `self.__p=[];(()=>{const rw=FetchEvent.prototype.respondWith;FetchEvent.prototype.respondWith=function(p){const a={u:new URL(this.request.url).pathname,m:this.request.mode,d:this.request.destination,t:Date.now()};self.__p.push(a);p=Promise.resolve(p);p.then((r)=>{a.r=(r?r.type+r.status+(r.url?"":"sinurl"):"nada")+"@"+(Date.now()-a.t);if(this.handled)this.handled.then(()=>{a.h=1},()=>{a.h=-1})},(e)=>{a.r="ERR "+e});return rw.call(this,p)};const f=self.fetch;self.__f=[];self.fetch=function(q){const a={u:q.url||String(q),t:Date.now()};self.__f.push(a);const p=f.apply(this,arguments);p.then((r)=>{a.r=r.status},(e)=>{a.r="ERR"});return p};self.__m=[];self.addEventListener("message",()=>self.__m.push(Date.now()));})();\n` + c;
    }
    s.dadas.push(ruta); s.urls.push(new URL(req.url, "http://x").pathname); res.writeHead(200, { "content-type": TIPOS[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" }); res.end(c);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  s.url = `http://127.0.0.1:${srv.address().port}/`; s.cierra = () => { srv.closeAllConnections(); return new Promise((ok) => srv.close(ok)); };
  return s;
}
const duerme = (ms) => new Promise((ok) => setTimeout(ok, ms));
const linea = (e) => String(e && e.message || e).replace(/\u001b\[[0-9;]*m/g, "").split("\n")[0].slice(0, 160);
const dias = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10) + "T12:00:00Z";
const SIEMBRA = {
  __seedOnce: true, settings: { lang: "es", autoPrices: false, theme: "green" },
  accounts: [{ id: "sab", ent: "sabadell", name: "Cuenta sintetica", value: 1234.56, role: "diario", spendFrom: true }, { id: "efe", ent: "efectivo", name: "Efectivo", value: 77.7, role: "fijos" }],
  expenses: Array.from({ length: 60 }, (_, i) => ({ id: "s" + i, date: dias(i), amount: 1 + i / 100, merchant: "Sintetico " + i, category: "super", ent: "sabadell", source: "manual" })),
  fixed: [{ id: "fx1", name: "Musica sintetica", amount: 9.99, freq: "mes", day: 12, account: "sab", category: "suscripciones" }],
  shared: [{ id: "vj1", name: "Viaje sintetico", emoji: "✈️", people: ["Yo", "Ana"], expenses: [{ id: "x1", desc: "Vuelos", amount: 40, payer: "Yo", parts: ["Yo", "Ana"], date: dias(3) }], viaje: { desde: dias(4).slice(0, 10), hasta: dias(1).slice(0, 10), yo: "Yo", pagos: [], descartados: [], cerrado: null } }],
  goals: [{ id: "m1", name: "Meta sintetica", target: 500, saved: 50 }],
};
// Pestana nueva. No lanza: cuenta lo que ve la persona. El guardo va ANTES de sembrar: sin el, cada pestana (sessionStorage vacio) resembraba y los datos «sobrevivian» siempre.
async function abre(context, url, errores) {
  const page = await context.newPage(); page.on("pageerror", (e) => errores.push(linea(e)));
  await page.addInitScript(() => { try { if (localStorage.getItem("zz_sembrado")) sessionStorage.setItem("_e2eSeeded", "1"); } catch (e) {} });
  await seedLoggedInDashboard(page, { ...SIEMBRA });
  let fallo = "";
  try { await page.goto(url, { timeout: 30_000 }); await listo(page); } catch (e) { fallo = linea(e); }
  return { page, fallo };
}
async function listo(page) {
  await page.waitForFunction(() => !document.getElementById("mc-load") && document.querySelector(".botnav"), null, { timeout: 20_000 });
  await dismissNews(page); await expect(page.locator(".botnav")).toBeVisible({ timeout: 8000 });
}
const version = (page) => page.evaluate(() => (document.documentElement.outerHTML.match(/APP_VERSION: ?"([^"]*)"/) || [])[1]).catch(() => "?");
const estadoSw = (page) => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return r ? [r.installing && "installing", r.waiting && "waiting", r.active && "active:" + r.active.state].filter(Boolean).join() : "sin registro"; }).catch(() => "?");
const queSeVe = (page) => page.evaluate(() => ({ url: location.protocol, carga: !!document.getElementById("mc-load"), botnav: !!document.querySelector(".botnav"), texto: (document.body && document.body.innerText || "").replace(/\s+/g, " ").trim().slice(0, 220) })).catch((e) => ({ err: String(e.message).slice(0, 80) }));
const cachesDe = (page) => page.evaluate(async () => { const o = []; for (const k of await caches.keys()) { const c = await caches.open(k); o.push(k.slice(10, 15) + " ./=" + +!!(await c.match("./")) + " idx=" + +!!(await c.match("./index.html")) + " n=" + (await c.keys()).length); } return o.join(" ; "); }).catch(() => "?");
// Lectura de localStorage sin la app: una pagina vacia del mismo origen.
async function enLs(context, s, fn, arg) {
  const p = await context.newPage();
  try { await p.goto(s.url + "__ls.html", { timeout: 15_000 }); if ((await p.title()) !== "ls") return null; return await p.evaluate(fn, arg); }
  catch (e) { return null; } finally { await p.close(); }
}
const leeRetrato = () => {
  const o = { claves: [], gastos: [], cuentas: [], metas: [], marca: localStorage.getItem("zz_i62_marca") };
  for (const k of Object.keys(localStorage)) {
    if (!k.startsWith("micartera")) continue; o.claves.push(k + ":" + localStorage.getItem(k).length);
    if (/bak|copia|backup|prev|antes/i.test(k)) continue;
    let v; try { v = JSON.parse(localStorage.getItem(k)); } catch (e) { continue; }
    const g = Array.isArray(v) ? v : (v && v.expenses) || [];
    for (const x of g) if (x && x.merchant) o.gastos.push(x.merchant + "|" + x.amount + "|" + String(x.date).slice(0, 10));
    for (const x of (v && v.accounts) || []) o.cuentas.push(x.id + "|" + x.value);
    for (const x of (v && v.goals) || []) o.metas.push(x.name + "|" + x.target);
  }
  for (const c of ["gastos", "cuentas", "metas"]) o[c] = [...new Set(o[c])].sort();
  return o;
};
function compara(base, now) {
  if (!now) return "NO LEIDO";
  const p = [];
  for (const c of ["gastos", "cuentas", "metas"]) {
    const menos = base[c].filter((x) => !now[c].includes(x)), mas = now[c].filter((x) => !base[c].includes(x));
    if (menos.length || mas.length) p.push(c + " -" + menos.length + " +" + mas.length + " (" + menos.concat(mas).slice(0, 3).join(" ; ") + ")");
  }
  if (now.marca !== "intacta") p.push("MARCA PERDIDA");
  return p.length ? "CAMBIADOS " + p.join(" / ") : "intactos g=" + now.gastos.length;
}
// Cada trozo que el sw de esa version guarda, pedido sin red desde la pagina: ¿es el de la version que se ve, o mezcla?
const sha = (b) => crypto.createHash("sha1").update(b).digest("hex");
function trozos(dir) {
  const sw = fs.readFileSync(path.join(dir, "sw.js"), "utf8"), lista = sw.slice(sw.indexOf("const SHELL"), sw.indexOf("];", sw.indexOf("const SHELL")));
  return [...lista.matchAll(/"\.\/([^"]+\.(?:js|json))"/g)].map((m) => m[1]).filter((f) => /^(vendor\/|i18n\/)?[\w.-]+$/.test(f) && f !== "manifest.json" && !/^(release-notes|avisos)/.test(f) && fs.existsSync(path.join(dir, f)));
}
async function mezcla(page, dir) {
  const lista = trozos(dir);
  const hay = await page.evaluate(async (l) => { const o = {}; for (const f of l) { try { const r = await fetch("./" + f); if (!r.ok) { o[f] = null; continue; } const d = await crypto.subtle.digest("SHA-1", await r.arrayBuffer()); o[f] = [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join(""); } catch (e) { o[f] = null; } } return o; }, lista).catch(() => null);
  if (!hay) return "trozos ?";
  const faltan = lista.filter((f) => !hay[f]), otros = lista.filter((f) => hay[f] && hay[f] !== sha(fs.readFileSync(path.join(dir, f))));
  return "trozos " + lista.length + (faltan.length ? " FALTAN " + faltan.length + " " + faltan.slice(0, 4).join(",") : "") + (otros.length ? " MEZCLA " + otros.length + " " + otros.slice(0, 4).join(",") : "") + (!faltan.length && !otros.length ? " todos suyos" : "");
}
const COMP = { "paneles.js": "AvisosHoja", "tour.js": "TourGuiado", "panel-beta.js": "BetaReviewHoja", "compartido.js": "Shared", "copias.js": "CopiasVisor", "conversor.js": "CurConverterHoja", "import-banco.js": "BankHistoryImport", "import-hoja.js": "HojaImport", "compartir-datos.js": "CompartirDatosHoja", "viaje.js": "ViajeHoja", "despensa.js": "mcDespensa", "calendario-subs.js": "CalendarioSubs" };
// Apuntar un gasto sin red con los botones de verdad.
async function apunta(page) {
  await page.reload({ timeout: 20_000 }); await listo(page);
  await page.locator(".botnav-fab").click({ timeout: 5000 }); await expect(page.locator(".v4-sheet")).toBeVisible(); await duerme(700);
  await page.locator(".v4-keys button").filter({ hasText: /^7$/ }).first().click(); await page.locator(".v4-keys button").filter({ hasText: /^3$/ }).first().click();
  await page.locator(".v4-exp-sheet > .v4-cta").click({ timeout: 6000 }); await duerme(2500);
}

// --- EL HUECO: que ve la persona en cada pantalla, sin red, con la portada nueva y el worker viejo; y que pasa al volver la red.
const mirada = (page) => page.evaluate(() => {
  let e = document.elementFromPoint(innerWidth / 2, innerHeight * 0.55); while (e && e.parentElement && e.parentElement !== document.body && !(getComputedStyle(e).position === "fixed" && e.id !== "root")) e = e.parentElement;
  const x = (e && e.innerText || "").replace(/\s+/g, " ").trim(), b = document.body.innerText; let off = ""; try { off = t("err_offline"); } catch (_) {}
  const med = (b.match(/Actualización incompleta|Sin conexión/) || [])[0]; return { x, aviso: med || (off && b.includes(off) ? off : ""), roto: /Algo se ha torcido/.test(b), claves: [...new Set(b.match(/\b[a-z]{1,8}(?:_[a-z0-9]+)+\b/g) || [])].slice(0, 12) };
});
const abreAj = async (page) => { await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings"))); await duerme(800); };
const filasAj = (page) => page.evaluate(() => { const c = [...document.querySelectorAll(".settings-push.open")].pop(); return c ? [...c.querySelectorAll("button.set-row")].map((b) => b.innerText.replace(/\s+/g, " ").trim().slice(0, 30)) : []; });
const tocaAj = (page, i) => page.evaluate((i) => { const c = [...document.querySelectorAll(".settings-push.open")].pop(); const b = c && c.querySelectorAll("button.set-row")[i]; if (b) b.click(); return !!b; }, i);
const NOTOCA = /cerrar sesi|borrar|elimina|salir|restaura|vaciar|descarga|exporta|idioma|tema|captura/i;
const secc = async (page, k) => { await page.locator('.botnav-tab[data-tour="gastos"]').click({ timeout: 5000 }); await duerme(600); await page.locator('[role="tab"][data-gx-tab="' + k + '"]').first().click({ timeout: 5000 }); };
const compartido = async (page) => { await page.locator('.botnav-tab[data-tour="cartera"]').click({ timeout: 5000 }); await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-shared"))); };
const PUERTAS = {
  inicio: async () => {}, gastos: async (p) => p.locator('.botnav-tab[data-tour="gastos"]').click({ timeout: 5000 }), plan: async (p) => p.locator('.botnav-tab[data-tour="plan"]').click({ timeout: 5000 }), cartera: async (p) => p.locator('.botnav-tab[data-tour="cartera"]').click({ timeout: 5000 }),
  "suscripciones (calendario)": (p) => secc(p, "subs"), compartido,
  viaje: async (p) => { await compartido(p); await p.locator(".sh-card").filter({ hasText: "sintetico" }).first().click({ timeout: 6000 }); },
  "ardilla (ayuda)": async (p) => p.locator(".page-live .ardilla").click({ timeout: 6000 }),
  "asistente (apunta 5 en cafe)": async (p) => { await p.locator(".page-live .ardilla").click({ timeout: 6000 }); await p.locator("#help-question").fill("apunta 5 en cafe"); await p.locator(".aely-help-send").click({ timeout: 5000 }); await duerme(2500); },
};
async function recorre(page, errores, tope) {
  const o = {}, t0 = Date.now();
  const anota = async (n, hazlo) => {
    const e0 = errores.length; let av = "", m;
    try { await page.reload({ timeout: 20_000 }); await listo(page); await hazlo(); for (let k = 0; k < 4; k++) { await duerme(400); m = await mirada(page); av = av || m.aviso; } o[n] = { ...m, aviso: av, err: [...new Set(errores.slice(e0))].slice(0, 2) }; }
    catch (e) { m = await mirada(page).catch(() => ({ x: "", claves: [] })); o[n] = { ...m, aviso: av || m.aviso, no: linea(e).slice(0, 90), err: [...new Set(errores.slice(e0))].slice(0, 2) }; }
    await page.screenshot({ path: path.join(SAL, (page.zz + "-" + n).replace(/[^\w]+/g, "-") + ".jpg"), type: "jpeg", quality: 40 }).catch(() => {});
  };
  for (const [n, f] of Object.entries(PUERTAS)) await anota(n, () => f(page));
  await page.reload({ timeout: 20_000 }); await listo(page); await abreAj(page); const raiz = await filasAj(page);
  for (let i = 0; i < raiz.length && Date.now() - t0 < tope; i++) {
    if (NOTOCA.test(raiz[i])) continue; let hijas = [];
    await anota("Ajustes > " + raiz[i], async () => { await abreAj(page); await tocaAj(page, i); await duerme(500); const h = await filasAj(page); if (h.join() !== raiz.join()) hijas = h; });
    for (let j = 0; j < hijas.length && Date.now() - t0 < tope; j++) if (!NOTOCA.test(hijas[j])) await anota("Ajustes > " + raiz[i] + " > " + hijas[j], async () => { await abreAj(page); await tocaAj(page, i); await duerme(600); await tocaAj(page, j); });
  }
  o.__fin = { x: Date.now() - t0 < tope ? "entero" : "CORTADO POR TIEMPO", claves: [] };
  return o;
}
// Lo guardado en las caches, SIN pasar por el worker (un fetch dispararia su refresco por detras y falsearia la medida).
async function guardado(page, dir) {
  const lista = trozos(dir);
  const hay = await page.evaluate(async (l) => { const o = {}; for (const f of l) { const r = await caches.match("./" + f); if (!r) { o[f] = "no"; continue; } const d = await crypto.subtle.digest("SHA-1", await r.arrayBuffer()); o[f] = [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join(""); } return o; }, lista);
  const no = lista.filter((f) => hay[f] === "no"), otra = lista.filter((f) => hay[f] !== "no" && hay[f] !== sha(fs.readFileSync(path.join(dir, f))));
  return "de " + lista.length + " faltan " + no.length + (no.length ? " (" + no.join(",") + ")" : "") + " de otra version " + otra.length + (otra.length ? " (" + otra.join(",") + ")" : "");
}
const cargaTodos = (page) => page.evaluate(async (C) => {
  const nombra = Object.keys(C).filter((f) => document.documentElement.outerHTML.includes('"' + f + '"')), no = [];
  const h = document.documentElement.outerHTML; for (const f of nombra) await trozoCarga(f, (h.match(new RegExp('src: ?"' + f.replace(".", "\\.") + '",comp: ?"([A-Za-z]+)"')) || [])[1] || C[f]).catch(() => no.push(f));
  return nombra.length - no.length + "/" + nombra.length + (no.length ? " NO:" + no.join(",") : "");
}, COMP).catch((e) => "NO " + linea(e).slice(0, 80));
const casos = Array.from({ length: 24 }, (_, i) => ({ de: "p330", modo: "sinred", n: i }));
const G = Number(String(process.env.SPEC).replace("g", ""));
casos.forEach((c, i) => {
  
  const nombre = `HUECO${c.n} ${c.de}>esta ${c.modo}`;
  test(nombre, async ({ context }) => {
    test.setTimeout(1_080_000);
    const s = await servidor(), errores = [], di = (...a) => console.log("R|" + nombre + "|" + a.join(" "));
    const url = s.url, nv = "1.0.2";
    try {
      s.raiz = R[c.de];
      let { page, fallo } = await abre(context, url, errores); if (fallo) throw new Error("BANCO: la primera no abre " + fallo);
      await expect.poll(() => estadoSw(page), { timeout: 25_000 }).toBe("active:activated");
      await page.evaluate(() => { localStorage.setItem("zz_sembrado", "1"); localStorage.setItem("zz_i62_marca", "intacta"); });
      await duerme(3000); await page.close(); await duerme(1000);
      expect(await enLs(context, s, () => {
        for (const k of ["micartera_v3_exp", "micartera_v3"]) { let v; try { v = JSON.parse(localStorage.getItem(k)); } catch (e) { continue; }
          const g = Array.isArray(v) ? v : v && v.expenses; if (g && g.length) { g.push({ ...g[0], id: "zz-centinela", merchant: "Centinela", amount: 4.44 }); localStorage.setItem(k, JSON.stringify(v)); return k; } }
        return null;
      }), "BANCO: no se pudo poner el centinela").toBeTruthy();
      ({ page, fallo } = await abre(context, url, errores)); if (fallo) throw new Error("BANCO: no reabre " + fallo);
      await duerme(3000); const base = await enLs(context, s, leeRetrato);
      expect(base.gastos.some((x) => x.startsWith("Centinela|")), "BANCO: resembrado").toBe(true);
      s.v = nv; s.raiz = R.esta; s.dadas = []; s.cortadas = []; s.urls = [];
      if (c.modo === "textos") {
        // Un arranque con red de la 330 cuando ya esta publicada la nueva, y se corta antes de que el sw.js llegue.
        s.corta = (r) => r === "/sw.js" || r === "/index.html"; await page.close(); await duerme(1000); ({ page, fallo } = await abre(context, url, errores)); await duerme(5000);
        di("TEXTOS dadas", s.dadas.filter((x) => /i18n|ardilla|\.js$/.test(x)).join(",")); s.corta = () => true; await page.close(); await duerme(1500); ({ page, fallo } = await abre(context, url, errores));
        di("TEXTOS sin red ve", fallo || await version(page)); page.zz = "p330-textos";
        const o = await recorre(page, errores, 200_000); for (const [k, a] of Object.entries(o)) if ((a.claves || []).length || a.roto || a.aviso) di("TEXTOS PANTALLA", k, "| claves crudas:", a.claves.join(",") || "-", "| aviso:", a.aviso || "-", "| rota:", !!a.roto, "| ve:", a.x.slice(0, 160));
        di("TEXTOS pantallas", Object.keys(o).length, "datos", compara(base, await enLs(context, s, leeRetrato))); return;
      }
      s.corta = (r) => r !== "/index.html";
      await page.close(); await duerme(1000);
      for (const e of ["", "index.html"]) {
        const u0 = s.urls.length; ({ page, fallo } = await abre(context, s.url + e, errores));
        for (let k = 0; k < 30 && !s.urls.slice(u0).includes("/" + e); k++) await duerme(500);
        await duerme(4000); di("SEC ./" + e, fallo || "la persona ve " + await version(page), "sw", await estadoSw(page), await cachesDe(page)); await page.close(); await duerme(1500);
      }
      di("SEC corte", s.urls.includes("/") && s.urls.includes("/index.html") && s.cortadas.includes("/sw.js") && !s.dadas.includes("/sw.js") ? "hecho" : "NO OCURRIO");
      let base2 = base, hueco = null;
      if (c.modo === "pieza404") {
        // En el hueco, con red, el servidor no tiene dos piezas; luego otra version en su sitio; y al final las buenas. Sin recargar.
        const P = ["/compartido.js", "/calendario-subs.js"]; s.corta = () => true; ({ page, fallo } = await abre(context, url, errores)); page.zz = c.de + "-404";
        s.corta = () => false; s.cambia = (r) => P.includes(r) && { st: 404 };
        const mira2 = async (q) => {
          for (const [n, f] of [["compartido", compartido], ["suscripciones", (p) => secc(p, "subs")]]) {
            await page.reload().catch(() => {}); await listo(page); await page.evaluate(() => { window.__laMisma = 1; }); await f(page); await duerme(6000); const m = await mirada(page);
            di("404", q, n, "ve", await version(page), "| aviso:", m.aviso || "-", "| rota:", !!m.roto, "| pinta:", m.x.slice(0, 200)); await page.screenshot({ path: path.join(SAL, (page.zz + "-" + q + "-" + n) + ".jpg"), type: "jpeg", quality: 40 }).catch(() => {});
          }
        };
        await mira2("404"); s.cambia = (r) => P.includes(r) && { st: 200, tipo: "text/javascript", c: "window.__trozoViejo=1;\n/*mc:1.0.1-otra*/\n" }; await mira2("otra");
        di("404 ejecuta la pieza de otra:", await page.evaluate(() => !!window.__trozoViejo)); s.cambia = null; await page.evaluate(() => window.dispatchEvent(new Event("online"))); await duerme(20_000);
        const m = await mirada(page); di("404 ya hay pieza, sin recargar:", await page.evaluate(() => window.__laMisma === 1), "| aviso:", m.aviso || "-", "| calendario:", await page.evaluate(() => typeof window.CalendarioSubs), "| sw", await estadoSw(page), "| pinta:", m.x.slice(0, 200));
        di("DATOS al final", compara(base, await enLs(context, s, leeRetrato))); return;
      }
      if (c.modo === "sinred") {
        s.corta = () => true; ({ page, fallo } = await abre(context, url, errores));
        di("HUECO abre sin red", fallo || await version(page), "guardado:", await guardado(page, R.esta), "datos", compara(base, await enLs(context, s, leeRetrato)));
        let r = ""; try { await apunta(page); } catch (e) { r = "NO SE PUDO " + linea(e).slice(0, 90); }
        await page.close(); await duerme(1500); ({ page, fallo } = await abre(context, url, errores)); await duerme(1000);
        base2 = await enLs(context, s, leeRetrato) || base; const mas = base2.gastos.filter((x) => !base.gastos.includes(x));
        di("HUECO apunta 73 sin red, cierra y reabre sin red", r || (mas.length === 1 && base.gastos.every((x) => base2.gastos.includes(x)) && !fallo ? "conservado " + mas[0] : "MAL " + mas.join(";") + fallo));
        page.zz = c.de + "-hueco"; if (c.n % 3) { await recorre(page, errores, 100); }
        di("HUECO tras recorrer, datos", compara(base2, await enLs(context, s, leeRetrato)));
        
        await page.addInitScript(() => {
          const t0 = performance.now(), L = window.__l = [], di = (x) => L.push(Math.round(performance.now() - t0) + ":" + x); window.__di = di;
          const de = ServiceWorker.prototype.postMessage; ServiceWorker.prototype.postMessage = function (m) { di("POST " + (typeof m === "string" ? m : "?") + " a " + this.state); return de.apply(this, arguments); };
          const f = window.fetch; window.__rs = []; window.fetch = function (q) { const u = typeof q === "string" ? q : q && q.url; const a = { u, t: Math.round(performance.now() - t0) }; window.__rs.push(a); const p = f.apply(this, arguments); p.then((x) => { a.x = x; a.st = x.status; }, (e) => { a.st = "ERR"; }); return p; };
          navigator.serviceWorker.addEventListener("controllerchange", () => di("controllerchange"));
          window.addEventListener("mc-sw-update", () => di("BOTON")); window.addEventListener("online", () => di("online"));
          navigator.serviceWorker.getRegistration().then((r) => { if (!r) return; const ve = (w, q) => w && w.addEventListener("statechange", () => di(q + " " + w.state)); ve(r.active, "viejo"); ve(r.waiting, "esperaba"); if (r.waiting) di("ya habia uno esperando"); r.addEventListener("updatefound", () => { di("updatefound"); ve(r.installing, "nuevo"); }); });
        });
        await page.reload().catch(() => {}); await listo(page);
        const cdp = await context.newCDPSession(page), t1 = Date.now(), hist = []; cdp.on("ServiceWorker.workerVersionUpdated", (e) => { for (const v of e.versions) hist.push((Date.now() - t1) + ":v" + v.versionId + " " + v.status + "/" + v.runningStatus); }); await cdp.send("ServiceWorker.enable");
        const foto = () => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return JSON.stringify({ medias: window.mcMedias, para: !!window._mcPara, espera: !!window._mcWaiting, reg: !!window._mcReg, habia: window._mcHabiaControl, cajas: (await caches.keys()).map((k) => k.slice(0, 16)), log: window.__l }); }).catch(linea);
        s.corta = () => false; await page.evaluate(() => window.dispatchEvent(new Event("online")));
        const viejo = async () => { const o = []; for (const w of context.serviceWorkers()) { try { const x = await Promise.race([w.evaluate(() => typeof __p === "undefined" ? null : { n: __p.length, sinResp: __p.filter((a) => !a.r), sinEntregar: __p.filter((a) => a.r && !a.h).slice(-12), ult: __p.slice(-14).map((a) => a.u + " " + a.d + " " + a.r + " h" + a.h), redSin: __f.filter((a) => !a.r), ahora: Date.now() }), duerme(3000).then(() => "NO CONTESTA")]); if (x) o.push(x); } catch (e) { o.push(linea(e)); } } return JSON.stringify(o); };
        const sinLeer = () => page.evaluate(() => JSON.stringify(window.__rs.filter((a) => !a.st || (a.x && a.x.body && !a.x.bodyUsed)).map((a) => a.u + " " + a.st + " t" + a.t + (a.x && a.x.body ? " CUERPO SIN LEER" : "")))).catch(linea);
        const est = async () => (await estadoSw(page)) + (await page.evaluate(() => window.mcMedias) ? " medias" : "");
        let tardo = -1; const v0 = Date.now(); while (Date.now() - v0 < 30_000) { await duerme(500); if (await est() === "active:activated") { tardo = Date.now() - v0; break; } }
        di("RESULTADO", tardo < 0 ? "ATASCADA 30 s" : "completa en " + tardo + " ms", await foto()); di("GUARDADO", await guardado(page, R.esta), "medias", await page.evaluate(() => window.mcMedias));
        di("PAGINA sin leer", await sinLeer(), "| todas", await page.evaluate(() => window.__rs.map((a) => a.u + " " + a.st + (a.x ? a.x.bodyUsed : "")).join(" ; ").slice(0, 900)));
        if (tardo < 0) {
          di("CDP", hist.join(" ").slice(-1200)); di("VIEJO 30", await viejo());
          await duerme(30_000); di("VIEJO 60", await est(), await viejo());
          await page.evaluate(() => { for (const a of window.__rs) if (a.x && a.x.body && !a.x.bodyUsed) a.x.body.cancel(); }); await duerme(8000); di("PASO1 tras soltar cuerpos sin leer", await est());
          await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); if (r.waiting) r.waiting.postMessage("skipWaiting"); }); await duerme(8000); di("PASO2 tras repetir skipWaiting", await est());
          await cdp.detach().catch(() => {}); await duerme(35_000); di("PASO3 sin CDP mio", await est());
          if (c.n % 2) { await page.reload().catch(() => {}); await duerme(10_000); di("PASO4 tras recargar", await est()); }
          const v1 = Date.now(); while (Date.now() - v1 < 1_000 && (await est()).includes("waiting")) await duerme(3000); di("FINAL a los", Math.round((Date.now() - v0) / 1000), "s", await est(), await viejo());
        }
        return;
      } else {
        s.corta = () => false; ({ page, fallo } = await abre(context, url, errores)); await duerme(1500);
        di("CONRED tercera apertura", fallo || await version(page), "sw", await estadoSw(page), "guardado:", await guardado(page, R.esta)); await duerme(15_000);
        di("CONRED la misma, 15 s despues, sin tocar", await version(page), "sw", await estadoSw(page), "guardado:", await guardado(page, R.esta));
      }
      di("CON RED toca las pantallas (1a vez)", await cargaTodos(page)); await duerme(4000); di("CON RED toca otra vez", await cargaTodos(page), "guardado:", await guardado(page, R.esta));
      for (let n = 1, e = ""; n <= 3 && !/^active:activated$/.test(e) || n === 1; n++) { await page.close(); await duerme(2000); ({ page, fallo } = await abre(context, url, errores)); await duerme(4000); e = await estadoSw(page); di("CON RED reapertura", n, fallo || await version(page), "sw", e, await cachesDe(page), "guardado:", await guardado(page, R.esta), "pantallas", await cargaTodos(page)); }
      s.corta = () => true; await page.close(); await duerme(2000); ({ page, fallo } = await abre(context, url, errores));
      di("SANA sin red", fallo || await version(page), "pantallas", await cargaTodos(page), "datos", compara(base2, await enLs(context, s, leeRetrato)));
      if (hueco) {
        page.zz = c.de + "-sana"; const sana = await recorre(page, errores, 240_000), q = (x) => String(x || "").replace(/\d+/g, "#").slice(0, 600); let ig = 0;
        for (const k of Object.keys(hueco)) {
          const a = hueco[k], b = sana[k] || { x: "SIN REFERENCIA", claves: [] };
          const nuevas = a.claves.filter((x) => !b.claves.includes(x));
          if (q(a.x) === q(b.x) && a.aviso === b.aviso && !a.roto && !nuevas.length && !a.no && !(a.err || []).length) { ig++; continue; }
          di("PANTALLA", k, "| aviso:", a.aviso || "-", "| rota:", !!a.roto, "| claves crudas:", nuevas.join(",") || "-", "| error:", (a.err || []).join(" ~ ") || "-", a.no ? "| no se pudo: " + a.no : "", "| ve:", a.x.slice(0, 130), "| sana (aviso " + (b.aviso || "-") + (b.no ? " no: " + b.no : "") + "):", b.x.slice(0, 130));
        }
        di("PANTALLAS iguales a la sana:", ig, "de", Object.keys(hueco).length, "| recorrido", hueco.__fin.x, sana.__fin.x);
      }
      di("DATOS al final", compara(base2, await enLs(context, s, leeRetrato)));
    } finally { await context.close(); await s.cierra(); }
  });
});
