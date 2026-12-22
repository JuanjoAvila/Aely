/* Cartera, Gastos y Plan bajo la barra de estado, y Recibos vacío. 360x800, datos inventados. */
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { chromium } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, estadoHeredado } from "../../e2e/fixtures.mjs";
import { publicYBytes } from "./comun.mjs";
const SAL = path.resolve(process.argv[2] || "test-results"), PUB = path.resolve("public");
publicYBytes(SAL);
const TIPO = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2", ".wasm": "application/wasm" };
const srv = http.createServer((q, r) => {
  const p = decodeURIComponent(new URL(q.url, "http://x").pathname), f = path.join(PUB, p === "/" ? "index.html" : p);
  if (!f.startsWith(PUB + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { "content-type": TIPO[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
await new Promise((ok) => srv.listen(4999, "127.0.0.1", ok));
const nav = await chromium.launch(); let mal = 0;
async function abre(estado, theme, lang, pestana, tam = [360, 800]) {
  const ctx = await nav.newContext({ viewport: { width: tam[0], height: tam[1] }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "es-ES", timezoneId: "Europe/Madrid", serviceWorkers: "block" });
  const page = await ctx.newPage(); page.setDefaultTimeout(20_000);
  page.on("pageerror", (e) => { mal = 1; console.log("ERROR DE PAGINA", e.message); });
  await page.clock.install({ time: new Date("2026-10-14T12:00:00Z") });
  await seedLoggedInDashboard(page, { ...estado, settings: { ...estado.settings, autoPrices: false, theme, lang } });
  await page.goto("http://127.0.0.1:4999/"); await page.locator(".botnav").waitFor(); await page.waitForFunction(() => !document.getElementById("mc-load")); await dismissNews(page);
  await page.addStyleTag({ content: ":root:root:root{--safe-top:40px!important}#sb{position:fixed;inset:0 0 auto;height:40px;z-index:99999;display:flex;justify-content:space-between;align-items:center;padding:0 22px;font:600 15px sans-serif;pointer-events:none}" });
  await page.evaluate((c) => { const d = document.createElement("div"); d.id = "sb"; d.style.color = c; d.innerHTML = "<span>13:28</span><span>5G ▂▄▆ 82%</span>"; document.body.appendChild(d); }, theme === "light" ? "#111" : "#fff");
  await page.locator(`.botnav-tab[data-tour="${pestana}"]`).click(); await page.waitForTimeout(1200);
  return { ctx, page };
}
const foto = async (page, n) => { await page.waitForTimeout(500); await page.screenshot({ path: path.join(SAL, n + ".png") }); };
const baja = (page, y) => page.locator(".page-scroll-host").evaluate((e, y) => { e.scrollTop = y; }, y);
const con = async (n, f) => { try { await f(); } catch (e) { mal = 1; console.log(n, "FALLA", e.message.slice(0, 500)); } };
const b = estadoHeredado("2026-10-14"), lleno = { ...b, obAccounts: b.obAccounts.map((o) => ({ ...o, key: o.id })) };
for (const tema of ["green", "light"]) for (const [p, ys] of [["cartera", [0, 45, 200]], ["gastos", [0, 200]], ["plan", [0, 60]]]) await con(tema + p, async () => {
  const { ctx, page } = await abre(lleno, tema, "es", p);
  for (const y of ys) { await baja(page, y); await foto(page, `${p}-${tema}-${y}`); } await ctx.close();
});
for (const p of ["cartera", "gastos"]) await con("tableta" + p, async () => { const { ctx, page } = await abre(lleno, "light", "es", p, [834, 700]); for (const y of [0, 110]) { await baja(page, y); await foto(page, `tableta-${p}-${y}`); } await ctx.close(); });
const vacio = { budget: 1100, fixed: [], debts: [], goals: [], flows: [], oneoffs: [], bankTx: [], reservaLog: [], aportaciones: [{ id: "a1", name: "Fondo demo", amount: 150, ent: "myinvestor" }], settings: { expenseBanks: ["sabadell"] },
  accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta demo", value: 1200, role: "diario", spendFrom: true }],
  expenses: [{ id: "n1", date: "2026-10-03T10:00:00.000Z", amount: -2500, category: "ingreso", merchant: "Nómina sintética", ent: "sabadell", source: "manual" }] };
const cargo = (m) => ({ id: "sp" + m, merchant: "Spotify", date: `2026-${String(m).padStart(2, "0")}-12`, amount: 10.99, ent: "sabadell", category: "otros", source: "ob", status: "BOOK" });
for (const [n, e, tema, lang] of [["vacio", vacio, "green", "es"], ["vacio", vacio, "light", "es"], ["vacio", vacio, "green", "en"], ["vacio", vacio, "green", "ca"],
  ["cargos", { ...vacio, expenses: vacio.expenses.concat([7, 8, 9, 10].map(cargo)) }, "light", "es"], ["estreno", { ...vacio, expenses: [], aportaciones: [] }, "green", "es"]]) await con(n + tema + lang, async () => {
  const { ctx, page } = await abre(e, tema, lang, "plan"); await foto(page, `recibos-${n}-${tema}-${lang}`);
  if (n === "vacio" && lang === "es") { await page.getByTestId("plan-reparto-chip").click(); await page.waitForTimeout(600); await foto(page, `recibos-${n}-${tema}-hoja`); }
  await ctx.close();
});
await nav.close(); srv.close(); process.exit(mal);
