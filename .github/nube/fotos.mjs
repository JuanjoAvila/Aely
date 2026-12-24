// El chat de la ardilla a 360 y a 1440, claro y oscuro, en tres idiomas, y Enorme a 360. Datos inventados. Una hoja por combinación.
import { spawn } from "node:child_process"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const sal = path.resolve(process.argv[2]), aqui = process.cwd(); fs.mkdirSync(sal, { recursive: true });
const { chromium } = createRequire(path.join(aqui, "package.json"))("@playwright/test");
const fx = await import(pathToFileURL(path.join(aqui, "e2e/fixtures.mjs")).href);
spawn("npx", ["--yes", "serve", "public", "-l", "4999"], { stdio: "ignore", detached: true }).unref();
const URL0 = "http://127.0.0.1:4999/"; for (let i = 0; i < 60; i++) { try { if ((await fetch(URL0)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
let k = 0; const id = () => "00000000-0000-4000-8000-" + String(++k).padStart(12, "0");
const g = (dia, amount, category, merchant) => ({ id: id(), date: dia + "T10:00:00.000Z", amount, category, merchant: merchant || "Tienda inventada" });
const recibo = (i, name, amount, day, mas) => ({ id: i, name, amount, day, freq: "mes", account: "caixabank", ...mas });
const SUBS = [29.96, 29.96, 32.95, 32.95, 32.95, 33.95, 33.95, 43.95, 44.95, 44.95, 44.95], SUPER = [210.4, 188.2, 201.7, 195.3, 220.8, 205.6, 214.9, 230.1, 210.4, 190.07, 201.33];
const st = () => ({ budget: 900, budgetCycle: false, accounts: [{ id: "c1", ent: "caixabank", name: "Cuenta inventada", value: 18240.6, spendFrom: true, role: "ambos" }],
  expenses: [...SUBS.flatMap((x, i) => { const m = "2026-" + String(i + 1).padStart(2, "0"); return [g(m + "-02", x, "suscripciones", "Cine inventado"), g(m + "-05", SUPER[i], "super")]; }), g("2026-12-02", 44.95, "suscripciones", "Cine inventado"), g("2026-12-10", 312.27, "super")],
  fixed: [recibo("f1", "Móvil e internet", 32.9, 24), recibo("f2", "Luz", 45.5, 28, { variable: true }), recibo("f3", "Seguro del hogar", 18.4, 29)] });
const br = await chromium.launch(); let mal = 0;
async function va(et, ancho, alto, settings) {
  const movil = ancho < 800, c = await br.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: movil ? 2 : 1, hasTouch: movil, isMobile: movil, locale: "es-ES", timezoneId: "Europe/Madrid", serviceWorkers: "block" }), page = await c.newPage(), fotos = [];
  page.on("pageerror", (e) => { mal++; console.log(et, "ERROR", String(e).slice(0, 200)); });
  const foto = async (n) => { await page.waitForTimeout(1300); const b = await page.screenshot(); fotos.push([n, b.toString("base64")]); fs.mkdirSync(path.join(sal, et), { recursive: true }); fs.writeFileSync(path.join(sal, et, n + ".png"), b);
    const f = await page.evaluate(() => { const h = document.querySelector(".ch-hoja"); if (!h) return ""; const w = h.getBoundingClientRect(), r = []; for (const x of h.querySelectorAll("*")) { const q = x.getBoundingClientRect(); if (q.width && (q.left < w.left - 1 || q.right > w.right + 1) && !x.closest("svg,.ardilla")) r.push(x.className || x.tagName); } return r.slice(0, 5).join(" | "); });
    if (f) console.log(et, n, "SE SALE", f); };
  try {
    const s = st(); await fx.installFixtureClock(page, Date.parse("2026-12-23T12:00:00+01:00"));
    await fx.seedLoggedInDashboard(page, { ...s, settings: { autoPrices: false, globito: true, ...settings }, __cloudRows: { expenses: s.expenses.map((e) => ({ id: e.id, user_id: "e2e-user", fecha: e.date, comercio: e.merchant, importe: e.amount, cat: e.category, source: "manual", _e2ePullVisible: true })) } });
    await page.goto(URL0); await page.waitForFunction(() => !document.getElementById("mc-load") && document.querySelector(".botnav"), null, { timeout: 30000 }); await fx.dismissNews(page); await page.waitForTimeout(1500);
    await foto("1-inicio"); await page.locator(".page-live .ardilla").first().click(); await page.locator(".ch-hoja").waitFor(); await foto("2-abre");
    let i = 2; for (const q of ["dinero", "llego", "semana"]) { const van = await page.locator(".ch-resp").count(); await page.locator(`.ch-hoja [data-pregunta="${q}"]`).last().click(); await page.waitForFunction((v) => document.querySelectorAll(".ch-resp").length > v, van, { timeout: 10000 }); await foto(++i + "-" + q); }
    const campo = page.locator(".ch-hoja input, .ch-hoja textarea").first(); await campo.fill({ es: "¿Compro acciones?", en: "Should I buy shares?", ca: "Compro accions?" }[settings.lang]); await campo.press("Enter"); await foto("6-otra");
  } catch (e) { mal++; console.log(et, "ROTO", String(e).slice(0, 500)); fs.writeFileSync(path.join(sal, et + "-roto.png"), await page.screenshot().catch(() => Buffer.alloc(0))); }
  await c.close();
  const h = await br.newPage({ viewport: { width: movil ? 6 * 372 : 3 * 912, height: 400 } });
  await h.setContent(`<body style="margin:0;background:#777;font:16px sans-serif"><div style="display:grid;grid-template-columns:repeat(${movil ? 6 : 3},1fr);gap:8px;padding:6px">${fotos.map(([n, b]) => `<div>${et} ${n}<img style="width:100%;display:block" src="data:image/png;base64,${b}"></div>`).join("")}</div>`);
  await h.screenshot({ path: path.join(sal, "hoja-" + et + ".png"), fullPage: true }); await h.close(); console.log(et, "hecho", fotos.length);
}
for (const lang of ["es", "en", "ca"]) for (const theme of ["cyber", "light"]) { await va(`360-${lang}-${theme}`, 360, 780, { theme, lang }); await va(`1440-${lang}-${theme}`, 1440, 900, { theme, lang }); }
await va("360-es-green", 360, 780, { theme: "green", lang: "es" });
for (const lang of ["es", "en", "ca"]) await va(`360-${lang}-enorme`, 360, 780, { theme: "light", lang, textSize: "huge" });
await br.close(); console.log("MAL", mal); process.exit(mal ? 1 : 0);
