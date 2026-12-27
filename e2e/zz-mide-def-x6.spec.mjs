import { test } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync, spawn } from "node:child_process";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, estadoHeredado } from "./fixtures.mjs";

/* TEMPORAL, solo para medir: antes (f9d94ee16) y después (mi commit), los dos compilados y servidos en la misma máquina y por turnos. Datos inventados. */
test.use({ trace: "off", viewport: { width: 390, height: 858 }, deviceScaleFactor: 2.7675 });
const DIR = "test-results/arranque", Y = 200, TIC = 1000 / 120, OTRO = 4999;
const CPU = 6, CON = 2, SIN = 2, TOPE = 17 * 60_000;
const duerme = (ms) => new Promise((k) => setTimeout(k, ms));
function historico(n) {
  const out = [], ahora = Date.parse("2026-09-26T11:00:00Z");
  for (let i = 0; i < n; i++) out.push({ id: "x" + i, date: new Date(ahora - i * 3600_000 * 5).toISOString(), amount: (i % 7) + 1.5,
    merchant: ["Mercadona", "Bar Paco", "Repsol", "Amazon", "Bizum a Ana"][i % 5], category: ["super", "bares", "transporte", "compras", "otros"][i % 5], source: "manual" });
  return out;
}
const metas = Array.from({ length: 6 }, (_, i) => ({ id: "g" + i, name: "Meta " + i, target: 3000 + i * 500, saved: 400 + i * 220, emoji: "🎯", account: "e2e" }));
/* Un pase de dedo a 120 muestras por segundo: coge 1,4 px/ms en cinco muestras y se levanta sin frenar. */
function pase(x0, dir, t0 = 0, n = 20) {
  const p = [{ t: t0, tipo: "touchStart", x: x0 }]; let x = x0;
  for (let k = 1; k <= n; k++) { x += dir * Math.min(1.4, 1.4 * k / 5) * TIC; p.push({ t: t0 + 12 + k * TIC, tipo: "touchMove", x }); }
  p.push({ t: t0 + 12 + n * TIC + 6, tipo: "touchEnd" }); return p;
}
const ESC = {
  "Inicio>Gastos": { de: "inicio", a: "gastos", p: pase(330, -1) },
  "Gastos>Plan": { de: "gastos", a: "plan", p: pase(330, -1) },
  "Gastos bajada>Inicio": { de: "gastos", a: "inicio", baja: 900, p: pase(80, 1) },
  "en marcha": { de: "inicio", a: "plan", p: [...pase(330, -1), ...pase(330, -1, 12 + 20 * TIC + 6 + 90)] },
  "barra escondida": { de: "inicio", a: "gastos", esconde: true, p: pase(330, -1) },
};
const VER = ["antes", "despues"], ORDEN = [0, 1, 1, 0, 0, 1];
const CATS = ["-*", "devtools.timeline", "disabled-by-default-devtools.timeline", "disabled-by-default-devtools.timeline.frame", "blink.user_timing", "cc", "benchmark", "viz", "input", "latencyInfo", "v8.execute", "loading"];

let servidor;
test.beforeAll(async () => {
  test.setTimeout(6 * 60_000);
  const W = path.join(os.tmpdir(), "antes"), R = process.cwd(), corre = (c, a, cwd) => execFileSync(c, a, { cwd, stdio: ["ignore", "pipe", "inherit"], encoding: "utf8" });
  corre("git", ["worktree", "add", "--detach", W, "f9d94ee16"], R);
  fs.copyFileSync("e2e/zz-antes-11.js", W + "/src/modules/11-app-main.js");
  fs.symlinkSync(R + "/node_modules", W + "/node_modules");
  for (const s of ["scripts/build-app.mjs", "scripts/minify-html.mjs", "scripts/csp-sellar.mjs"]) corre("node", [s], W);
  console.log("PESO index.html antes", fs.statSync(W + "/public/index.html").size, "después", fs.statSync("public/index.html").size, "| ardilla iguales", fs.readFileSync(W + "/public/ardilla.js").equals(fs.readFileSync("public/ardilla.js")));
  servidor = spawn("npx", ["--yes", "serve", W + "/public", "-l", String(OTRO)], { stdio: "ignore" });
  for (let i = 0; i < 100; i++) { if (await fetch(`http://127.0.0.1:${OTRO}/`).then((r) => r.ok, () => false)) return; await duerme(300); }
  throw new Error("el servidor de antes no contesta");
});
test.afterAll(() => { servidor?.kill(); });

