// Textos nuevos a 360 y a 1440, claro y oscuro, en un idioma por máquina (SPEC). Datos inventados. Una hoja por combinación.
import { spawn } from "node:child_process"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const sal = path.resolve(process.argv[2]), aqui = process.cwd(); fs.mkdirSync(sal, { recursive: true });
const { chromium } = createRequire(path.join(aqui, "package.json"))("@playwright/test");
const fx = await import(pathToFileURL(path.join(aqui, "e2e/fixtures.mjs")).href);
const URL0 = process.env.BASE_FOTOS || "http://127.0.0.1:4999/";
if (!process.env.BASE_FOTOS) spawn("npx", ["--yes", "serve", "public", "-l", "4999"], { stdio: "ignore", detached: true }).unref();
for (let i = 0; i < 60; i++) { try { if ((await fetch(URL0)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
const YM = 2026 * 12 + 8, SB = "sabadell";
const g = (id, d, amount, category, merchant, mas) => ({ id, date: `2026-09-${String(d).padStart(2, "0")}T10:00:00.000Z`, amount, category, merchant, ent: SB, source: "manual", ...mas });
const ob = (n, d, amount, category, merchant, ent) => g("550e8400-e29b-41d4-a716-44665544000" + n, d, amount, category, merchant, { source: "ob", ent });
const gastos = [
  g("n1", 3, -2100, "ingreso", "Nómina Empresa SL"), g("s1", 5, 120.5, "super", "Mercado Roble"), g("c1", 26, 14.2, "restaurante", "Cafetería Olmo"), g("i1", 26, -45, "ingreso", "Devolución Tienda Pino"),
  ob(1, 25, 80, "otros", "Disposición oficina", "caixabank"), ob(2, 24, 60, "otros", "Envío a otra cuenta", "caixabank"), ob(3, 24, -60, "traspaso", "Entrada en cuenta", "revolut"), g("m1", 23, 50, "viajes", "Vuelos Nube", { goalId: "g1" })];
const estado = (settings, mas) => ({ __seedOnce: true, _historyOwner: "e2e-user", lastBackup: "2026-09-26", budget: 1200, bankTx: [], flows: [], reservaLog: [], aportaciones: [],
  accounts: [{ id: "sb", ent: SB, name: "Cuenta", value: 640, role: "ambos", spendFrom: true }, { id: "cx", ent: "caixabank", name: "Cuenta A", value: 920, role: "diario" }, { id: "rv", ent: "revolut", name: "Cuenta B", value: 1080, role: "diario" }],
  fixed: [{ id: "r1", name: "Comunidad", amount: 95, freq: "mes", day: 28, account: SB }, { id: "r2", name: "Alquiler", amount: 450, freq: "mes", day: 30, account: SB }, { id: "r3", name: "Agua", amount: 30, freq: "trimestral", day: 20, account: SB }, { id: "r4", name: "Internet", amount: 39.9, freq: "mes", day: 12, account: SB }],
  oneoffs: [{ id: "itv", name: "ITV del coche", amount: 45.6, day: 12, month: 10, year: 2026, account: SB }],
  debts: [{ id: "d1", ent: "familia", name: "Préstamo del piso", value: 12000, original: 12000, monthly: 260, months: 40, day: 28, asOf: YM - 6, account: SB }, { id: "d2", ent: "familia", name: "Financiación de la bicicleta", value: 400, original: 600, monthly: 50, amort: 50, months: 8, asOf: YM - 2, account: SB }],
  goals: [{ id: "g1", name: "Viaje a Japón", emoji: "✈️", target: 3000, saved: 100, deadline: null }, { id: "g2", name: "Coche", emoji: "🚗", target: 5000, saved: 400, monthly: 100, deadline: null }],
  expenses: gastos, __cloudRows: { expenses: gastos.map((e) => ({ id: e.id, user_id: "e2e-user", fecha: e.date, comercio: e.merchant, importe: e.amount, cat: e.category, nota: null, ob_name: null, source: (e.source === "ob" ? "ob:" : "manual:") + e.ent })) },
  settings: { autoPrices: false, simpleMode: false, budgetCycle: false, expenseBanks: [SB, "caixabank", "revolut"], ...settings }, ...mas });
const br = await chromium.launch(); let mal = 0;
async function va(et, ancho, alto, settings, pasos, mas) {
  const movil = ancho < 800, c = await br.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: movil ? 2 : 1, hasTouch: movil, isMobile: movil, locale: "es-ES", timezoneId: "Europe/Madrid", serviceWorkers: "block" });
  const page = await c.newPage(), fotos = []; page.setDefaultTimeout(9000);
  page.on("pageerror", (e) => { mal++; console.log(et, "ERROR", String(e).slice(0, 200)); });
  const foto = async (n) => { await page.waitForTimeout(1100); const b = await page.screenshot(); fotos.push([n, b.toString("base64")]); fs.mkdirSync(path.join(sal, et), { recursive: true }); fs.writeFileSync(path.join(sal, et, n + ".png"), b);
    // Texto cortado o que se sale por los lados, solo en lo que se ve: es lo que una frase nueva puede romper. Y llaves sin rellenar.
    const f = await page.evaluate(() => { const r = [], W = innerWidth; for (const x of document.querySelectorAll(".page-live *,.v4-sheet *,.rpt-sheet *,.askbox *,[role=dialog] *")) { const t = [...x.childNodes].filter((n) => n.nodeType === 3 && n.data.trim()).map((n) => n.data.trim()).join(" "); if (!t) continue; const q = x.getBoundingClientRect(); if (!q.width || q.bottom < 0 || q.top > innerHeight) continue; const top = document.elementFromPoint(Math.max(0, Math.min(W - 1, q.left + q.width / 2)), Math.max(0, Math.min(innerHeight - 1, q.top + q.height / 2))); if (!top || !(x.contains(top) || top.contains(x))) continue;
      if (/\{[a-z]+\}|undefined|NaN/.test(t)) r.push("CRUDO " + t.slice(0, 60)); else if (q.right > W + 1 || q.left < -1) r.push("SALE " + t.slice(0, 60)); else if (x.scrollWidth > x.clientWidth + 1 && x.clientWidth && getComputedStyle(x).overflowX !== "visible") r.push("CORTA " + t.slice(0, 60)); } return [...new Set(r)].slice(0, 6); });
    if (f.length) { console.log(et, n, f.join(" | ")); if (f.some((x) => x.startsWith("CRUDO"))) mal++; } };
  const paso = async (n, fn) => { try { await fn(); await foto(n); } catch (e) { mal++; console.log(et, n, "ROTO", String(e).slice(0, 260).replace(/\s+/g, " ")); fs.mkdirSync(path.join(sal, et), { recursive: true }); fs.writeFileSync(path.join(sal, et, n + "-roto.png"), await page.screenshot().catch(() => Buffer.alloc(0))); } };
  const T = (k, v) => page.evaluate(([k, v]) => (v ? tf(k, v) : t(k)), [k, v]);
  const carga = async () => { await page.goto(URL0); await page.waitForFunction(() => !document.getElementById("mc-load") && document.querySelector(".botnav"), null, { timeout: 30000 }); await fx.dismissNews(page); await page.waitForTimeout(900); };
  try {
    await fx.installFixtureClock(page); await fx.seedLoggedInDashboard(page, estado(settings, mas)); await carga();
    const ir = async (p) => { await page.locator(`.botnav-tab[data-tour="${p}"]`).click(); await page.waitForTimeout(700); };
    await pasos({ page, paso, T, carga, ir, plan: async (s) => { await carga(); await ir("plan"); if (s) { await page.locator(`.page-live .v4-seg-btn[data-seg="${s}"]`).click(); await page.waitForTimeout(700); } }, gasto: async (n) => { await carga(); await ir("gastos"); await fx.gastosAbreGasto(page, n); } });
  } catch (e) { mal++; console.log(et, "ROTO", String(e).slice(0, 400)); }
  await c.close();
  const h = await br.newPage({ viewport: { width: movil ? 6 * 372 : 3 * 912, height: 400 } });
  await h.setContent(`<body style="margin:0;background:#777;font:16px sans-serif"><div style="display:grid;grid-template-columns:repeat(${movil ? 6 : 3},1fr);gap:8px;padding:6px">${fotos.map(([n, b]) => `<div>${et} ${n}<img style="width:100%;display:block" src="data:image/png;base64,${b}"></div>`).join("")}</div>`);
  await h.screenshot({ path: path.join(sal, "hoja-" + et + ".png"), fullPage: true }); await h.close(); console.log(et, "hecho", fotos.length);
}
const todo = async ({ page, paso, T, plan, gasto, carga, ir }) => {
  const seg = page.locator('.page-live .v4-screen > [data-seg="recibos"]'), ficha = (q) => page.locator(q).first().click();
  await paso("01-plan-recibos", () => plan("recibos"));
  await paso("02-plan-abajo", () => seg.getByTestId("plan-summary").scrollIntoViewIfNeeded());
  await paso("03-recibo", async () => { await plan("recibos"); await seg.locator(".v4-charge").first().click(); await page.locator('.v4-sheet[data-sheet="recibo"]').waitFor(); });
  await paso("04-gestionar", async () => { await plan("recibos"); await seg.getByTestId("plan-todos").click(); await page.locator('[data-bills-manage] [data-screen="bills-home"]').waitFor(); });
  await paso("05-gestionar-al-ano", () => page.locator("[data-bills-hero]").click());
  await paso("06-reparto", async () => { await plan(); await page.getByTestId("plan-reparto-chip").click(); await page.getByTestId("plan-reparto-hoja").waitFor(); });
  await paso("07-deudas", () => plan("deudas"));
  await paso("08-deuda-sin-dia", async () => { await ficha('[data-debt-id="d2"]'); await page.locator(".rpt-sheet").waitFor(); });
  await paso("09-deuda-editar", async () => { await page.locator('.rpt-sheet [data-act="ficha-editar"]').click(); });
  await paso("10-metas", () => plan("metas"));
  await paso("11-meta-sin-aportacion", async () => { await ficha('[data-goal-id="g1"]'); await page.locator(".rpt-sheet").waitFor(); });
  await paso("12-meta-editar", async () => { await page.locator('.rpt-sheet [data-act="ficha-editar"]').click(); });
  await paso("13-gastos", async () => { await carga(); await ir("gastos"); });
  await paso("14-filtros", async () => { await fx.gastosAbreFiltros(page); });
  await paso("15-ciclo", async () => { await page.locator('.v4-gastos-filter-sheet [data-periodo="cycle"]').click(); await page.locator(".gx-fil-nube").scrollIntoViewIfNeeded(); });
  await paso("16-gasto-ficha", () => gasto("Disposición oficina"));
  await paso("17-gasto-paga-un-recibo", async () => { await page.getByTestId("exp-receipt").click(); await page.waitForTimeout(700); await page.getByTestId("exp-receipt-diag").or(page.getByText(await T("f_receipt_none"))).first().scrollIntoViewIfNeeded().catch(() => {}); });
  await paso("17b-retirada", async () => { await gasto("Disposición oficina"); await page.getByTestId("exp-withdrawal").click(); await page.getByText(await T("f_withdraw_title")).first().waitFor(); });
  await paso("18-gasto-de-meta", async () => { await gasto("Vuelos Nube"); await page.getByTestId("exp-meta").click(); await page.waitForTimeout(700); await page.getByText(await T("f_meta_hint")).first().scrollIntoViewIfNeeded(); });
};
const sencillo = async ({ page, paso, ir }) => { await paso("19-sencillo", async () => { await ir("plan"); await page.locator(".page-live .v4-plan-cover-simple").waitFor(); }); };
const sinNomina = async ({ page, paso, ir }) => { await paso("20-sin-nomina", async () => { await ir("gastos"); await fx.gastosAbreFiltros(page); await page.locator('.v4-gastos-filter-sheet [data-periodo="cycle"]').click(); await page.getByText(await page.evaluate(() => t("g_cycle_none_t"))).first().scrollIntoViewIfNeeded(); }); };
const vacio = async ({ paso, plan, carga, ir }) => { await paso("21-plan-vacio", () => plan("recibos")); await paso("22-gastos-vacio", async () => { await carga(); await ir("gastos"); }); };
const sinRecibo = async ({ page, paso, gasto, T }) => { await paso("23-ningun-recibo", async () => { await gasto("Mercado Roble"); await page.getByTestId("exp-receipt").click(); await page.waitForTimeout(700); await page.getByText(await T("f_receipt_none")).first().scrollIntoViewIfNeeded(); }); };
const lang = process.env.SPEC, SIN = gastos.filter((e) => e.id !== "n1" && e.id !== "i1");
for (const [an, al] of [[360, 780], [1440, 900]]) for (const theme of ["cyber", "light"]) { const e = `${an}-${lang}-${theme}`, s = { theme, lang };
  await va(e, an, al, s, todo); await va(e + "-sencillo", an, al, { ...s, simpleMode: true }, sencillo);
  await va(e + "-justo", an, al, { ...s, simpleMode: true, expenseBanks: [SB] }, sencillo, { accounts: [{ id: "sb", ent: SB, name: "Cuenta", value: -800, role: "ambos", spendFrom: true }] }); await va(e + "-sin-recibo", an, al, s, sinRecibo, { debts: [], oneoffs: [], fixed: [{ id: "r4", name: "Internet", amount: 39.9, freq: "anual", month: 3, day: 12, account: SB }] }); await va(e + "-sin-nomina", an, al, s, sinNomina, { expenses: SIN, __cloudRows: { expenses: [] } }); await va(e + "-vacio", an, al, s, vacio, { expenses: [], __cloudRows: { expenses: [] }, fixed: [], debts: [], goals: [], oneoffs: [] }); if (process.env.SOLO_UNA) break; }
await br.close(); console.log("MAL", mal); process.exit(mal ? 1 : 0);
