import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { sellarCsp } from "../scripts/csp-sellar.mjs";
const T = process.env.RUNNER_TEMP;
const R = { "1.0.1": T + "/p330/public", "1.0.2": path.resolve("public"), beta: T + "/beta/public", p330: T + "/p330/public", p330sw: T + "/p330/public", b355: T + "/b355/public", esta: path.resolve("public") };
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
async function servidor() {
  const s = { v: "1.0.1", raiz: R["1.0.1"], corta: () => false, dadas: [], cortadas: [] };
  const srv = http.createServer((req, res) => {
    let ruta = decodeURIComponent(new URL(req.url, "http://x").pathname); if (ruta.endsWith("/")) ruta += "index.html";
    if (s.corta(ruta)) { s.cortadas.push(ruta); req.socket.destroy(); return; }
    const f = s.swDeEsta && ruta === "/sw.js" ? path.resolve("public/sw.js") : path.join(s.raiz, ruta);
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
    let c = fs.readFileSync(f);
    if (ruta === "/sw.js" || ruta === "/index.html") {
      c = c.toString("utf8").replace(/const VERSION ?= ?"[^"]+";/, `const VERSION = "${s.v}-2026-12-24-abc123def";`).replace(/APP_VERSION: ?"[^"]*"/, `APP_VERSION: "${s.v}"`);
      if (ruta === "/index.html") c = sellarCsp(c).html;
    }
    s.dadas.push(ruta); res.writeHead(200, { "content-type": TIPOS[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" }); res.end(c);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  s.url = `http://127.0.0.1:${srv.address().port}/`; s.cierra = () => { srv.closeAllConnections(); return new Promise((ok) => srv.close(ok)); };
  return s;
}
const errores = [];
async function abre(context, url) {
  const page = await context.newPage(); page.on("pageerror", (e) => errores.push(e.message));
  await seedLoggedInDashboard(page, { __seedOnce: true, settings: { lang: "es", autoPrices: false } });
  await page.goto(url); await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page); await expect(page.locator(".botnav")).toBeVisible(); return page;
}
const version = (page) => page.evaluate(() => (document.documentElement.outerHTML.match(/APP_VERSION: ?"([^"]*)"/) || [])[1]);
const estadoSw = (page) => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return r ? [r.installing, r.waiting, r.active].filter(Boolean).map((w) => w.state).join() : ""; });
const reabre = async (page, context, url) => { await page.close(); await new Promise((ok) => setTimeout(ok, 2000)); return abre(context, url); };
async function conversor(page) {
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings")));
  const a = page.locator(".settings-push.open");
  await a.locator("button.set-row").filter({ hasText: /Dinero/ }).first().click();
  await a.locator("button.set-row").filter({ hasText: /Conversor/ }).first().click();
  await expect(page.getByRole("button", { name: "€ EUR", exact: true }).first()).toBeVisible({ timeout: 10_000 });
}
async function ayuda(page) {
  await page.locator(".page-live .ardilla").click();
  await expect(page.locator('[data-sheet="help"]')).toBeVisible({ timeout: 10_000 });
  await page.evaluate(() => history.back()); await expect(page.locator('[data-sheet="help"]')).toHaveCount(0);
}
// Pasa a `v` con la red cortada tras la portada, comprueba que sigue `antes` entera, y con red entra `v`.
async function pasa(s, page, context, url, v, raiz, antes, conAyuda, alInstalar) {
  s.v = v; s.raiz = raiz; s.dadas = []; s.cortadas = []; 
  // «instala»: el corte llega con el worker nuevo ya bajando su paquete, sea cual sea el que manda (el de antes pide la portada por su cuenta al recargar).
  const dada = () => (alInstalar && !s.dadas.includes("/sw.js") ? false : s.dadas.slice(alInstalar ? s.dadas.indexOf("/sw.js") : 0).includes("/index.html")); s.corta = dada;
  await page.reload(); await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); }).catch(() => {});
  await expect.poll(dada, { timeout: 20_000 }).toBe(true); await page.waitForTimeout(2500);
  console.log("TRAS EL CORTE", v, "dadas", s.dadas.join(" "), "| sw", await estadoSw(page), "|", await page.evaluate(async () => { const o = []; for (const k of await caches.keys()) { const c = await caches.open(k); o.push(k.slice(10, 15) + " ./=" + !!(await c.match("./")) + " index=" + !!(await c.match("./index.html")) + " n=" + (await c.keys()).length); } return o.join(" ; "); }));
  s.corta = () => true;
  let p; try { p = await reabre(page, context, url); } catch (e) { console.log("ABRE", v, "NO ABRE", String(e.message).split("\n")[0]); throw e; }
  console.log("CORTE a", v, "abre", await version(p), "sw", await estadoSw(p), "cortadas", s.cortadas.slice(0, 5).join(" "));
  expect(await version(p)).toBe(antes); if (conAyuda) await ayuda(p); await conversor(p);
  s.corta = () => false; let n = 0;
  do { p = await reabre(p, context, url); n++; await expect.poll(() => estadoSw(p), { timeout: 25_000 }).toMatch(/^(installed,)?activated$/); await p.waitForTimeout(3000); } while (await version(p) !== v && n < 4);
  console.log("CON RED", v, "entra a la apertura", n, "version", await version(p));
  expect(await version(p)).toBe(v); await expect.poll(() => estadoSw(p), { timeout: 25_000 }).toBe("activated");
  s.corta = () => true; p = await reabre(p, context, url); expect(await version(p)).toBe(v); return p;
}
// Las dos primeras son las de siempre, sin tocar. b355 = la 355 sin el peso. p330sw = la 330 publicada con el sw.js de esta.
const MODO = process.env.SPEC;
for (const [medio, entrada, vuelta] of [["esta", "index.html", "p330"], ["b355", "index.html", "p330"], ["", "index.html", "p330"]]) test(MODO + " 330 → " + (medio || "nada") + " → " + vuelta + " (./" + entrada + ")", async ({ context }) => {
  test.setTimeout(240_000); errores.length = 0;
  console.log("RUTA", MODO, medio || "nada"); const s = await servidor(), url = s.url + entrada;
  try {
    let page = await abre(context, url); await expect.poll(() => estadoSw(page), { timeout: 25_000 }).toBe("activated");
    if (medio) {
      page = await pasa(s, page, context, url, "1.0.2", R[medio], "1.0.1", false);
      await ayuda(page); await conversor(page); console.log("ESTA sin red: Ayuda y conversor abren");
      s.corta = () => false; page = await reabre(page, context, url);
    }
    s.swDeEsta = vuelta === "p330sw";
    page = await pasa(s, page, context, url, "1.0.3", R[vuelta], medio ? "1.0.2" : "1.0.1", !!medio, MODO === "instala");
    if (vuelta === "beta") await ayuda(page); await conversor(page); console.log("VUELTA a", vuelta, "sin red: abre");
    expect(errores).toEqual([]);
  } finally { await context.close(); await s.cierra(); }
});