test("mide el arranque, antes y después", async ({ page, browser, baseURL }) => {
  test.setTimeout(21 * 60_000);
  const T0 = Date.now();
  fs.mkdirSync(DIR, { recursive: true });
  page.on("pageerror", (e) => console.log("ERROR DE PÁGINA", String(e).slice(0, 300)));
  await installFixtureClock(page);
  await page.addInitScript(() => {
    window.__lt = []; window.__fin = 0;
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push([e.startTime, e.duration]); }).observe({ type: "longtask", buffered: true }); } catch (e) {}
    const mira = () => { if (document.body && document.querySelector(".botnav") && !document.getElementById("mc-load")) { window.__fin = performance.now(); return; } requestAnimationFrame(mira); }; requestAnimationFrame(mira);
  });
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, { ...estadoHeredado("2026-09-26"), expenses: historico(1200), goals: metas });
  const cdp = await page.context().newCDPSession(page), nombres = Object.keys(ESC), datos = [], cargas = [], memo = [];
  const URLS = [`http://127.0.0.1:${OTRO}/`, new URL("/", baseURL).href];
  console.log("CHROMIUM", browser.version(), "CPU", os.cpus()[0].model, os.cpus().length, "|", URLS.join(" "));
  const manda = (tipo, x, y = Y) => cdp.send("Input.dispatchTouchEvent", { type: tipo, touchPoints: tipo === "touchEnd" ? [] : [{ x, y }] }).catch(() => {});
  async function dedo(p) {
    const t0 = performance.now(), envio = [];
    for (const e of p) { while (performance.now() - t0 < e.t) await new Promise(setImmediate); envio.push([+(performance.now() - t0).toFixed(2), e.tipo, e.x]); manda(e.tipo, e.x, e.y); }
    return envio;
  }
  const quieta = async (id) => {
    await page.waitForFunction((id) => document.querySelector('.botnav-tab.active')?.dataset.tour === id && document.querySelector(".track.scroll-host-park"), id, { timeout: 15_000 });
    await duerme(700);
  };
  async function memoria(v) {
    try {
      const c = await browser.newBrowserCDPSession(), ev = []; c.on("Tracing.dataCollected", (e) => ev.push(...e.value));
      const fin = new Promise((k) => c.once("Tracing.tracingComplete", k));
      await c.send("Tracing.start", { transferMode: "ReportEvents", traceConfig: { recordMode: "recordUntilFull", includedCategories: ["disabled-by-default-memory-infra"], excludedCategories: ["*"], memoryDumpConfig: {} } });
      const r = await c.send("Tracing.requestMemoryDump", { deterministic: true, levelOfDetail: "detailed" });
      await c.send("Tracing.end"); await Promise.race([fin, duerme(20_000)]); await c.detach();
      const s = {};
      for (const e of ev) for (const [n, a] of Object.entries(e.args?.dumps?.allocators || {})) { const z = a.attrs?.size; if (!z || !/^(cc|gpu|skia|sharedbitmap|shared_memory|viz|web_cache)\//.test(n + "/")) continue; const k = n.split("/").slice(0, 2).join("/"); s[k] = (s[k] || 0) + parseInt(z.value, 16); }
      memo.push([VER[v], r.success, ev.length, s]); fs.writeFileSync(`${DIR}/memoria-${VER[v]}.json.gz`, zlib.gzipSync(JSON.stringify(ev)));
      console.log("MEMORIA", VER[v], r.success, ev.length, Object.entries(s).map(([k, b]) => k + " " + (b / 1048576).toFixed(1)).join(" · "));
    } catch (e) { console.log("MEMORIA no", String(e).slice(0, 200)); }
  }
  async function gesto(nom, v, k, traza) {
    const e = ESC[nom];
    await page.evaluate((id) => { const b = document.querySelector(`.botnav-tab[data-tour="${id}"]`); if (!b.classList.contains("active")) b.click(); }, e.de);
    await quieta(e.de);
    await page.evaluate((y) => { document.querySelector(".page-scroll-host").scrollTop = y; }, e.baja || 0);
    if (e.esconde) { await duerme(300); await dedo([{ t: 0, tipo: "touchStart", x: 200, y: 600 }, ...Array.from({ length: 24 }, (_, i) => ({ t: 16 * (i + 1), tipo: "touchMove", x: 200, y: 600 - 16 * (i + 1) })), { t: 420, tipo: "touchEnd" }]); await duerme(500); }
    await duerme(700);
    const escondida = await page.evaluate(() => document.querySelector(".botnav").classList.contains("botnav-hidden") + "/" + Math.round(document.querySelector(".page-scroll-host")?.scrollTop ?? -1));
    /* Una altura en la que el dedo sea del carrusel: ni un `[data-noswipe]` ni una fila que se desliza de lado. */
    const yo = !e.esconde ? Y : await page.evaluate(() => { const vale = (y) => { for (const x of [40, 120, 200, 280, 330]) { let n = document.elementFromPoint(x, y); if (!n || !n.closest(".page-scroll-host") || n.closest("[data-noswipe]")) return false; for (; n && !n.classList.contains("page"); n = n.parentElement) if (n.scrollWidth > n.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return false; } return true; }; for (let y = 200; y < 700; y += 10) if (vale(y)) return y; return 200; });
    if (traza) { await browser.startTracing(page, { categories: CATS }); await duerme(350); }
    await page.evaluate(() => { for (const c of Object.keys(window.__z)) window.__z[c].length = 0; performance.clearMeasures(); performance.clearMarks(); performance.mark("z:sync"); window.__zsync = performance.now(); });
    const envio = await dedo(e.p.map((q) => ({ ...q, y: yo })));
    await duerme(1200);
    const z = await page.evaluate(() => ({ ...window.__z, sync: window.__zsync, activa: document.querySelector(".botnav-tab.active")?.dataset.tour }));
    if (traza) { const b = await browser.stopTracing(); fs.writeFileSync(`${DIR}/t-${CPU}-${nombres.indexOf(nom)}-${v}-${k}.json.gz`, zlib.gzipSync(b)); }
    datos.push({ cpu: CPU, esc: nom, v: VER[v], k, traza: !!traza, escondida, bien: z.activa === e.a, envio, z });
  }
  const hechos = [0, 0];
  for (const v of ORDEN) {
    if (Date.now() - T0 > TOPE) { console.log("SIN TIEMPO para otro bloque"); break; }
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });
    await page.goto(URLS[v]);
    await page.waitForFunction(() => window.__fin > 0, null, { timeout: 120_000 });
    await dismissNews(page);
    await page.waitForTimeout(14_000);   // el montaje de las vecinas y del perfil acaba sobre los 7 s; con la CPU frenada, más
    const carga = await page.evaluate(() => { const l = window.__lt, s = (a, b) => Math.round(l.filter((e) => e[0] >= a && e[0] < b).reduce((t, e) => t + e[1], 0)), f = window.__fin; return { fin: Math.round(f), largasHasta: s(0, f), largasDespues: s(f, f + 14000), mayorDespues: Math.round(Math.max(0, ...l.filter((e) => e[0] >= f && e[0] < f + 14000).map((e) => e[1]))) }; });
    cargas.push([VER[v], carga]); console.log("CARGA", VER[v], JSON.stringify(carga));
    if (!hechos[v]) console.log("REPOSO", VER[v], await page.evaluate(() => [...document.querySelectorAll(".track > .page")].map((p) => { const r = p.getBoundingClientRect(); return p.dataset.pag + " " + [r.left, r.top, r.width, r.height].map((n) => +n.toFixed(1)).join(",") + " " + getComputedStyle(p).visibility + " nodos " + p.querySelectorAll("*").length + " campos " + [...p.querySelectorAll("input,textarea,select,[contenteditable]")].map((c) => c.tagName + ":" + (c.type || "") + ":" + c.className + ":" + (c.enterKeyHint || "-")).join("+"); }).join(" | ") + " | doc " + document.scrollingElement.scrollWidth + "x" + document.scrollingElement.scrollHeight));
    const n0 = hechos[v]++ * CON;
    for (let k = 0; k < CON + SIN; k++) for (const nom of nombres) await gesto(nom, v, n0 + (k >> 1), k % 2 === 1);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    await page.evaluate(() => { const b = document.querySelector('.botnav-tab[data-tour="inicio"]'); if (!b.classList.contains("active")) b.click(); }); await quieta("inicio"); await duerme(1500);
    if (hechos[v] === 1) {
      await memoria(v);
      /* Un campo o un botón de una vecina coge el foco (teclado físico, «Siguiente»): nada se tiene que mover. */
      console.log("FOCO", VER[v], await page.evaluate(() => { const h = document.querySelector(".page-scroll-host"), out = []; for (const p of document.querySelectorAll(".track > .page")) { if (p === h) continue; const b = p.querySelector("input,button"); if (!b) continue; b.focus(); out.push(p.dataset.pag + " foco " + (document.activeElement === b) + " x " + [document.scrollingElement, document.querySelector(".app"), document.querySelector(".app-shell"), document.querySelector(".viewport"), document.querySelector(".track"), h].map((n) => n ? n.scrollLeft + "/" + n.scrollTop : "-").join(" ") + " host " + h.getBoundingClientRect().left); b.blur(); } return out.join(" | "); }));
    }
    fs.writeFileSync(`${DIR}/datos.json`, JSON.stringify({ datos, cargas, memo }));
    console.log("BLOQUE", VER[v], Math.round((Date.now() - T0) / 1000) + " s");
  }
  const med = (a) => { const b = a.filter((v) => v != null && !Number.isNaN(v)).sort((x, y) => x - y); return b.length ? +(b.length % 2 ? b[b.length >> 1] : (b[b.length / 2] + b[b.length / 2 - 1]) / 2).toFixed(1) : null; };
  for (const nom of nombres) for (const v of VER) for (const traza of [false, true]) {
    const g = datos.filter((d) => d.v === v && d.esc === nom && d.traza === traza); if (!g.length) continue;
    const f = g.map(({ z }) => {
      const R = z.ev.filter((v) => v[0] === "R").pop(); if (!R) return {};
      const pin = z.pin.filter((v) => v[3] === "d" && v[1] >= R[2]), ap = z.app.filter((v) => v[0] >= R[2]).slice(0, 3), as = z.pin.filter((v) => v[3] === "a" && v[1] > R[2]), sal = as.slice(1).map((p, i) => p[1] - as[i][1]);
      return { cola: R[2] - R[1], reclama: R[3] - R[2], p1: pin[0] && pin[0][1] - R[2], f12: pin[1] && pin[1][1] - pin[0][1], f23: pin[2] && pin[2][1] - pin[1][1], f34: pin[3] && pin[3][1] - pin[2][1], f45: pin[4] && pin[4][1] - pin[3][1], app1en: ap[0] && ap[0][0] - R[2], app1: ap[0] && ap[0][1] - ap[0][0], asN: as.length, asMax: sal.length ? Math.max(...sal) : null, asMas25: sal.filter((d) => d > 25).length };
    });
    const c = ["cola", "reclama", "p1", "f12", "f23", "f34", "f45", "app1en", "app1", "asN", "asMax", "asMas25"];
    console.log(`x${CPU} ${nom} [${v}]${traza ? " con traza" : ""} bien ${g.filter((d) => d.bien).length}/${g.length} barra/scroll ${g[0].escondida} | ` + c.map((n) => n + " " + med(f.map((v) => v[n]))).join(" · "));
  }
});
