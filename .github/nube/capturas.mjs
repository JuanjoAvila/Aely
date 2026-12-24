// Logos de marca juntos en «en vigilancia»: tres y cinco. Datos inventados.
import { spawn } from "node:child_process"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const sal = path.resolve(process.argv[2]), aqui = process.cwd(); fs.mkdirSync(sal, { recursive: true });
const { chromium } = createRequire(path.join(aqui, "package.json"))("@playwright/test");
const fx = await import(pathToFileURL(path.join(aqui, "e2e/fixtures.mjs")).href);
spawn("npx", ["--yes", "serve", "public", "-l", "4999"], { stdio: "ignore", detached: true }).unref();
const URL0 = "http://127.0.0.1:4999/"; for (let i = 0; i < 60; i++) { try { if ((await fetch(URL0)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
const serie = (name, day, de, a) => [de, de, de, a, a, a].map((x, i) => ({ id: name.slice(0, 2) + i, date: `2026-${String(4 + i).padStart(2, "0")}-${day}T10:00:00Z`, amount: x, category: "suscripciones", merchant: name, source: "ob", ent: "trade_republic", status: "BOOK" }));
const base = (settings) => ({ __seedOnce: true, budget: 1000, bankTx: [], flows: [], oneoffs: [], debts: [], goals: [], fixed: [], subsDentro: [], settings: { autoPrices: false, expenseBanks: ["trade_republic"], ...settings },
  accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "ambos", spendFrom: true }],
  expenses: [...serie("Netflix", "05", 13.99, 14.99), ...serie("Spotify", "09", 10.99, 11.99), ...serie("Gimnasio Roble", "02", 29.9, 32.5)] });
const cobro = (o) => ({ ...serie("X", "05", 0, 0)[5], ...o });
const despensa = { budget: 900, expenses: [...base({}).expenses, cobro({ id: "no", merchant: "Nómina Empresa SL", amount: -930, category: "ingreso" }), cobro({ id: "me", merchant: "Mercado Roble", amount: 841.52, category: "super" })] };
const br = await chromium.launch(), solo = process.argv[3]; let mal = 0;
async function va(et, viewport, settings, extra) {
  if (solo && !new RegExp(solo).test(et)) return;
  const c = await br.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: "es-ES", timezoneId: "Europe/Madrid", serviceWorkers: "block" }), page = await c.newPage();
  page.on("pageerror", (e) => { mal++; console.log(et, "ERROR", String(e).slice(0, 200)); });
  const foto = async (n) => { await page.waitForTimeout(1100); await page.screenshot({ path: path.join(sal, `${et}-${n}.png`) }); };
  try {
    await fx.installFixtureClock(page); await fx.seedLoggedInDashboard(page, { ...base(settings), ...extra }); await page.goto(URL0);
    await page.waitForFunction(() => !document.getElementById("mc-load") && document.querySelector(".botnav"), null, { timeout: 30000 }); await fx.dismissNews(page); await page.waitForTimeout(1500);
    await page.locator(".ardilla").first().click(); await page.locator('[data-pregunta="dinero"]').click();
    await page.locator(".ch-hoja").getByRole("button", { name: await page.evaluate(() => t("cb_ver")), exact: true }).click();
    const cajas = page.getByTestId("cb-sube").getByRole("checkbox"), n = await cajas.count(); console.log(et, "marcadas", n); if (n !== (extra ? 5 : 3)) mal++;
    for (let i = 0; i < n; i++) await cajas.nth(i).click(); await foto("elegir");
    await page.getByTestId("cb-quitar").click(); await page.getByTestId("cb-listo").waitFor(); await foto("bajas"); await page.getByTestId("cb-listo").click();
    await page.getByTestId("cb-baja").waitFor({ state: "detached" }); await foto("juntos");
  } catch (e) { mal++; console.log(et, "ROTO", String(e).slice(0, 400)); await page.screenshot({ path: path.join(sal, et + "-roto.png") }).catch(() => {}); }
  await c.close(); console.log(et, "hecho");
}
const cinco = { expenses: [...base({}).expenses, ...serie("Disney Plus", "12", 9.99, 10.99), ...serie("HBO Max", "15", 9.99, 11.99)] };
for (const theme of ["green", "light"]) for (const [q, x] of [["tres", undefined], ["cinco", cinco]]) await va(q + "-" + theme, { width: 412, height: 755 }, { theme, lang: "es" }, x);
await va("cinco-enorme", { width: 360, height: 740 }, { theme: "green", lang: "es", textSize: "huge" }, cinco);
await br.close(); process.exit(mal ? 1 : 0);
