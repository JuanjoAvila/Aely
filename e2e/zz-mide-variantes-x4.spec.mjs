import { test } from "@playwright/test";
import fs from "node:fs";
import zlib from "node:zlib";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, estadoHeredado } from "./fixtures.mjs";

/* TEMPORAL, solo para medir: dónde se van los fotogramas entre los 12 px del dedo y la primera página movida. Datos inventados. */
test.use({ trace: "off", viewport: { width: 390, height: 858 }, deviceScaleFactor: 2.7675 });
const DIR = "test-results/arranque", Y = 200, TIC = 1000 / 120;
const CPU = 4, CON = 3, SIN = 3;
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
  "en marcha": { de: "inicio", a: "plan", pocas: true, p: [...pase(330, -1), ...pase(330, -1, 12 + 20 * TIC + 6 + 90)] },
};
const VAR = ["", "a", "a b", "a b c", "a b c f", "a b c e f", "a b c e f g", "e f"];
const CATS = ["-*", "devtools.timeline", "disabled-by-default-devtools.timeline", "disabled-by-default-devtools.timeline.frame", "blink.user_timing", "cc", "benchmark", "viz", "input", "latencyInfo", "v8.execute", "loading"];

test("mide el arranque", async ({ page, browser }) => {
  test.setTimeout(20 * 60_000);
  fs.mkdirSync(DIR, { recursive: true });
  page.on("pageerror", (e) => console.log("ERROR DE PÁGINA", String(e).slice(0, 300)));
  await installFixtureClock(page);
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, { ...estadoHeredado("2026-09-26"), expenses: historico(1200), goals: metas });
  const cdp = await page.context().newCDPSession(page);
  await page.goto("/");
  await page.locator(".botnav").waitFor({ timeout: 60_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 60_000 });
  await dismissNews(page);
  await page.waitForTimeout(9000);   // el montaje de las vecinas y del perfil acaba sobre los 7 s
  console.log("CHROMIUM", browser.version(), "| nodos", await page.evaluate(() => [document.querySelectorAll("*").length, ...[...document.querySelectorAll(".track > .page")].map((p) => p.dataset.pag + ":" + p.querySelectorAll("*").length + (p.classList.contains("page-live") ? "v" : ""))].join(" ")));
  const manda = (tipo, x, y = Y) => cdp.send("Input.dispatchTouchEvent", { type: tipo, touchPoints: tipo === "touchEnd" ? [] : [{ x, y }] }).catch(() => {});
  async function dedo(p) {
    const t0 = performance.now(), envio = [];
    for (const e of p) { while (performance.now() - t0 < e.t) await new Promise(setImmediate); envio.push([+(performance.now() - t0).toFixed(2), e.tipo, e.x]); manda(e.tipo, e.x); }
    return envio;
  }
  const quieta = async (id) => {
    await page.waitForFunction((id) => document.querySelector('.botnav-tab.active')?.dataset.tour === id && document.querySelector(".track.scroll-host-park"), id, { timeout: 15_000 });
    await duerme(700);
  };
  const datos = [], nombres = Object.keys(ESC);
  const pon = (v) => page.evaluate((v) => { document.documentElement.dataset.v = v; for (const p of document.querySelectorAll(".track > .page")) p.style.willChange = v.includes("c") && !p.classList.contains("page-scroll-host") ? "transform" : ""; }, v);
  /* Que cada variante deje las vecinas donde se espera: fuera de la pantalla, y la activa quieta. */
  for (const v of VAR) { await pon(v); await duerme(400); console.log("REPOSO [" + v + "] " + await page.evaluate(() => [...document.querySelectorAll(".track > .page")].map((p) => { const r = p.getBoundingClientRect(), h = p.querySelector("h1,h2,.v4-h1,button"); return p.dataset.pag + " " + [r.left, r.top, r.width, r.height].map((n) => +n.toFixed(1)).join(",") + " " + getComputedStyle(p).visibility + (h ? " h" + Math.round(h.getBoundingClientRect().top) : ""); }).join(" | ") + " | doc " + document.scrollingElement.scrollWidth + "x" + document.scrollingElement.scrollHeight + " | anim " + document.getAnimations().filter((a) => a.playState === "running").length)); }
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });
  async function gesto(nom, v, k, traza, inval) {
    const e = ESC[nom];
    await page.evaluate((id) => { const b = document.querySelector(`.botnav-tab[data-tour="${id}"]`); if (!b.classList.contains("active")) b.click(); }, e.de);
    await quieta(e.de);
    await pon(v);
    await page.evaluate((y) => { document.querySelector(".page-scroll-host").scrollTop = y; }, e.baja || 0);
    await duerme(700);
    const escondida = await page.evaluate(() => document.querySelector(".botnav").classList.contains("botnav-hidden") + "/" + Math.round(document.querySelector(".page-scroll-host")?.scrollTop ?? -1));
    if (traza) { await browser.startTracing(page, { categories: inval ? [...CATS, "disabled-by-default-devtools.timeline.invalidationTracking"] : CATS }); await duerme(350); }
    await page.evaluate(() => { for (const c of Object.keys(window.__z)) window.__z[c].length = 0; performance.clearMeasures(); performance.clearMarks(); performance.mark("z:sync"); window.__zsync = performance.now(); });
    const envio = await dedo(e.p);
    await duerme(1200);
    const z = await page.evaluate(() => ({ ...window.__z, sync: window.__zsync, activa: document.querySelector(".botnav-tab.active")?.dataset.tour }));
    if (traza) { const b = await browser.stopTracing(); fs.writeFileSync(`${DIR}/${inval ? "i" : "t"}-${CPU}-${nombres.indexOf(nom)}-${VAR.indexOf(v)}-${k}.json.gz`, zlib.gzipSync(b)); }
    datos.push({ cpu: CPU, esc: nom, v, k, traza: !!traza, inval: !!inval, escondida, bien: z.activa === e.a, envio, z });
  }
  for (let k = 0; k < CON + SIN; k++) for (const nom of nombres) for (let j = 0; j < VAR.length; j++) {
    const v = VAR[(j + k) % VAR.length];
    if (ESC[nom].pocas && v !== "" && v !== "a b c e f") continue;
    await gesto(nom, v, k >> 1, k % 2 === 1);
  }
  for (const v of ["", "a b c e f"]) for (const nom of nombres.slice(0, 2)) await gesto(nom, v, 0, true, true);
  fs.writeFileSync(`${DIR}/datos.json`, JSON.stringify(datos));
  const med = (a) => { const b = a.filter((v) => v != null && !Number.isNaN(v)).sort((x, y) => x - y); return b.length ? +b[b.length >> 1].toFixed(1) : null; };
  for (const nom of nombres) for (const v of VAR) for (const traza of [false, true]) {
    const g = datos.filter((d) => d.v === v && d.esc === nom && d.traza === traza && !d.inval); if (!g.length) continue;
    const f = g.map(({ z }) => {
      const R = z.ev.filter((v) => v[0] === "R").pop(); if (!R) return {};
      const pin = z.pin.filter((v) => v[3] === "d" && v[1] >= R[2]), ap = z.app.filter((v) => v[0] >= R[2]).slice(0, 3);
      return { cola: R[2] - R[1], reclama: R[3] - R[2], p1: pin[0] && pin[0][1] - R[2], f12: pin[1] && pin[1][1] - pin[0][1], f23: pin[2] && pin[2][1] - pin[1][1], f34: pin[3] && pin[3][1] - pin[2][1], f45: pin[4] && pin[4][1] - pin[3][1], app1en: ap[0] && ap[0][0] - R[2], app1: ap[0] && ap[0][1] - ap[0][0] };
    });
    const c = ["cola", "reclama", "p1", "f12", "f23", "f34", "f45", "app1en", "app1"];
    console.log(`x${CPU} ${nom} [${v}]${traza ? " con traza" : ""} bien ${g.filter((d) => d.bien).length}/${g.length} barra/scroll ${g[0].escondida} | ` + c.map((n) => n + " " + med(f.map((v) => v[n]))).join(" · "));
  }
});
