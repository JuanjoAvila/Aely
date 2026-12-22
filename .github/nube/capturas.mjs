/* La pareja «Dividendo reinvertido» en 360x800: lista, ficha y «No es un dividendo». Cartera inventada. */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { chromium } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosCifra, gastosRoot, gastosAbreGasto } from "../../e2e/fixtures.mjs";
const SAL = path.resolve(process.argv[2] || "test-results"), PUB = path.resolve("public");
const TIPO = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2", ".wasm": "application/wasm" };
const srv = http.createServer((q, r) => {
  const p = decodeURIComponent(new URL(q.url, "http://x").pathname), f = path.join(PUB, p === "/" ? "index.html" : p);
  if (!f.startsWith(PUB + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { "content-type": TIPO[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
await new Promise((ok) => srv.listen(4999, "127.0.0.1", ok));
const fila = (n, ent, day, amount, merchant, category, source = "ob") => ({ id: "00000000-0000-4000-8000-" + String(n).padStart(12, "0"),
  ent, date: `2026-12-${day}T12:00:00.000Z`, amount, merchant, obName: merchant, category, source, status: "BOOK" });
const estado = (theme, lang, par) => ({ budget: 0,
  accounts: [{ id: "cx", ent: "caixabank", name: "Cuenta", value: 1000, role: "fijos" }, { id: "tr", ent: "trade_republic", name: "Efectivo", value: 900, role: "diario", spendFrom: true, rewardInv: "f1" }],
  investments: [{ id: "f1", ent: "trade_republic", name: "Fondo ficticio", cur: "EUR", shares: 10, value: 1000, cost: 800 }],
  settings: { autoPrices: false, theme, lang, gTotalMode: "net", expenseBanks: ["caixabank", "trade_republic"] },
  expenses: [fila(1, "caixabank", "01", -912.3, "NOMINA ACME SL", "ingreso"), fila(2, "trade_republic", 20, 3.2, "Panaderia Ejemplo", "super"), fila(3, "trade_republic", 19, 10, "Libreria Ejemplo", "ocio", "macrodroid"),
    ...par] });
const MARCADO = [fila(4, "trade_republic", 22, -0.47, "Movimiento", "inversion"), fila(5, "trade_republic", 22, 0.47, "Movimiento", "inversion")];
const DUDA = [fila(4, "trade_republic", 22, -7.31, "Movimiento", "ingreso"), fila(5, "trade_republic", 22, 7.31, "Movimiento", "otros")];
const NOMBRE = { es: "Dividendo reinvertido", en: "Reinvested dividend", ca: "Dividend reinvertit" };
fs.mkdirSync(SAL, { recursive: true }); const log0 = console.log; console.log = (...a) => { log0(...a); fs.appendFileSync(path.join(SAL, "cifras.txt"), a.join(" ") + "\n"); };
const nav = await chromium.launch(); let mal = 0;
for (const [theme, lang] of [["green", "es"], ["light", "es"], ["green", "en"], ["green", "ca"]]) {
  const id = theme + "-" + lang;
  const ctx = await nav.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "es-ES", timezoneId: "Europe/Madrid" });
  const page = await ctx.newPage(); page.setDefaultTimeout(20_000);
  page.on("pageerror", (e) => { mal = 1; console.log(id, "ERROR DE PAGINA", e.message); });
  const foto = async (n) => { await page.waitForTimeout(900); await page.screenshot({ path: path.join(SAL, `${id}-${n}.png`) }); };
  const cifras = async (n) => { console.log(id, n, "|", (await gastosRoot(page).getByTestId("gastos-desglose").textContent()).replace(/\s+/g, " "), "| desborde", await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)); };
  try {
    await page.clock.install({ time: new Date("2026-12-22T12:00:00Z") });
    await seedLoggedInDashboard(page, estado(theme, lang, MARCADO));
    await page.goto("http://127.0.0.1:4999/");
    await page.locator(".botnav").waitFor(); await dismissNews(page);
    await page.waitForFunction(() => !document.getElementById("mc-load"));
    await page.locator('.botnav-tab[data-tour="gastos"]').click(); await gastosCifra(page).waitFor();
    await foto("1-gastos"); await cifras("antes");
    const filaPar = gastosRoot(page).locator(".v4-gastos-list-body button.v4-mov").filter({ hasText: NOMBRE[lang] }).first();
    await filaPar.scrollIntoViewIfNeeded(); await foto("2-lista-entrada");
    const gris = gastosRoot(page).locator(".gx-gris-it").filter({ hasText: NOMBRE[lang] }).first();
    console.log(id, "filas: suelta", await filaPar.count(), "en Inversiones", await gris.count());
    await filaPar.click(); await page.locator(".v4-exp-sheet").getByTestId("exp-traspaso-no").waitFor(); await foto("3-ficha-entrada");
    await page.locator(".v4-exp-sheet").getByTestId("exp-traspaso-no").scrollIntoViewIfNeeded(); await foto("4-ficha-boton");
    await page.locator(".v4-exp-sheet").getByTestId("exp-traspaso-no").click(); await foto("5-tras-el-no"); await cifras("despues");
  } catch (e) { mal = 1; console.log(id, "FALLA", e.message.slice(0, 600)); await page.screenshot({ path: path.join(SAL, `${id}-FALLA.png`) }).catch(() => {}); }
  // La salida, plegada en el bloque de Inversiones: se abre en una carga limpia.
  try {
    await page.evaluate(() => localStorage.clear()); await page.goto("http://127.0.0.1:4999/");
    await page.locator(".botnav").waitFor(); await dismissNews(page); await page.waitForFunction(() => !document.getElementById("mc-load"));
    await page.locator('.botnav-tab[data-tour="gastos"]').click(); await gastosCifra(page).waitFor();
    const gris = gastosRoot(page).locator(".gx-gris-it").filter({ hasText: NOMBRE[lang] });
    if (await gris.count()) { await gastosRoot(page).locator(".v4-gastos-list-body button.v4-mov").filter({ hasText: NOMBRE[lang] }).evaluateAll((l) => l.forEach((x) => x.remove())); await gastosAbreGasto(page, NOMBRE[lang]); await foto("6-ficha-salida"); }
  } catch (e) { console.log(id, "salida: sin foto", e.message.slice(0, 300)); }
  await ctx.close();
  // Más de un euro: las dos cuentan y la ficha lo pregunta.
  const ctx2 = await nav.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "es-ES", timezoneId: "Europe/Madrid" });
  const p2 = await ctx2.newPage(); p2.setDefaultTimeout(20_000);
  p2.on("pageerror", (e) => { mal = 1; console.log(id, "ERROR DE PAGINA", e.message); });
  const foto2 = async (n) => { await p2.waitForTimeout(900); await p2.screenshot({ path: path.join(SAL, `${id}-${n}.png`) }); };
  const cifras2 = async (n) => console.log(id, n, "|", (await gastosRoot(p2).getByTestId("gastos-desglose").textContent()).replace(/\s+/g, " "));
  try {
    await p2.clock.install({ time: new Date("2026-12-22T12:00:00Z") });
    await seedLoggedInDashboard(p2, estado(theme, lang, DUDA)); await p2.goto("http://127.0.0.1:4999/");
    await p2.locator(".botnav").waitFor(); await dismissNews(p2); await p2.waitForFunction(() => !document.getElementById("mc-load"));
    await p2.locator('.botnav-tab[data-tour="gastos"]').click(); await gastosCifra(p2).waitFor(); await foto2("7-duda-gastos"); await cifras2("duda");
    await gastosRoot(p2).locator(`button.v4-mov[data-expense-id="${DUDA[0].id}"]`).click();
    const si = p2.locator(".v4-exp-sheet").getByTestId("exp-dividendo-si"); await si.waitFor(); await foto2("8-duda-ficha");
    await si.click(); await foto2("9-duda-aceptada"); await cifras2("aceptada");
  } catch (e) { mal = 1; console.log(id, "DUDA FALLA", e.message.slice(0, 600)); await p2.screenshot({ path: path.join(SAL, `${id}-DUDA-FALLA.png`) }).catch(() => {}); }
  await ctx2.close();
}
await nav.close(); srv.close();
if (spawnSync(process.execPath, [".github/nube/bytes.mjs", SAL], { stdio: "inherit" }).status) mal = 1;
process.exit(mal);
