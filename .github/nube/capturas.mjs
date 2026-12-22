/* 4.26.318 en 360x800: ficha de un ingreso del banco, pie de Filtros con y sin cuenta, y Amortizar con teclado. Cartera inventada. */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosAbreGasto, gastosAbreFiltros } from "../../e2e/fixtures.mjs";
const SAL = path.resolve(process.argv[2] || "test-results"), PUB = path.resolve("public");
const TIPO = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2", ".wasm": "application/wasm" };
const srv = http.createServer((q, r) => {
  const p = decodeURIComponent(new URL(q.url, "http://x").pathname), f = path.join(PUB, p === "/" ? "index.html" : p);
  if (!f.startsWith(PUB + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { "content-type": TIPO[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
await new Promise((ok) => srv.listen(4999, "127.0.0.1", ok));
async function sinSesion(page) {
  await page.addInitScript(() => {
    const d = Object.getOwnPropertyDescriptor(window, "supabase");
    let lib = null;
    Object.defineProperty(window, "supabase", { configurable: true, enumerable: true, get() { return lib; }, set(v) {
      d.set(v);
      const real = d.get();
      lib = real && { createClient: (...a) => {
        const c = real.createClient(...a);
        c.auth.getSession = async () => ({ data: { session: null } });
        c.auth.onAuthStateChange = (cb) => { setTimeout(() => cb("INITIAL_SESSION", null), 0); return { data: { subscription: { unsubscribe: () => {} } } }; };
        return c;
      } };
    } });
  });
}

const iso = (d) => `2026-12-${d}T12:00:00.000Z`;
const estado = (theme, lang, textSize) => ({ budget: 1000, goals: [], settings: { autoPrices: false, theme, lang, textSize, expenseBanks: ["trade_republic"] },
  accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 900, role: "diario", spendFrom: true }],
  debts: [{ id: "d1", name: "Préstamo inventado", value: 4200, original: 6000, monthly: 150, months: 28, day: 28, apr: 5, asOf: 2026 * 12 + 11, account: "sabadell" }],
  expenses: [{ id: "00000000-0000-4000-8000-000000000051", date: iso(22), amount: -7.31, merchant: "Movimiento", obName: "Movimiento", category: "ingreso", source: "ob", ent: "trade_republic", status: "BOOK" },
    { id: "e3", date: iso(21), amount: 30, merchant: "Panaderia Ejemplo", category: "super", source: "macrodroid", ent: "trade_republic" }] });
const nav = await chromium.launch(); let mal = 0;
for (const [theme, lang, letra] of [["green", "es", "normal"], ["light", "es", "huge"], ["green", "en", "normal"], ["green", "ca", "normal"]]) for (const cuenta of [true, false]) {
  const id = theme + "-" + lang + (cuenta ? "" : "-sincuenta");
  const ctx = await nav.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "es-ES", timezoneId: "Europe/Madrid" });
  const page = await ctx.newPage(); page.setDefaultTimeout(20_000);
  page.on("pageerror", (e) => { mal = 1; console.log(id, "ERROR DE PAGINA", e.message); });
  const foto = async (n) => { await page.waitForTimeout(900); await page.screenshot({ path: path.join(SAL, `${id}-${n}.png`) }); console.log(id, n, "desborde", await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)); };
  const abre = async (tab) => { await page.goto("http://127.0.0.1:4999/"); await page.locator(".botnav").waitFor(); await dismissNews(page); await page.waitForFunction(() => !document.getElementById("mc-load"));
    await page.locator(`.botnav-tab[data-tour="${tab}"]`).click(); await page.waitForTimeout(600); };
  try {
    await page.clock.install({ time: new Date("2026-12-22T12:00:00Z") });
    await page.addInitScript(() => { const vv = new EventTarget(); let kb = 0;
      Object.defineProperties(vv, { height: { get: () => innerHeight - kb }, width: { get: () => innerWidth }, offsetTop: { value: 0 }, offsetLeft: { value: 0 }, scale: { value: 1 } });
      Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
      window.__teclado = (a) => { kb = a; const d = document.createElement("div"); d.textContent = "TECLADO (simulado)"; d.style.cssText = `position:fixed;left:0;right:0;bottom:0;height:${a}px;background:#777;color:#fff;z-index:2147483647;display:grid;place-items:center`; document.body.append(d); vv.dispatchEvent(new Event("resize")); }; });
    await seedLoggedInDashboard(page, estado(theme, lang, letra)); if (!cuenta) await sinSesion(page);
    await abre("gastos"); await gastosAbreFiltros(page);
    const pie = page.locator(".v4-gastos-filter-sheet .gx-fil-nube"); await page.waitForTimeout(700); await pie.scrollIntoViewIfNeeded(); await foto("1-filtros"); console.log(id, "pie:", await pie.textContent());
    if (!cuenta) { await ctx.close(); continue; }
    await abre("gastos"); await gastosAbreGasto(page, "Movimiento"); await page.locator(".v4-exp-sheet").getByTestId("exp-cat-ingreso").waitFor(); await foto("2-ficha-ingreso");
    await abre("plan"); await page.locator(".v4-seg-btn").filter({ hasText: /Deudas|Debts|Deutes/ }).first().click();
    await page.locator('[data-debt-id="d1"]').click(); await page.locator('.rpt-sheet [data-act="ficha-amortizar"]').click(); await page.locator(".askback .ask-in").waitFor(); await foto("3-amortizar");
    await page.evaluate(() => window.__teclado(300)); await foto("4-amortizar-teclado");
  } catch (e) { mal = 1; console.log(id, "FALLA", e.message.slice(0, 600)); await page.screenshot({ path: path.join(SAL, `${id}-FALLA.png`) }).catch(() => {}); }
  await ctx.close().catch(() => {});
}
await nav.close(); srv.close(); process.exit(mal);
