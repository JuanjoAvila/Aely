import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { sellarCsp } from "../scripts/csp-sellar.mjs";
const T = process.env.RUNNER_TEMP;
const R = { "1.0.1": T + "/p330/public", "1.0.2": path.resolve("public"), beta: T + "/beta/public", p330: T + "/p330/public" };
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
async function servidor() {
  const s = { v: "1.0.1", raiz: R["1.0.1"], corta: () => false, dadas: [], cortadas: [] };
  const srv = http.createServer((req, res) => {
    let ruta = decodeURIComponent(new URL(req.url, "http://x").pathname); if (ruta.endsWith("/")) ruta += "index.html";
    if (s.corta(ruta)) { s.cortadas.push(ruta); req.socket.destroy(); return; }
    const f = path.join(ruta === "/sw.js" && s.sw || s.raiz, ruta);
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
async function pasa(s, page, context, url, v, raiz, antes, conAyuda) {
  s.v = v; s.raiz = raiz; s.dadas = []; s.cortadas = []; s.corta = () => !s.sinCorte && s.dadas.includes("/index.html");
  await page.reload(); await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); }).catch(() => {});
  await expect.poll(() => s.dadas, { timeout: 20_000 }).toContain("/index.html"); await page.waitForTimeout(2500);
  if (s.sinCorte) await page.waitForTimeout(6000);
  s.corta = () => true;
  let p = await reabre(page, context, url);
  console.log("CORTE a", v, "abre", await version(p), "sw", await estadoSw(p), "cortadas", s.cortadas.slice(0, 5).join(" "));
  if (!s.sinCorte) expect(await version(p)).toBe(antes); if (conAyuda) await ayuda(p); await conversor(p);
  s.corta = () => false; let n = 0;
  do { p = await reabre(p, context, url); n++; await expect.poll(() => estadoSw(p), { timeout: 25_000 }).toMatch(/^(installed,)?activated$/); await p.waitForTimeout(3000); } while (await version(p) !== v && n < 4);
  console.log("CON RED", v, "entra a la apertura", n, "version", await version(p));
  expect(await version(p)).toBe(v); await expect.poll(() => estadoSw(p), { timeout: 25_000 }).toBe("activated");
  s.corta = () => true; p = await reabre(p, context, url); expect(await version(p)).toBe(v); return p;
}
const NUEVO = path.resolve("public");
for (const [que, medio, sw, sinCorte] of [["control: la beta 354, sin el peso, a la 330 con corte", R.beta, null, false], ["esta a la 330 sin corte", NUEVO, null, true], ["esta a la 330 con corte y el sw.js nuevo", NUEVO, NUEVO, false]])
for (const entrada of ["", "index.html"]) test(que + " (./" + entrada + ")", async ({ context }) => {
  test.setTimeout(240_000); errores.length = 0;
  const s = await servidor(), url = s.url + entrada; s.v = "1.0.2"; s.raiz = medio;
  try {
    let page = await abre(context, url); await expect.poll(() => estadoSw(page), { timeout: 25_000 }).toBe("activated");
    s.sw = sw; s.sinCorte = sinCorte;
    page = await pasa(s, page, context, url, "1.0.3", R.p330, "1.0.2", false);
    await conversor(page); console.log("LLEGA", que, entrada); expect(errores).toEqual([]);
  } finally { await context.close(); await s.cierra(); }
});
