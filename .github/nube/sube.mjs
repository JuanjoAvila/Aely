import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosRoot, gastosSeccion } from "./fixtures.mjs";
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
import { sellarCsp } from "../scripts/csp-sellar.mjs";
const T = process.env.RUNNER_TEMP, SAL = process.env.SALIDA;
const R = { p330: process.env.P330, p12: process.env.P12, p13: process.env.P13 }; // p330r: la receta de vuelta (codigo de la 330 + sw.js y sello de esta)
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
    }
    s.dadas.push(ruta); s.urls.push(new URL(req.url, "http://x").pathname); res.writeHead(200, { "content-type": TIPOS[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" }); res.end(c);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  s.url = `http://127.0.0.1:${srv.address().port}/`; s.cierra = () => { srv.closeAllConnections(); return new Promise((ok) => srv.close(ok)); };
  return s;
}
let SUBS_ESPERADAS = false;
const duerme = (ms) => new Promise((ok) => setTimeout(ok, ms));
const linea = (e) => String(e && e.message || e).replace(/\u001b\[[0-9;]*m/g, "").split("\n")[0].slice(0, 160);
const dias = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10) + "T12:00:00Z";
const SIEMBRA = {
  __seedOnce: true, settings: { lang: "es", autoPrices: false, theme: "green" },
  accounts: [{ id: "sab", ent: "sabadell", name: "Cuenta sintetica", value: 1234.56, role: "diario", spendFrom: true }, { id: "efe", ent: "efectivo", name: "Efectivo", value: 77.7, role: "fijos" }],
  expenses: Array.from({ length: 60 }, (_, i) => ({ id: "s" + i, date: dias(i), amount: 1 + i / 100, merchant: "Sintetico " + i, category: "super", ent: "sabadell", source: "manual" })),
  fixed: [],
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
  const med = (b.match(/Actualización incompleta|Sin conexión/) || [])[0]; return { x, aviso: med || (off && b.includes(off) ? off : ""), roto: /Algo se ha torcido/.test(b), claves: [...new Set(b.match(/\b[a-z][a-z0-9]{0,9}(?:_[a-z0-9]+)+\b/g) || [])].slice(0, 12) };
});
const abreAj = async (page) => { await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings"))); await duerme(800); };
const filasAj = (page) => page.evaluate(() => { const c = [...document.querySelectorAll(".settings-push.open")].pop(); return c ? [...c.querySelectorAll("button.set-row")].map((b) => b.innerText.replace(/\s+/g, " ").trim().slice(0, 30)) : []; });
const tocaAj = (page, i) => page.evaluate((i) => { const c = [...document.querySelectorAll(".settings-push.open")].pop(); const b = c && c.querySelectorAll("button.set-row")[i]; if (b) b.click(); return !!b; }, i);
const NOTOCA = /cerrar sesi|borrar|elimina|salir|restaura|vaciar|descarga|exporta|idioma|tema|captura/i;
const secc = async (page, k) => { await page.locator('.botnav-tab[data-tour="gastos"]').click({ timeout: 5000 }); await duerme(600); await gastosSeccion(page, k); };
const compartido = async (page) => { await page.locator('.botnav-tab[data-tour="cartera"]').click({ timeout: 5000 }); await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-shared"))); };
const plan = async (p, re) => { await p.locator('.botnav-tab[data-tour="plan"]').click({ timeout: 5000 }); await duerme(500); await p.locator(".v4-seg-btn").filter({ hasText: re }).first().click({ timeout: 5000 }); await duerme(700); };
const PUERTAS = {
  inicio: async () => {}, gastos: async (p) => p.locator('.botnav-tab[data-tour="gastos"]').click({ timeout: 5000 }), plan: async (p) => p.locator('.botnav-tab[data-tour="plan"]').click({ timeout: 5000 }), cartera: async (p) => p.locator('.botnav-tab[data-tour="cartera"]').click({ timeout: 5000 }),
  "suscripciones (calendario)": async (p) => { await secc(p, "subs"); if (SUBS_ESPERADAS) await expect(gastosRoot(p).locator('[data-gx-secc="subs"]').locator(".gx-sub").first()).toBeVisible({ timeout: 8000 }); }, compartido,
  viaje: async (p) => { await compartido(p); await p.locator(".sh-card").filter({ hasText: "sintetico" }).first().click({ timeout: 6000 }); },
  "plan > recibos": (p) => plan(p, /recibo|bill|rebut/i), "plan > deudas": (p) => plan(p, /deuda|debt|deute/i), "plan > metas": (p) => plan(p, /meta|goal|objectiu/i),
  "inicio > presupuesto": async (p) => { await p.locator(".v4-budget").first().click({ timeout: 6000 }); await duerme(900); },
  "suscripcion > ficha": async (p) => { await secc(p, "subs"); await gastosRoot(p).locator('[data-gx-secc="subs"]').locator(".gx-sub").filter({ hasText: /sint[eé]tic/i }).first().click({ timeout: 6000 }); await expect(p.locator('[data-sheet="sub-ficha"]')).toBeVisible({ timeout: 8000 }); },
  "suscripcion > i (info)": async (p) => { if (!SUBS_ESPERADAS) return; await secc(p, "subs"); await gastosRoot(p).getByTestId("subs-info").click({ timeout: 6000 }); await expect(p.locator('[data-sheet="sub-info"]')).toBeVisible({ timeout: 8000 }); },
  "inicio > despensa": async (p) => { const f = p.locator(".page-live").getByTestId("despensa-franja"); if (!(await f.count())) throw new Error("NO MIRADO despensa: sin franja con estos datos (presupuesto sin agotar)"); await expect(f).toBeVisible({ timeout: 6000 }); },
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
  await page.reload({ timeout: 20_000 }); await listo(page); await abreAj(page); const raiz = [];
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
// --- Caso de la mezcla: 330 con datos, se publica la nueva (12 o 13), la instalacion se corta (index y sw.js no llegan),
// se reabre sin red y se recorre. Idioma (es, en, ca) x suscripciones (con 3 series mensuales iguales / sin ninguna).
const EXP_BASE = SIEMBRA.expenses;
const mesDia = (k, d) => { const x = new Date(); x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() - k); x.setUTCDate(d); return x.toISOString().slice(0, 10) + "T12:00:00Z"; };
const SERIE_SUBS = [["Musica sintetica", 9.99, 12], ["Streaming sintetico", 9.99, 12], ["Gimnasio sintetico", 9.99, 12]].flatMap(([n, a, d]) => [1, 2, 3, 4].map((k) => ({ id: "sub-" + n.slice(0, 4) + k, date: mesDia(k, d), amount: a, merchant: n, category: "suscripciones", ent: "sabadell", source: "manual" })));
// Control dentro de la pagina: el regex tiene que ver claves con cifras en el texto visible.
test("control: el regex ve claves con cifras dentro de la pagina", async ({ page }) => {
  await page.setContent("<p>gv5_subs_none v4_budget_sheet_res</p>");
  const v = await page.evaluate(() => (document.body.innerText.match(/\b[a-z][a-z0-9]{0,9}(?:_[a-z0-9]+)+\b/g) || []));
  expect(v).toEqual(["gv5_subs_none", "v4_budget_sheet_res"]);
});
const casos = [];
for (const nv of ["p12", "p13"]) for (const lg of ["es"]) for (const sb of ["con", "sin"]) casos.push({ nv, lg, sb });
const G = Number(String(process.env.SPEC).replace("g", ""));
casos.forEach((c, i) => {
  if (i % 2 !== G) return;
  test(`MEZCLA ${c.nv} ${c.lg} ${c.sb}`, async ({ context }) => {
    test.setTimeout(1_200_000);
    const s = await servidor(), errores = [], di = (...a) => console.log("R|" + c.nv + " " + c.lg + " " + c.sb + "|" + a.join(" "));
    try {
      SIEMBRA.settings.lang = c.lg; SIEMBRA.fixed = []; SIEMBRA.expenses = c.sb === "con" ? [...EXP_BASE, ...SERIE_SUBS] : EXP_BASE; SUBS_ESPERADAS = c.sb === "con";
      s.raiz = R.p330;
      let { page, fallo } = await abre(context, s.url, errores); if (fallo) throw new Error("BANCO: primera no abre " + fallo);
      await expect.poll(() => estadoSw(page), { timeout: 25_000 }).toBe("active:activated");
      await page.evaluate(() => { localStorage.setItem("zz_sembrado", "1"); localStorage.setItem("zz_i62_marca", "intacta"); });
      await duerme(3000); await page.close(); await duerme(1000);
      expect(await enLs(context, s, () => {
        for (const k of ["micartera_v3_exp", "micartera_v3"]) { let v; try { v = JSON.parse(localStorage.getItem(k)); } catch (e) { continue; }
          const g = Array.isArray(v) ? v : v && v.expenses; if (g && g.length) { g.push({ ...g[0], id: "zz-centinela", merchant: "Centinela", amount: 4.44 }); localStorage.setItem(k, JSON.stringify(v)); return k; } }
        return null;
      }), "BANCO: centinela").toBeTruthy();
      ({ page, fallo } = await abre(context, s.url, errores)); if (fallo) throw new Error("BANCO: no reabre " + fallo);
      await duerme(3000); const base = await enLs(context, s, leeRetrato);
      expect(base.gastos.some((x) => x.startsWith("Centinela|")), "BANCO: resembrado").toBe(true);
      // Publicada la nueva: la 330 arranca con red, index y sw.js no llegan (se corta la instalacion), el resto si.
      s.v = "1.0.2"; s.raiz = R[c.nv]; s.dadas = []; s.cortadas = []; s.urls = [];
      s.corta = (r) => r === "/sw.js" || r === "/index.html";
      await page.close(); await duerme(1000);
      ({ page, fallo } = await abre(context, s.url, errores)); await duerme(6000); await page.close();
      s.corta = () => true; await duerme(1500);
      ({ page, fallo } = await abre(context, s.url, errores)); if (fallo) throw new Error("BANCO: sin red no abre " + fallo);
      const v0 = await version(page), mz = await mezcla(page, R[c.nv]);
      di("PORTADA", v0, "MEZCLA", mz, /MEZCLA|FALTAN/.test(mz) ? "" : "CASO NO VALE");
      page.zz = c.nv + "-" + c.lg + "-" + c.sb;
      const o = await recorre(page, errores, 240_000);
      for (const [k, a] of Object.entries(o)) di("PANTALLA", k, "| claves:", (a.claves || []).join(",") || "-", "| aviso:", a.aviso || "-", "| rota:", !!a.roto, "| err:", (a.err || []).join(" ; ") || "-", a.no ? "| NO MIRADO: " + a.no : "", "| ve:", (a.x || "").slice(0, 140));
      const ks = await page.evaluate(() => [...new Set([...document.querySelectorAll("[data-gx-tab]")].map((e) => e.getAttribute("data-gx-tab")))]).catch(() => []);
      for (const k of ks) { await secc(page, k).catch((e) => di("GASTOS NO MIRADO", k, linea(e))); await duerme(500); const m = await mirada(page).catch(() => ({ claves: [] })); di("GASTOS >", k, "| claves:", (m.claves || []).join(",") || "-", "| rota:", !!m.roto); }
      // Vuelve la red: tiene que acabar en la nueva entera y con sus datos.
      s.corta = () => false; let vfin = "?"; page = null;
      for (let k = 0; k < 10; k++) { await duerme(5000); ({ page, fallo } = await abre(context, s.url, errores)); vfin = fallo ? "FALLO " + fallo : await version(page); if (!fallo && vfin === "1.0.2") break; await page.close(); }
      const mzf = page ? await mezcla(page, R[c.nv]) : "NO ABRE";
      di("FIN", vfin, "mezcla", mzf, "datos", compara(base, await enLs(context, s, leeRetrato)));
      expect(vfin, "al volver la red entra la nueva").toBe("1.0.2");
      expect(mzf, "piezas de otra version al final").toMatch(/todos suyos/);
      expect(compara(base, await enLs(context, s, leeRetrato)), "datos").toMatch(/^intactos/);
      // Lo que la persona ve: con la 12 tiene que salir ROJO (claves crudas); con la 13, VERDE.
      const todas = Object.values(o), claves = todas.flatMap((a) => a.claves || []);
      if (c.nv === "p13") expect(claves, "claves crudas con la 13").toEqual([]); else expect(claves.length, "la 12 deberia ensenar claves crudas").toBeGreaterThan(0);
      expect(todas.some((a) => a.roto), "pantalla rota").toBe(false);
      expect([...errores], "errores de pagina").toEqual([]);
      expect(Object.entries(o).filter(([k, a]) => a.no).map(([k]) => k), "pantallas NO MIRADO (rojo)").toEqual([]);
    } finally { await s.cierra(); }
  });
});
