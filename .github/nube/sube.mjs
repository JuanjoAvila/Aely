import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
import { sellarCsp } from "../scripts/csp-sellar.mjs";
const T = process.env.RUNNER_TEMP, SAL = process.env.SALIDA;
const R = { p330: T + "/p330/public", p343: T + "/p343/public", p356: T + "/p356/public", p357: T + "/p357/public", p358: T + "/p358/public", p359: T + "/p359/public", esta: path.resolve("public"), p330r: T + "/p330r/public" }; // p330r: la receta de vuelta (codigo de la 330 + sw.js y sello de esta)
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
const PANTALLAS = {
  ayuda: async (page) => { await page.locator(".page-live .ardilla").click({ timeout: 8000 }); await expect(page.locator('[data-sheet="help"]')).toBeVisible({ timeout: 10_000 }); },
  conversor: async (page) => {
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
    const a = page.locator(".settings-push.open");
    await a.locator("button.set-row").filter({ hasText: /Dinero/ }).first().click({ timeout: 8000 });
    await a.locator("button.set-row").filter({ hasText: /Conversor/ }).first().click({ timeout: 8000 });
    await expect(page.getByRole("button", { name: "€ EUR", exact: true }).first()).toBeVisible({ timeout: 10_000 });
  },
  informe: async (page) => {
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
    const fila = page.locator(".set-row", { hasText: "Informe del mes" }).first();
    if (!(await fila.isVisible().catch(() => false))) await page.locator(".settings-push.open button.set-row").filter({ hasText: /Dinero|Datos/ }).first().click({ timeout: 5000 }).catch(() => {});
    await fila.click({ timeout: 8000 });
    await expect(page.locator(".askback.ask-preview img.ask-img")).toBeVisible({ timeout: 10_000 });
  },
};
async function pantallas(page) {
  const o = [];
  for (const [n, f] of Object.entries(PANTALLAS)) {
    try { await page.reload({ timeout: 20_000 }); await listo(page); await f(page); o.push(n + "=si"); } catch (e) { o.push(n + "=NO(" + linea(e).slice(0, 60) + ")"); }
  }
  return o.join(" ");
}

