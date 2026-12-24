import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { sellarCsp } from "../scripts/csp-sellar.mjs";
const T = process.env.RUNNER_TEMP;
const R = { c9: T + "/c9/public", p330: T + "/p330/public", a9: T + "/a9/public", a9b: path.resolve("public") }; // c9 = candidata 9; a9 = atras 9 (dd7d57f6e), el control
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
async function servidor(de) {
  const s = { v: "1.0.1", raiz: R[de], corta: () => false, dadas: [], cortadas: [] };
  const srv = http.createServer((req, res) => {
    let ruta = decodeURIComponent(new URL(req.url, "http://x").pathname); if (ruta.endsWith("/")) ruta += "index.html";
    if (s.corta(ruta)) { s.cortadas.push(ruta); req.socket.destroy(); return; }
    const f = path.join(s.raiz, ruta);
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
async function pasa(s, page, context, url, v, raiz, antes, conAyuda, hasta) {
  s.v = v; s.raiz = raiz; s.dadas = []; s.cortadas = []; s.corta = () => s.dadas.includes(hasta);
  await page.reload(); await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); }).catch(() => {});
  await expect.poll(() => s.dadas, { timeout: 20_000 }).toContain(hasta); await page.waitForTimeout(2500);
  console.log("TRAS EL CORTE", v, "dadas", s.dadas.join(" "), "| sw", await estadoSw(page), "|", await page.evaluate(async () => { const o = []; for (const k of await caches.keys()) { const c = await caches.open(k); o.push(k.slice(10, 15) + " ./=" + !!(await c.match("./")) + " index=" + !!(await c.match("./index.html")) + " n=" + (await c.keys()).length); } return o.join(" ; "); }));
  s.corta = () => true;
  let p = await reabre(page, context, url);
  console.log("CORTE a", v, "abre", await version(p), "sw", await estadoSw(p), "cortadas", s.cortadas.slice(0, 5).join(" "));
  const queda = await version(p);
  for (const [n, f] of [["ayuda", ayuda], ["conversor", conversor]]) console.log("SIN RED", queda, n, await f(p).then(() => "abre", (e) => "NO ABRE " + e.message.split("\n")[0]));
  expect(queda).toBe(antes);
  s.corta = () => false; let n = 0;
  do { p = await reabre(p, context, url); n++; await expect.poll(() => estadoSw(p), { timeout: 25_000 }).toMatch(/^(installed,)?activated$/); await p.waitForTimeout(3000); } while (await version(p) !== v && n < 4);
  console.log("CON RED", v, "entra a la apertura", n, "version", await version(p));
  expect(await version(p)).toBe(v); await expect.poll(() => estadoSw(p), { timeout: 25_000 }).toBe("activated");
  s.corta = () => true; p = await reabre(p, context, url); expect(await version(p)).toBe(v); return p;
}
const VIAS = [["c9", "a9b", ""], ["c9", "a9b", "c9"], ["p330", "a9b", ""], ["c9", "a9", ""]];
for (const hasta of ["/index.html", "/ardilla.js"]) for (const [de, vuelta, sale] of VIAS) for (const entrada of ["", "index.html"]) test(de + " → " + vuelta + (sale ? " → " + sale : "") + " (./" + entrada + ") corte tras " + hasta, async ({ context }) => {
  // El control: sin la comprobacion al arrancar tiene que salir mal; si algun dia pasa, el banco no vale.
  test.fail(vuelta === "a9"); test.setTimeout(300_000); errores.length = 0;
  const s = await servidor(de), url = s.url + entrada;
  try {
    let page = await abre(context, url); await expect.poll(() => estadoSw(page), { timeout: 25_000 }).toBe("activated");
    page = await reabre(page, context, url);
    page = await pasa(s, page, context, url, "1.0.3", R[vuelta], "1.0.1", true, hasta);
    await ayuda(page); await conversor(page); console.log("VUELTA a", vuelta, "sin red: abre");
    if (sale) { s.corta = () => false; page = await reabre(page, context, url); page = await pasa(s, page, context, url, "1.0.4", R[sale], "1.0.3", true, hasta); await ayuda(page); await conversor(page); console.log("SALE a", sale, "sin red: abre"); }
    expect(errores).toEqual([]);
  } finally { await context.close(); await s.cierra(); }
});
