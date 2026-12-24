// Las suscripciones que han subido, en el chat de la ardilla: a 360 y a 1440, claro y oscuro, en tres idiomas, y Enorme a 360. Datos inventados. Una hoja por combinación.
import { spawn } from "node:child_process"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const sal = path.resolve(process.argv[2]), aqui = process.cwd(); fs.mkdirSync(sal, { recursive: true });
const { chromium } = createRequire(path.join(aqui, "package.json"))("@playwright/test");
const fx = await import(pathToFileURL(path.join(aqui, "e2e/fixtures.mjs")).href);
spawn("npx", ["--yes", "serve", "public", "-l", "4999"], { stdio: "ignore", detached: true }).unref();
const URL0 = "http://127.0.0.1:4999/"; for (let i = 0; i < 60; i++) { try { if ((await fetch(URL0)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
const cobro = (name, day, i, amount) => ({ id: name.slice(0, 2) + i, date: `2026-${String(4 + i).padStart(2, "0")}-${day}T10:00:00Z`, amount, category: "suscripciones", merchant: name, source: "ob", ent: "trade_republic", status: "BOOK" });
const serie = (name, day, de, a) => [de, de, de, a, a, a].map((x, i) => cobro(name, day, i, x));
const st = () => ({ budget: 1000, bankTx: [], flows: [], oneoffs: [], debts: [], goals: [], subsDentro: [], accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "ambos", spendFrom: true }],
  fixed: [{ id: "r-nube", name: "Nube Pro", amount: 36, bankAmount: 72, freq: "trimestral", months: [3, 6, 9, 12], day: 5, account: "trade_republic", category: "suscripciones" }],
  expenses: [...serie("Netflix", "05", 13.99, 14.99), ...serie("Spotify", "09", 10.99, 11.99), ...serie("Gimnasio Roble de la Avenida", "02", 29.9, 32.5),
    ...[["2025-12", 60], ["2026-03", 60], ["2026-06", 72], ["2026-09", 72]].map(([m, amount], i) => ({ ...cobro("Nube Pro", "05", 0, amount), id: "nu" + i, date: m + "-05T10:00:00Z", reciboId: "r-nube" }))] });
const br = await chromium.launch(); let mal = 0;
async function va(et, ancho, alto, settings) {
  const movil = ancho < 800, c = await br.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: movil ? 2 : 1, hasTouch: movil, isMobile: movil, locale: "es-ES", timezoneId: "Europe/Madrid", serviceWorkers: "block" }), page = await c.newPage(), fotos = [];
  page.on("pageerror", (e) => { mal++; console.log(et, "ERROR", String(e).slice(0, 200)); });
  const foto = async (n) => { await page.waitForTimeout(1300); const b = await page.screenshot(); fotos.push([n, b.toString("base64")]); fs.mkdirSync(path.join(sal, et), { recursive: true }); fs.writeFileSync(path.join(sal, et, n + ".png"), b);
    const f = await page.evaluate(() => { const h = document.querySelector(".ch-hoja"); if (!h) return ""; const w = h.getBoundingClientRect(), r = []; for (const x of h.querySelectorAll("*")) { const q = x.getBoundingClientRect(); if (q.width && (q.left < w.left - 1 || q.right > w.right + 1) && !x.closest("svg,.ardilla")) r.push(x.className || x.tagName); } return r.slice(0, 5).join(" | "); });
    if (f) console.log(et, n, "SE SALE", f), mal++; };
  try {
    const s = st(); await fx.installFixtureClock(page);
    await fx.seedLoggedInDashboard(page, { ...s, settings: { autoPrices: false, globito: true, expenseBanks: ["trade_republic"], ...settings }, __cloudRows: { expenses: s.expenses.map((e) => ({ id: e.id, user_id: "e2e-user", fecha: e.date, comercio: e.merchant, importe: e.amount, cat: e.category, source: "manual", _e2ePullVisible: true })) } });
    await page.goto(URL0); await page.waitForFunction(() => !document.getElementById("mc-load") && document.querySelector(".botnav"), null, { timeout: 30000 }); await fx.dismissNews(page); await page.waitForTimeout(1500);
    await foto("1-inicio"); await page.locator(".page-live .ardilla").first().click(); await page.locator(".ch-hoja").waitFor(); await foto("2-abre");
    const hoja = page.locator(".ch-hoja"), ult = () => hoja.locator(".ch-tarj").last(), va1 = async (id) => { const l = page.getByTestId(id); await l.waitFor({ timeout: 10000 }); return l; };
    await hoja.locator('[data-pregunta="dinero"]').last().click(); await ult().waitFor(); await ult().locator(".ch-btn.btn-primary").waitFor({ timeout: 10000 }); await foto("3-dinero");
    await ult().locator(".ch-btn.btn-primary").click(); const sube = await va1("cb-sube"); await foto("4-han-subido");
    const filas = sube.getByRole("checkbox"), n = await filas.count(); if (n !== 4) { mal++; console.log(et, "FILAS", n, "tocan 4"); }
    for (let i = 0; i < n; i++) await filas.nth(i).click(); await foto("5-marcadas"); console.log(et, "BOTON", (await page.getByTestId("cb-quitar").innerText()).replace(/\s+/g, " "));
    await page.getByTestId("cb-quitar").click(); await va1("cb-baja"); await foto("6-bajas"); await page.getByTestId("cb-listo").scrollIntoViewIfNeeded(); await foto("7-bajas-abajo");
    await page.getByTestId("cb-listo").click(); await page.getByTestId("cb-baja").waitFor({ state: "detached" }); await foto("8-en-vigilancia");
    await ult().locator(".ch-btn").first().click(); await va1("cb-vigila"); await foto("9-lo-que-vigila");
  } catch (e) { mal++; console.log(et, "ROTO", String(e).slice(0, 500)); fs.writeFileSync(path.join(sal, et + "-roto.png"), await page.screenshot().catch(() => Buffer.alloc(0))); }
  await c.close();
  const h = await br.newPage({ viewport: { width: movil ? 5 * 372 : 3 * 912, height: 400 } });
  await h.setContent(`<body style="margin:0;background:#777;font:16px sans-serif"><div style="display:grid;grid-template-columns:repeat(${movil ? 5 : 3},1fr);gap:8px;padding:6px">${fotos.map(([n, b]) => `<div>${et} ${n}<img style="width:100%;display:block" src="data:image/png;base64,${b}"></div>`).join("")}</div>`);
  await h.screenshot({ path: path.join(sal, "hoja-" + et + ".png"), fullPage: true }); await h.close(); console.log(et, "hecho", fotos.length);
}
for (const lang of ["es", "en", "ca"]) for (const theme of ["cyber", "light"]) { await va(`360-${lang}-${theme}`, 360, 780, { theme, lang }); await va(`1440-${lang}-${theme}`, 1440, 900, { theme, lang }); }
await va("360-es-green", 360, 780, { theme: "green", lang: "es" });
for (const lang of ["es", "en", "ca"]) await va(`360-${lang}-enorme`, 360, 780, { theme: "light", lang, textSize: "huge" });
await br.close(); console.log("MAL", mal); process.exit(mal ? 1 : 0);