// TODAS: recorre las cuatro pestanas, los apartados de Plan y cada fila de Ajustes (dos niveles) y apunta lo que avisa de conexion o se rompe. Y carga con el
// cargador de la app cada trozo que esa portada nombra: tiene que traer su pantalla.
const COMP = { "paneles.js": "AvisosHoja", "tour.js": "TourGuiado", "panel-beta.js": "BetaReviewHoja", "compartido.js": "Shared", "copias.js": "CopiasVisor", "conversor.js": "CurConverterHoja", "import-banco.js": "BankHistoryImport", "import-hoja.js": "HojaImport", "compartir-datos.js": "CompartirDatosHoja", "viaje.js": "ViajeHoja", "despensa.js": "mcDespensa", "calendario-subs.js": "CalendarioSubs" };
async function todas(page) {
  const mal = [], n = { filas: 0 }; let donde = "";
  const mira = async (d) => { donde = d; const x = await page.evaluate(() => { const b = document.body.innerText; return (b.match(/Sin conexi[oó]n[^\n]{0,40}|Algo se ha torcido|Con[eé]ctate[^\n]{0,40}/) || [])[0] || ""; }); if (x) mal.push(d + ":" + x); };
  try {
    await page.reload({ timeout: 20_000 }); await listo(page);
    for (const p of ["inicio", "gastos", "plan", "cartera"]) {
      await page.locator(`.botnav [data-tour="${p}"]`).first().click({ timeout: 5000 }); await duerme(450); await mira(p);
      if (p === "plan") for (let i = 0, k = await page.locator(".page-live .v4-seg-btn").count(); i < k; i++) { await page.locator(".page-live .v4-seg-btn").nth(i).click({ timeout: 3000 }).catch(() => {}); await duerme(500); await mira("plan" + i); }
    }
    const NO = /cerrar sesi|borrar|elimina|salir|restaura|vaciar|descarga|exporta|idioma|tema|captura/i;
    const visibles = () => page.evaluate(() => { const c = [...document.querySelectorAll(".settings-push.open")].pop(); return c ? [...c.querySelectorAll("button.set-row")].map((b, i) => [i, b.innerText.replace(/\s+/g, " ").trim().slice(0, 40)]) : []; });
    const toca = (i) => page.evaluate((i) => { const c = [...document.querySelectorAll(".settings-push.open")].pop(); const b = c && c.querySelectorAll("button.set-row")[i]; if (b) b.click(); return !!b; }, i);
    const abreAj = async () => { await page.reload({ timeout: 20_000 }); await listo(page); await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings"))); await duerme(500); };
    await abreAj(); const raiz = (await visibles()).filter((x) => !NO.test(x[1]));
    for (const [i, t] of raiz) {
      await abreAj(); if (!(await toca(i))) { mal.push("no se toca " + t); continue; }
      await duerme(600); n.filas++; await mira("aj/" + t);
    }
    n.ajustes = raiz.length;
  } catch (e) { mal.push("RECORRIDO en " + donde + ": " + linea(e).slice(0, 80)); }
  let carga = "?";
  try {
    await page.reload({ timeout: 20_000 }); await listo(page);
    carga = await page.evaluate(async (C) => {
      const nombra = Object.keys(C).filter((f) => document.documentElement.outerHTML.includes('"' + f + '"')), no = [];
      const h = document.documentElement.outerHTML; for (const f of nombra) await trozoCarga(f, (h.match(new RegExp('src: ?"' + f.replace(".", "\\.") + '",comp: ?"([A-Za-z]+)"')) || [])[1] || C[f]).catch(() => no.push(f));
      return nombra.length - no.length + "/" + nombra.length + (no.length ? " NO:" + no.join(",") : "");
    }, COMP);
  } catch (e) { carga = "NO " + linea(e).slice(0, 80); }
  return "TODAS filas=" + n.filas + "/" + n.ajustes + " trozos=" + carga + (mal.length ? " MAL " + mal.slice(0, 5).join(" ; ") : " sin avisos");
}
// Apuntar un gasto sin red con los botones de verdad.
async function apunta(page) {
  await page.reload({ timeout: 20_000 }); await listo(page);
  await page.locator(".botnav-fab").click({ timeout: 5000 }); await expect(page.locator(".v4-sheet")).toBeVisible(); await duerme(700);
  await page.locator(".v4-keys button").filter({ hasText: /^7$/ }).first().click(); await page.locator(".v4-keys button").filter({ hasText: /^3$/ }).first().click();
  await page.locator(".v4-exp-sheet > .v4-cta").click({ timeout: 6000 }); await duerme(2500);
}
const casos = [], mete = (grupo, pasos, corte, entrada = "index.html") => casos.push({ grupo, pasos, corte, entrada });
const DE = PROD ? ["p330", "p343"] : ["p330", "p343", "p356", "p357", "p358", "p359"];
for (const corte of ["antes", "instala"]) for (const e of ["", "index.html"]) { for (const de of DE) mete("IDA", [de, "esta"], corte, e); mete("VUELTA", ["p330", "esta", "p330r"], corte, e); }
// Las dos portadas ya nuevas. dos-sw: el sw.js nuevo llega y se corta su paquete. dos-nada: ni el sw.js llega (el hueco).
for (const e of ["", "index.html"]) for (const de of DE) { mete("DOS", [de, "esta"], "dos-sw", e); mete("DOS", [de, "esta"], "dos-nada", e); }
mete("DOS", ["p330", "esta"], "dos-nada-reabre", "");
for (const k of ["404raiz", "404pieza", "htmlpieza", "viejapieza", "404icono"]) { mete("FALTA", ["p330", "esta"], k); if (/404raiz|404pieza/.test(k)) mete("FALTA", ["p330", "esta", "p330r"], k); }
const G = Number(String(process.env.SPEC).replace("g", ""));
// Lo que manda, primero: dos portadas, 404, 330 a esta y vuelta.
const pri = (c) => (c.grupo === "DOS" ? 0 : c.grupo === "FALTA" ? 1 : c.grupo === "VUELTA" || c.pasos[0] === "p330" ? 2 : 3);
casos.sort((a, b) => pri(a) - pri(b));
casos.forEach((c, i) => {
  if (i % 12 !== G) return;
  const nombre = `${c.grupo} ${c.pasos.join(">")} corte=${c.corte} ./${c.entrada}`;
  test(nombre, async ({ context }) => {
    test.setTimeout(900_000);
    const s = await servidor(), url = s.url + c.entrada, errores = [], di = (...a) => console.log("R|" + nombre + "|" + a.join(" "));
    try {
      s.raiz = R[c.pasos[0]];
      let { page, fallo } = await abre(context, url, errores); if (fallo) throw new Error("BANCO: la primera no abre " + fallo);
      await expect.poll(() => estadoSw(page), { timeout: 25_000 }).toBe("active:activated");
      await page.evaluate(() => { localStorage.setItem("zz_sembrado", "1"); localStorage.setItem("zz_i62_marca", "intacta"); });
      await duerme(3000); await page.close(); await duerme(1000);
      // Centinela puesto con la app cerrada: si una pestana resiembra, desaparece y se ve.
      expect(await enLs(context, s, () => {
        for (const k of ["micartera_v3_exp", "micartera_v3"]) { let v; try { v = JSON.parse(localStorage.getItem(k)); } catch (e) { continue; }
          const g = Array.isArray(v) ? v : v && v.expenses; if (g && g.length) { g.push({ ...g[0], id: "zz-centinela", merchant: "Centinela", amount: 4.44 }); localStorage.setItem(k, JSON.stringify(v)); return k; } }
        return null;
      }), "BANCO: no se pudo poner el centinela").toBeTruthy();
      ({ page, fallo } = await abre(context, url, errores)); if (fallo) throw new Error("BANCO: no reabre " + fallo);
      await duerme(3000);
      const base = await enLs(context, s, leeRetrato);
      expect(base.gastos.some((x) => x.startsWith("Centinela|")), "BANCO: resembrado").toBe(true);
      expect(base.gastos.length).toBe(61);
      di("BASE", "g=" + base.gastos.length, "cuentas=" + base.cuentas.length, "metas=" + base.metas.length, base.claves.join(" "));

      // Pasos intermedios, con red: se deja cada version entera y activada.
      for (let k = 1; k < c.pasos.length - 1; k++) {
        s.v = "1.0." + (k + 1); s.raiz = R[c.pasos[k]]; let n = 0;
        do { await page.close(); await duerme(2000); ({ page, fallo } = await abre(context, url, errores)); n++; if (fallo) throw new Error("con red, a " + c.pasos[k] + " no abre: " + fallo); await expect.poll(() => estadoSw(page), { timeout: 25_000 }).toMatch(/^(waiting,)?active:activated$/); await duerme(3000); } while (await version(page) !== s.v && n < 4);
        di("PREVIO", c.pasos[k], "entra a la apertura", n, "ve", await version(page), "datos", compara(base, await enLs(context, s, leeRetrato)));
        await expect.poll(() => estadoSw(page), { timeout: 25_000 }).toBe("active:activated");
      }

      const destino = c.pasos.at(-1), nv = "1.0." + c.pasos.length, antes = "1.0." + (c.pasos.length - 1);
      const dirDe = (v) => (v === nv ? R[destino] : R[c.pasos[Number(String(v).split(".")[2]) - 1]] || R[destino]);
      s.v = nv; s.raiz = R[destino]; s.dadas = []; s.cortadas = []; s.urls = [];
      const dos = c.corte.startsWith("dos"), falta = c.grupo === "FALTA", otra = c.entrada ? "" : "index.html", PIEZA = "/import-hoja.js";
      const trasSw = () => { const i = s.dadas.indexOf("/sw.js"); return i >= 0 && s.dadas.slice(i).includes("/index.html"); };
      if (falta) {
        const vieja = fs.readFileSync(path.join(R[c.pasos.at(-2)], PIEZA));
        s.cambia = (r) => (c.corte === "404raiz" ? r === "/index.html" && s.dadas.includes("/sw.js") && { st: 404 }
          : c.corte === "404icono" ? r === "/icon-512.png" && { st: 404 }
          : r === PIEZA && (c.corte === "404pieza" ? { st: 404 } : { st: 200, tipo: "text/javascript", c: c.corte === "viejapieza" ? vieja : "<!doctype html><title>no</title>" }));
      } else s.corta = dos ? (r) => r !== "/index.html" && !(c.corte === "dos-sw" && r === "/sw.js")
        : c.corte === "antes" ? (r) => r === "/sw.js" || s.dadas.includes("/index.html") : (r) => r !== "/sw.js" && trasSw();
      let hecho;
      if (dos) {
        // Como lo haria la persona: abre por una puerta, cierra, abre por la otra. Sin forzar nada.
        await page.close(); await duerme(1000);
        for (const e of [c.entrada, otra]) {
          const u0 = s.urls.length, quiere = "/" + e;
          ({ page, fallo } = await abre(context, s.url + e, errores));
          for (let k = 0; k < 30 && !s.urls.slice(u0).includes(quiere); k++) await duerme(500);
          await duerme(4000);
          di("PUERTA ./" + e, fallo || "abre " + await version(page), "sw", await estadoSw(page), "|", await cachesDe(page));
          await page.close(); await duerme(1500);
          if (c.corte === "dos-nada-reabre" && e === c.entrada) { ({ page, fallo } = await abre(context, s.url + e, errores)); await duerme(3000); di("REABRE", fallo || await version(page), await cachesDe(page)); await page.close(); await duerme(1500); }
        }
        hecho = () => s.urls.includes("/") && s.urls.includes("/index.html") && (c.corte === "dos-sw" ? s.dadas.includes("/sw.js") : s.cortadas.includes("/sw.js"));
        page = await context.newPage(); await page.goto(s.url + "__ls.html").catch(() => {});
      } else {
        await page.reload().catch(() => {}); await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); }).catch(() => {});
        hecho = () => (falta ? s.cortadas.length > 0 : c.corte === "antes" ? s.cortadas.includes("/sw.js") : trasSw() && s.cortadas.length > 0);
        for (let k = 0; k < 40 && !hecho(); k++) await duerme(500);
        await duerme(falta ? 6000 : 2500);
      }
      di("CORTE", hecho() ? "hecho" : "NO OCURRIO", "dadas=" + s.dadas.length + " sw.js=" + +s.dadas.includes("/sw.js") + " index=" + +s.dadas.includes("/index.html"), "cortadas=" + s.cortadas.length, [...new Set(s.cortadas)].slice(0, 4).join(","), "| sw", await estadoSw(page), "|", await cachesDe(page));

      s.corta = () => true; await page.close(); await duerme(2000);
      ({ page, fallo } = await abre(context, url, errores));
      const noAbre = !!fallo;
      if (noAbre) {
        di("SINRED NO ABRE", fallo, JSON.stringify(await queSeVe(page)), "sw", await estadoSw(page), "|", await cachesDe(page));
        await page.screenshot({ path: path.join(SAL, nombre.replace(/[^\w]+/g, "-") + ".png") }).catch(() => {});
      } else {
        const v = await version(page);
        di("SINRED abre", v, v === antes ? "(la de antes)" : v === nv ? "(la nueva)" : "(OTRA)", "sw", await estadoSw(page), await mezcla(page, dirDe(v)));
        di("SINRED pantallas", await pantallas(page)); di("SINRED", await todas(page));
      }
      di("SINRED datos", compara(base, await enLs(context, s, leeRetrato)));

      if (dos) {
        const p2 = await abre(context, s.url + otra, errores);
        di("SINRED la otra puerta", p2.fallo ? "NO ABRE " + p2.fallo + JSON.stringify(await queSeVe(p2.page)) : await version(p2.page), p2.fallo ? "" : await mezcla(p2.page, dirDe(await version(p2.page)))); await p2.page.close();
      }
      s.corta = () => false; s.cambia = null;
      if (noAbre) {
        let solo = false; try { await page.waitForFunction(() => !document.getElementById("mc-load") && document.querySelector(".botnav"), null, { timeout: 20_000 }); solo = true; } catch (e) {}
        di("VUELVE LA RED sin tocar:", solo ? "abre sola " + await version(page) : "sigue igual " + JSON.stringify(await queSeVe(page)));
      }
      let n = 0, v = "";
      do {
        await page.close(); await duerme(2000); ({ page, fallo } = await abre(context, url, errores)); n++;
        if (fallo) { di("CONRED apertura", n, "NO ABRE", fallo, JSON.stringify(await queSeVe(page))); v = ""; await duerme(5000); continue; }
        await expect.poll(() => estadoSw(page), { timeout: 25_000 }).toMatch(/activated/).catch(() => {});
        await duerme(3000); v = await version(page); di("CONRED apertura", n, "ve", v, "sw", await estadoSw(page));
      } while (v !== nv && n < 4);
      di("CONRED", v === nv ? "entra la nueva a la apertura " + n : "NO ENTRA en 4 aperturas, ve " + v);
      di("CONRED datos", compara(base, await enLs(context, s, leeRetrato)));
      s.corta = () => true; await page.close(); await duerme(2000); ({ page, fallo } = await abre(context, url, errores));
      if (fallo) di("FINAL sinred NO ABRE", fallo, JSON.stringify(await queSeVe(page)), await cachesDe(page));
      else { const w = await version(page); di("FINAL sinred ve", w, await mezcla(page, w === nv ? R[destino] : dirDe(w)), await pantallas(page)); di("FINAL", await todas(page)); }
      di("FINAL datos", compara(base, await enLs(context, s, leeRetrato)));
      if (!fallo) {
        let r = ""; try { await apunta(page); } catch (e) { r = "NO SE PUDO " + linea(e).slice(0, 90); }
        await page.close(); await duerme(1500); ({ page, fallo } = await abre(context, url, errores));
        const fin = await enLs(context, s, leeRetrato), mas = fin ? fin.gastos.filter((x) => !base.gastos.includes(x)) : [];
        di("APUNTA sin red y reabre", r || (mas.length === 1 && base.gastos.every((x) => fin.gastos.includes(x)) && !fallo ? "conservado " + mas[0] : "MAL " + mas.join(" ; ") + fallo));
      }
      di("ERRORES", [...new Set(errores)].slice(0, 4).join(" ~ ") || "ninguno");
    } finally { await context.close(); await s.cierra(); }
  });
});
