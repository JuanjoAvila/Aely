import { test } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
import { sellarCsp } from "../scripts/csp-sellar.mjs";
const T = process.env.RUNNER_TEMP, SAL = process.env.SALIDA, MQ = process.env.SPEC || "g0";
const D = { v330: T + "/p330/public", cand: path.resolve("public"), ctrl: T + "/p330b/public" };
// Control: la misma 330 publicada con otro numero (su propio sw.js). Dice que habria pasado sin los cambios.
function control() {
  if (fs.existsSync(D.ctrl + "/.listo")) return;
  const tmp = D.ctrl + "-" + process.pid; fs.cpSync(D.v330, tmp, { recursive: true });
  const sw = tmp + "/sw.js"; fs.writeFileSync(sw, fs.readFileSync(sw, "utf8").replace(/const VERSION ?= ?"[^"]+"/, 'const VERSION="4.26.343-2026-12-25-control"'));
  const ix = tmp + "/index.html"; fs.writeFileSync(ix, sellarCsp(fs.readFileSync(ix, "utf8").replace(/APP_VERSION: ?"[^"]*"/, 'APP_VERSION:"4.26.343"')).html);
  fs.writeFileSync(tmp + "/.listo", "1"); try { fs.renameSync(tmp, D.ctrl); } catch (e) {}
}
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
const sha = (b) => crypto.createHash("sha1").update(b).digest("hex");
// Como GitHub Pages: subcarpeta /Aely/, max-age=600 y ETag.
async function servidor() {
  const s = { dir: D.v330, caido: false, falla: () => false, cambia: () => null, cortadas: new Set() };
  const srv = http.createServer((req, res) => {
    let ruta = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (ruta === "/__ls") { res.writeHead(200, { "content-type": "text/html", "cache-control": "no-store" }); res.end("<title>ls</title>"); return; }
    if (s.caido) { req.socket.destroy(); return; }
    if (!ruta.startsWith("/Aely/")) { res.writeHead(404); res.end(); return; }
    ruta = ruta.slice(6); if (ruta === "" || ruta.endsWith("/")) ruta += "index.html";
    if (s.falla(ruta)) { s.cortadas.add(ruta); req.socket.destroy(); return; }
    const x = s.cambia(ruta);
    let c;
    if (x) { if (x.st !== 200) { res.writeHead(x.st, { "content-type": "text/html" }); res.end("<h1>no</h1>"); return; } c = x.c; }
    else { const f = path.join(s.dir, ruta); if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; } c = fs.readFileSync(f); }
    const et = '"' + sha(c).slice(0, 16) + '"', h = { "content-type": TIPOS[path.extname(ruta)] || "application/octet-stream", "cache-control": "max-age=600", etag: et };
    if (req.headers["if-none-match"] === et) { res.writeHead(304, h); res.end(); return; }
    res.writeHead(200, h); res.end(c);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  s.raiz = `http://127.0.0.1:${srv.address().port}`; s.cierra = () => { srv.closeAllConnections(); return new Promise((ok) => srv.close(ok)); };
  return s;
}
const duerme = (ms) => new Promise((ok) => setTimeout(ok, ms));
const linea = (e) => String((e && e.message) || e).replace(/\u001b\[[0-9;]*m/g, "").split("\n")[0].slice(0, 110);
const dias = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10) + "T12:00:00Z";
const SIEMBRA = { __seedOnce: true, settings: { lang: "es", autoPrices: false, theme: "green" },
  accounts: [{ id: "c1", ent: "sabadell", name: "Cuenta inventada", value: 2345.67, role: "diario", spendFrom: true }, { id: "c2", ent: "efectivo", name: "Efectivo", value: 55.5 }],
  expenses: Array.from({ length: 40 }, (_, i) => ({ id: "x" + i, date: dias(i), amount: 2 + i / 100, merchant: "Inventado " + i, category: "super", ent: "sabadell", source: "manual" })),
  goals: [{ id: "g1", name: "Meta inventada", target: 900, saved: 90 }], debts: [{ id: "d1", name: "Deuda inventada", total: 300, paid: 30, monthly: 20 }] };

let N = 0;
function caso(nombre, f) {
  if ((N++ % 2 ? "g1" : "g0") !== MQ) return;
  test(nombre, async ({ browser }) => {
    test.setTimeout(330_000); control();
    const s = await servidor(), ctx = await browser.newContext({ viewport: { width: 393, height: 851 }, hasTouch: true, serviceWorkers: "allow", locale: "es-ES" });
    const errores = [];
    const di = (...a) => { const l = "R|" + nombre + "| " + a.join(" "); console.log(l.slice(0, 700)); };
    await ctx.addInitScript(() => { try { if (localStorage.getItem("zz_s")) sessionStorage.setItem("_e2eSeeded", "1"); } catch (e) {} });
    const E = { s, ctx, di, errores, url: s.raiz + "/Aely/" };
    E.abre = async (ent = "", etiqueta = "p") => {
      const p = await ctx.newPage(); p.__e = []; p.on("pageerror", (e) => { p.__e.push(linea(e)); errores.push(etiqueta + ":" + linea(e)); });
      p.__nav = 0; p.on("framenavigated", (fr) => { if (fr === p.mainFrame()) p.__nav++; });
      await seedLoggedInDashboard(p, { ...SIEMBRA });
      try { await p.goto(E.url + ent, { timeout: 25_000 }); await listo(p); await p.evaluate(() => localStorage.setItem("zz_s", "1")); p.__ok = true; } catch (e) { p.__ok = linea(e); }
      return p;
    };
    E.cierraTodo = async () => { for (const p of ctx.pages()) await p.close(); await duerme(1200); };
    E.sin = async (v) => { s.caido = v; await ctx.setOffline(v); };
    E.datos = async (abierta) => {
      const p = abierta || await ctx.newPage();
      try {
        if (!abierta) { s.caido = false; await ctx.setOffline(false); await p.goto(s.raiz + "/__ls", { timeout: 10_000 }); }
        return await p.evaluate(() => {
          const j = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
          const a = j("micartera_v3") || {}, x = j("micartera_v3_exp"), g = Array.isArray(x) ? x : (x && x.expenses) || a.expenses || [];
          return "gastos=" + g.length + " de73=" + g.filter((y) => Math.abs(y.amount) === 73 || Math.abs(y.amount) === 0.73).length + " inv=" + g.filter((y) => /^Inventado/.test(y.merchant || "")).length + " cuentas=" + (a.accounts || []).map((c) => c.id + ":" + c.value).join(",") + " metas=" + (a.goals || []).length + " deudas=" + (a.debts || []).length + " token=" + localStorage.getItem("zz_token");
        });
      } catch (e) { return "NO LEIDO " + linea(e); } finally { if (!abierta) await p.close(); }
    };
    try {
      // Punto de partida comun: la 330 instalada, controlando, con datos.
      let p = await E.abre(E.entrada || ""); if (p.__ok !== true) throw new Error("no abre la 330: " + p.__ok); await p.evaluate(async () => { await Promise.race([navigator.serviceWorker.ready, new Promise((_, m) => setTimeout(() => m(new Error("sin sw")), 20000))]); localStorage.setItem("zz_token", "t1"); });
      await duerme(2500); await p.reload(); await listo(p); await duerme(1500);
      di("PARTIDA", await ve(p, E)); di("PARTIDA datos", await E.datos());
      await f(E, p);
      di("FIN datos", await E.datos()); if (errores.length) di("ERRORES JS", [...new Set(errores)].slice(0, 6).join(" ;; "));
    } catch (e) { di("CASO ROTO", linea(e)); } finally { await ctx.close(); await s.cierra(); }
  });
}
async function listo(p) {
  await p.waitForFunction(() => !document.getElementById("mc-load") && document.querySelector(".botnav"), null, { timeout: 18_000 });
  await dismissNews(p);
}
const ficheros = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith(".js") && f !== "sw.js").concat(["i18n/es.json", "i18n/en.json", "i18n/ca.json", "vendor/supabase.min.js"]);
const COMP = { "conversor.js": ["CurConverterHoja"], "copias.js": ["CopiasVisor", "CopiasHoja"], "import-banco.js": ["BankHistoryImport"], "import-hoja.js": ["HojaImport"], "compartir-datos.js": ["CompartirDatosHoja"], "despensa.js": ["mcDespensa"], "paneles.js": ["AvisosHoja"], "tour.js": ["TourGuiado"], "panel-beta.js": ["BetaReviewHoja"], "compartido.js": ["Shared"], "viaje.js": ["ViajeHoja"], "calendario-subs.js": ["CalendarioSubs"] };
// Que ve: version de la portada, piezas (servidas por el SW) frente a las de ESA version, y cachés.
async function ve(p, E) {
  if (p.__ok !== true && !(await p.$(".botnav"))) return "NO ABRE (" + p.__ok + ") texto=" + (await p.evaluate(() => (document.body ? document.body.innerText : "").replace(/\s+/g, " ").slice(0, 150)).catch(() => "?"));
  const v = await p.evaluate(() => (document.documentElement.outerHTML.match(/APP_VERSION: ?"([^"]*)"/) || [])[1]).catch(() => "?");
  const dir = v === "4.26.330" ? D.v330 : D.cand;
  const L = ficheros(dir);
  const hay = await p.evaluate(async (l) => { const o = {}; for (const f of l) { try { const r = await caches.match("./" + f, { ignoreSearch: true }); if (!r) { o[f] = "-"; continue; } const d = await crypto.subtle.digest("SHA-1", await r.arrayBuffer()); o[f] = [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join(""); } catch (e) { o[f] = "x"; } } return o; }, L).catch(() => null);
  let t = "?";
  if (hay) {
    const faltan = L.filter((f) => !hay[f] || hay[f].length < 40), otros = L.filter((f) => hay[f] && hay[f].length === 40 && hay[f] !== sha(fs.readFileSync(path.join(dir, f))));
    t = L.length + (faltan.length ? " FALTAN" + faltan.length + "(" + faltan.slice(0, 3) + ")" : "") + (otros.length ? " DEOTRA" + otros.length + "(" + otros.slice(0, 4) + ")" : "");
  }
  const k = await p.evaluate(async () => { const o = []; for (const n of await caches.keys()) o.push(n.replace("micartera-", "").slice(0, 8) + ":" + (await (await caches.open(n)).keys()).length); const r = await navigator.serviceWorker.getRegistration(); return o.join(",") + " sw=" + (r ? [r.installing && "inst", r.waiting && "wait", r.active && r.active.state].filter(Boolean).join("+") : "-"); }).catch(() => "?");
  return "v=" + v + " piezas=" + t + " caches=" + k + " navs=" + p.__nav;
}
// Pantallas de verdad y todas las piezas con el cargador de la propia pagina.
async function pantallas(p, todo) {
  const mal = []; if (!(await p.$(".botnav"))) return "sin app";
  const mira = async (d) => { const x = await p.evaluate(() => { const b = document.body.innerText; return (b.match(/(Sin conexi[oó]n(?! · se guarda)|Algo se ha torcido|Actualizaci[oó]n incompleta|No se ha podido)[^\n]{0,30}/) || [])[0] || (b.match(/(^|\s)[a-z]{2,}_[a-z0-9]+(_[a-z0-9]+)*(?=\s|$)/m) || [])[0] || ""; }).catch(() => "?"); if (x && !/se guarda/.test(x)) mal.push(d + ":" + x.trim()); };
  const limpia = async () => { try { await p.reload({ timeout: 15_000 }); await listo(p); return true; } catch (e) { mal.push("reload:" + linea(e)); return false; } };
  if (!(await limpia())) return mal.join(" ; ");
  for (const t of ["inicio", "gastos", "plan", "cartera"]) {
    await p.locator(`.botnav [data-tour="${t}"]`).first().click({ timeout: 4000 }).catch((e) => mal.push(t + " no"));
    await duerme(400); await mira(t);
    if (t === "plan") for (let i = 0, k = await p.locator(".page-live .v4-seg-btn").count(); i < k; i++) { await p.locator(".page-live .v4-seg-btn").nth(i).click({ timeout: 3000 }).catch(() => {}); await duerme(300); await mira("plan" + i); }
  }
  let cargan = await p.evaluate(async (C) => {
    const h = document.documentElement.outerHTML, no = []; let n = 0;
    await Promise.all(Object.keys(C).filter((f) => h.includes('"' + f + '"')).map(async (f) => {
      n++; const comp = C[f].find((c) => h.includes('"' + c + '"')) || C[f][0];
      await Promise.race([trozoCarga(f, comp), new Promise((_, m) => setTimeout(() => m(new Error("12s")), 12000))]).catch((e) => no.push(f + (e && e.medias ? "(medias)" : "")));
    }));
    return (n - no.length) + "/" + n + (no.length ? " NO " + no.join(",") : "");
  }, COMP).catch((e) => "ERR " + linea(e));
  // Pintar las hojas: ayuda, conversor e informe.
  const abreAj = async () => { await p.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings"))); await duerme(500); };
  const H = {
    ayuda: async () => { await p.locator(".page-live .ardilla").click({ timeout: 6000 }); await p.locator('[data-sheet="help"]').waitFor({ timeout: 8000 }); },
    conversor: async () => { await abreAj(); const a = p.locator(".settings-push.open"); await a.locator("button.set-row").filter({ hasText: /Dinero/ }).first().click({ timeout: 6000 }); await a.locator("button.set-row").filter({ hasText: /Conversor/ }).first().click({ timeout: 6000 }); await p.getByRole("button", { name: "€ EUR", exact: true }).first().waitFor({ timeout: 8000 }); },
  };
  for (const [n, f] of Object.entries(H)) { if (!(await limpia())) break; try { await f(); await duerme(500); await mira(n); } catch (e) { mal.push(n + "=NO"); } }
  // Cada fila de Ajustes, un nivel.
  const NO = "cerrar sesi|borrar|elimina|salir|restaura|vaciar|descarga|exporta|idioma|tema|captura|actualiz";
  let filas = 0;
  if (todo && await limpia()) { await abreAj(); const n = await p.locator(".settings-push.open button.set-row").count();
    for (let i = 0; i < n; i++) { if (!(await limpia())) break; await abreAj(); const b = p.locator(".settings-push.open button.set-row").nth(i); const tx = await b.innerText({ timeout: 3000 }).catch(() => ""); if (new RegExp(NO, "i").test(tx)) continue; await b.click({ timeout: 3000 }).catch(() => {}); await duerme(600); filas++; await mira("aj/" + tx.split("\n")[0].slice(0, 18)); } }
  return "trozos=" + cargan + " filas=" + filas + (mal.length ? " MAL " + mal.slice(0, 8).join(" ; ") : " limpio");
}
async function apunta(p) {
  try {
    await p.reload({ timeout: 15_000 }); await listo(p);
    await p.locator(".botnav-fab").click({ timeout: 5000 }); await duerme(700);
    await p.locator(".v4-keys button").filter({ hasText: /^7$/ }).first().click(); await p.locator(".v4-keys button").filter({ hasText: /^3$/ }).first().click();
    await p.locator(".v4-exp-sheet > .v4-cta").click({ timeout: 5000 }); await duerme(2000); return "apuntado";
  } catch (e) { return "NO APUNTA " + linea(e); }
}

// ---- a) red normal
for (const ent of [""]) caso("A-normal-" + (ent || "raiz"), async (E, p0) => {
  E.s.dir = D.cand; await E.cierraTodo();
  let p = await E.abre(ent); await duerme(9000); E.di("abre1", await ve(p, E));
  await E.cierraTodo(); p = await E.abre(ent); await duerme(5000); E.di("abre2", await ve(p, E)); E.di("abre2 pant", await pantallas(p, true));
  await E.cierraTodo(); await E.sin(true); p = await E.abre(ent); E.di("sinred", await ve(p, E)); E.di("sinred pant", await pantallas(p)); E.di("sinred", await apunta(p)); E.di("sinred datos", await E.datos(p));
  await E.cierraTodo(); p = await E.abre(ent); E.di("sinred2", await ve(p, E));
});
// ---- b) cortes. Lo que falla mientras entra la nueva:
const CORTES = {
  "sin-sw": (r) => r === "sw.js",
  "antes-index": (r) => r !== "sw.js",
  "parte": (r) => /^(i18n\/(en|ca)|conversor|copias|import-hoja|import-banco|compartido|viaje|paneles|despensa|calendario-subs)/.test(r),
  "una-hoja": (r) => r === "import-hoja.js",
  "una-textos": (r) => r === "i18n/es.json",
  "una-vendor": (r) => r === "vendor/supabase.min.js",
};
for (const [n, falla] of Object.entries(CORTES)) for (const ent of n === "parte" ? ["", "index.html"] : [""]) caso("B-" + n + "-" + (ent || "raiz"), async (E) => {
  E.s.dir = D.cand; E.s.falla = falla; await E.cierraTodo();
  let p = await E.abre(ent); await duerme(7000); E.di("corte1", await ve(p, E));
  await E.cierraTodo(); p = await E.abre(ent); await duerme(6000); E.di("corte2", await ve(p, E)); E.di("cortadas", [...E.s.cortadas].slice(0, 5).join(","));
  await E.cierraTodo(); await E.sin(true); p = await E.abre(ent); E.di("sinred", await ve(p, E)); E.di("sinred pant", await pantallas(p)); E.di("sinred", await apunta(p)); E.di("sinred datos", await E.datos(p));
  await E.cierraTodo(); p = await E.abre(ent); E.di("sinred2", await ve(p, E));
  E.s.falla = () => false; await E.sin(false); await duerme(15000); E.di("vuelve(misma pagina)", await ve(p, E));
  await E.cierraTodo(); p = await E.abre(ent); await duerme(9000); E.di("reabre", await ve(p, E));
  await E.cierraTodo(); await E.sin(true); p = await E.abre(ent); E.di("final sinred", await ve(p, E)); E.di("final pant", await pantallas(p));
});
// ---- c) trozo viejo con el nombre del nuevo, y 404
const viejo = (f) => ({ st: 200, c: fs.readFileSync(path.join(D.v330, f)) });
const RAROS = {
  "viejo-hoja": (r) => (r === "import-hoja.js" ? viejo(r) : null),
  "viejo-textos": (r) => (r === "i18n/es.json" ? viejo(r) : null),
  "404-conversor": (r) => (r === "conversor.js" ? { st: 404 } : null),
  "viejo-index": (r) => (r === "index.html" ? viejo(r) : null),
};
for (const [n, cambia] of Object.entries(RAROS)) caso("C-" + n, async (E) => {
  E.s.dir = D.cand; E.s.cambia = cambia; await E.cierraTodo();
  let p = await E.abre(""); await duerme(7000); E.di("abre1", await ve(p, E));
  await E.cierraTodo(); p = await E.abre(""); await duerme(6000); E.di("abre2", await ve(p, E)); E.di("abre2 pant", await pantallas(p));
  E.s.cambia = () => null; await E.cierraTodo(); p = await E.abre(""); await duerme(9000); E.di("arreglado1", await ve(p, E));
  await E.cierraTodo(); p = await E.abre(""); await duerme(5000); E.di("arreglado2", await ve(p, E)); E.di("arreglado pant", await pantallas(p));
});
// ---- d) dos ventanas. "ctrl" es la misma secuencia publicando la 330 con otro numero.
for (const [destino, n] of [["cand", "hueco"], ["cand", "apunta-mientras"], ["ctrl", "hueco"]]) caso("D-" + destino + "-" + n, async (E, v1) => {
  E.s.dir = D[destino]; if (n === "hueco") E.s.falla = (r) => r === "sw.js";
  const v2 = await E.abre("", "V2"); await duerme(n === "hueco" ? 3000 : 800);
  if (n === "apunta-mientras") { const ap = apuntaSin(v1); await v2.reload().catch(() => {}); E.di("V1", await ap); }
  else {
    await v2.reload().catch(() => {}); await duerme(5000); v2.__ok = true; E.di("V2 sin sw.js", await ve(v2, E));
    E.s.falla = () => false; await E.ctx.setOffline(true); await duerme(500); await E.ctx.setOffline(false); E.di("V1", await apuntaSin(v1));
  }
  await duerme(12000); v2.__ok = true; E.di("V2", await ve(v2, E));
  E.di("V1 (abierta, sin recargar)", await ve(v1, E));
  // La ventana vieja, SIN recargar, abre hojas que no habia abierto.
  const mal = [];
  const antes = v1.__e.length;
  const r = await v1.evaluate(async (C) => { const h = document.documentElement.outerHTML, no = []; let n = 0; for (const f of Object.keys(C).filter((f) => h.includes('"' + f + '"'))) { n++; const comp = C[f].find((c) => h.includes('"' + c + '"')) || C[f][0]; await Promise.race([trozoCarga(f, comp), new Promise((_, m) => setTimeout(() => m(1), 9000))]).catch(() => no.push(f)); } return (n - no.length) + "/" + n + (no.length ? " NO " + no : ""); }, COMP).catch((e) => "ERR " + linea(e));
  for (const [nom, f] of Object.entries({
    conversor: async () => { await v1.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings"))); await duerme(600); const a = v1.locator(".settings-push.open"); await a.locator("button.set-row").filter({ hasText: /Dinero/ }).first().click({ timeout: 6000 }); await a.locator("button.set-row").filter({ hasText: /Conversor/ }).first().click({ timeout: 6000 }); await v1.getByRole("button", { name: "€ EUR", exact: true }).first().waitFor({ timeout: 8000 }); await duerme(600); },
  })) { try { await f(); } catch (e) { mal.push(nom + "=NO " + linea(e)); } const x = await v1.evaluate(() => (document.body.innerText.match(/(Sin conexi[oó]n(?! · se guarda)|Algo se ha torcido|Actualizaci[oó]n incompleta)[^\n]{0,30}/) || [])[0] || (document.querySelector(".botnav") ? "" : "SIN APP")).catch(() => "?"); if (x) mal.push(nom + ":" + x); }
  E.di("V1 hojas trozos=" + r, mal.join(" ; ") || "limpio", "erroresV1=" + [...new Set(v1.__e.slice(antes))].slice(0, 4).join(" ;; "));
  E.di("V1 despues", await ve(v1, E));
  E.di("V2 apunta", await apunta(v2)); E.di("datos tras las dos", await E.datos(v2));
  await E.cierraTodo(); const p = await E.abre(""); E.di("reabre", await ve(p, E));
});
async function apuntaSin(p) {
  try {
    await p.locator(".botnav-fab").click({ timeout: 5000 }); await duerme(700);
    await p.locator(".v4-keys button").filter({ hasText: /^7$/ }).first().click(); await p.locator(".v4-keys button").filter({ hasText: /^3$/ }).first().click();
    await p.locator(".v4-exp-sheet > .v4-cta").click({ timeout: 5000 }); await duerme(2000); return "apuntado en V1";
  } catch (e) { return "NO APUNTA " + linea(e); }
}
