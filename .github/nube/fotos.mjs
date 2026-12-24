// Lo que se ahorra con cinco suscripciones («+3»), a una meta o a la despensa: a 360 y a 1440, claro y oscuro, en tres idiomas, y Enorme a 360. Datos inventados. Una hoja por combinación.
import { spawn } from "node:child_process"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const sal = path.resolve(process.argv[2]), aqui = process.cwd(); fs.mkdirSync(sal, { recursive: true });
const { chromium } = createRequire(path.join(aqui, "package.json"))("@playwright/test");
const fx = await import(pathToFileURL(path.join(aqui, "e2e/fixtures.mjs")).href);
spawn("npx", ["--yes", "serve", "public", "-l", "4999"], { stdio: "ignore", detached: true }).unref();
const URL0 = "http://127.0.0.1:4999/"; for (let i = 0; i < 60; i++) { try { if ((await fetch(URL0)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
const cobro = (name, day, i, amount) => ({ id: name.slice(0, 2) + i, date: `2026-${String(4 + i).padStart(2, "0")}-${day}T10:00:00Z`, amount, category: "suscripciones", merchant: name, source: "ob", ent: "trade_republic", status: "BOOK" });
const serie = (name, day, de, a) => [de, de, de, a, a, a].map((x, i) => cobro(name, day, i, x));
const cinco = () => [...serie("Netflix", "05", 13.99, 14.99), ...serie("Spotify", "09", 10.99, 11.99), ...serie("Gimnasio Roble de la Avenida", "02", 29.9, 32.5), ...serie("Disney Plus", "12", 9.99, 10.99), ...serie("HBO Max", "15", 9.99, 11.99)];
const VIAJE = { id: "viaje", name: "Viaje", emoji: "✈️", target: 900, saved: 120, monthly: 50, deadline: null, done: false };
const st = (despensa) => ({ __seedOnce: true, budget: despensa ? 900 : 1000, bankTx: [], flows: [], oneoffs: [], debts: [], goals: [VIAJE], fixed: [], subsDentro: [], accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "ambos", spendFrom: true }],
  expenses: despensa ? [...cinco().slice(0, 18), { ...cobro("Nómina Empresa SL", "03", 5, -930), category: "ingreso" }, { ...cobro("Mercado Roble", "05", 5, 841.52), category: "super" }] : cinco() });
const br = await chromium.launch(); let mal = 0;
async function va(et, ancho, alto, settings, despensa) {
  const movil = ancho < 800, c = await br.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: movil ? 2 : 1, hasTouch: movil, isMobile: movil, locale: "es-ES", timezoneId: "Europe/Madrid", serviceWorkers: "block" }), page = await c.newPage(), fotos = [];
  page.on("pageerror", (e) => { mal++; console.log(et, "ERROR", String(e).slice(0, 200)); });
  const foto = async (n) => { await page.waitForTimeout(1300); const b = await page.screenshot(); fotos.push([n, b.toString("base64")]); fs.mkdirSync(path.join(sal, et), { recursive: true }); fs.writeFileSync(path.join(sal, et, n + ".png"), b);
    const f = await page.evaluate(() => { const h = document.querySelector(".ch-hoja"); if (!h) return ""; const w = h.getBoundingClientRect(), r = []; for (const x of h.querySelectorAll("*")) { const q = x.getBoundingClientRect(); if (q.width && (q.left < w.left - 1 || q.right > w.right + 1) && !x.closest("svg,.ardilla,.ard,.cm-escena,.cm-monton")) r.push(x.className || x.tagName); } return r.slice(0, 5).join(" | "); });
    if (f) console.log(et, n, "SE SALE", f), mal++; };
  try {
    const s = st(despensa); await fx.installFixtureClock(page);
    await fx.seedLoggedInDashboard(page, { ...s, settings: { autoPrices: false, globito: true, expenseBanks: ["trade_republic"], ...settings }, __cloudRows: { expenses: s.expenses.map((e) => ({ id: e.id, user_id: "e2e-user", fecha: e.date, comercio: e.merchant, importe: e.amount, cat: e.category, source: "manual", _e2ePullVisible: true })) } });
    await page.goto(URL0); await page.waitForFunction(() => !document.getElementById("mc-load") && document.querySelector(".botnav"), null, { timeout: 30000 }); await fx.dismissNews(page); await page.waitForTimeout(1500);
    const hoja = page.locator(".ch-hoja"), id = async (n) => { const l = page.getByTestId(n); await l.waitFor({ timeout: 15000 }); return l; }, boton = async (k) => hoja.getByRole("button", { name: await page.evaluate((k) => t(k), k), exact: true });
    const ojo = (q, va, toca) => { const ok = JSON.stringify(va) === JSON.stringify(toca); console.log(et, q, ok ? "bien" : "MAL va " + JSON.stringify(va) + " toca " + JSON.stringify(toca)); if (!ok) mal++; };
    const metas = () => page.evaluate(() => (mcLoadRaw(mcStateKey()).goals || []).map((g) => [g.name, g.target, g.monthly, g.saved]));
    const todo = () => page.evaluate(() => { const f = (x) => JSON.stringify(x, (k, v) => (k === "_savedAt" ? undefined : v)), s = MC_ASIST.st.current; return [f(s), f(mcLoadRaw(mcStateKey())), dashboardBudgetStats(s).remaining]; });
    await page.locator(".page-live .ardilla").first().click(); await hoja.waitFor(); await hoja.locator('[data-pregunta="dinero"]').last().click(); await (await boton("cb_ver")).click();
    const filas = (await id("cb-sube")).getByRole("checkbox"), n = await filas.count(); ojo("filas", n, despensa ? 3 : 5);
    if (despensa) await page.getByTestId("cb-sube").getByRole("checkbox", { name: /Netflix/ }).click(); else { for (let i = 0; i < n; i++) await filas.nth(i).click(); await foto("1-marcadas"); }
    await page.getByTestId("cb-quitar").click(); await id("cb-baja"); if (!despensa) await foto("2-bajas"); await page.getByTestId("cb-listo").click(); await page.getByTestId("cb-baja").waitFor({ state: "detached" }); await foto("3-en-vigilancia");
    if (despensa) {
      const b = await boton("cm_desp"); await b.waitFor(); await page.waitForTimeout(700); const antes = await todo(); await b.click(); await id("cm-final"); await foto("4-despensa"); await page.waitForTimeout(4500); await foto("5-despensa-quieta");
      ojo("la despensa no cambia nada", await todo(), antes); await page.goBack(); await page.getByTestId("cm-final").waitFor({ state: "detached" }); await foto("6-al-volver");
    } else {
      ojo("mas", await hoja.locator(".cb-mas").allInnerTexts(), ["+3"]);
      await (await boton("cm_meta")).click(); await (await boton("cm_crear")).waitFor(); await foto("4-meta"); ojo("antes del botón", await metas(), [["Viaje", 900, 50, 120]]);
      await (await boton("cm_crear")).click(); await id("cm-final"); await foto("5-creada"); await page.waitForTimeout(5000); await foto("6-creada-quieta"); ojo("meta creada", (await metas()).map((m) => m.slice(1)), [[900, 50, 120], [989.52, 82.46, 0]]);
      await page.getByTestId("cm-inicio").click(); await id("cm-aviso"); await foto("7-inicio-aviso"); await page.getByTestId("cm-aviso").waitFor({ state: "detached", timeout: 15000 }); await foto("8-inicio");
    }
  } catch (e) { mal++; console.log(et, "ROTO", String(e).slice(0, 500)); fs.writeFileSync(path.join(sal, et + "-roto.png"), await page.screenshot().catch(() => Buffer.alloc(0))); }
  await c.close();
  const h = await br.newPage({ viewport: { width: movil ? 5 * 372 : 3 * 912, height: 400 } });
  await h.setContent(`<body style="margin:0;background:#777;font:16px sans-serif"><div style="display:grid;grid-template-columns:repeat(${movil ? 5 : 3},1fr);gap:8px;padding:6px">${fotos.map(([n, b]) => `<div>${et} ${n}<img style="width:100%;display:block" src="data:image/png;base64,${b}"></div>`).join("")}</div>`);
  await h.screenshot({ path: path.join(sal, "hoja-" + et + ".png"), fullPage: true }); await h.close(); console.log(et, "hecho", fotos.length);
}
const lang = process.env.SPEC;
for (const theme of ["cyber", "light"]) for (const d of [false, true]) { const q = d ? "despensa" : "meta"; await va(`360-${lang}-${theme}-${q}`, 360, 780, { theme, lang }, d); await va(`1440-${lang}-${theme}-${q}`, 1440, 900, { theme, lang }, d); }
for (const d of [false, true]) await va(`360-${lang}-enorme-${d ? "despensa" : "meta"}`, 360, 780, { theme: d ? "green" : "light", lang, textSize: "huge" }, d);
await br.close(); console.log("MAL", mal); process.exit(mal ? 1 : 0);
