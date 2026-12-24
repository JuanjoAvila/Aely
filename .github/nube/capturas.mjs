// Lámina de «Ver cuáles han subido»: el recorrido a 412x755 en dos temas, y Enorme a 360 en tres idiomas. Datos inventados.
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
const raras = { fixed: [{ id: "r-nube", name: "Nube Pro", amount: 36, bankAmount: 72, freq: "trimestral", months: [3, 6, 9, 12], day: 5, account: "trade_republic", category: "suscripciones" }],
  expenses: [...base({}).expenses, ...[["2025-12", 60], ["2026-03", 60], ["2026-06", 72], ["2026-09", 72]].map(([m, amount], i) => ({ ...serie("Nube Pro", "05", amount, amount)[0], id: "nu" + i, date: m + "-05T10:00:00Z", reciboId: "r-nube" })), ...serie("PayPal", "12", 9.99, 10.49)] };
const br = await chromium.launch(); let mal = 0;
async function va(et, viewport, settings, extra) {
  const c = await br.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: "es-ES", timezoneId: "Europe/Madrid", serviceWorkers: "block" }), page = await c.newPage();
  page.on("pageerror", (e) => { mal++; console.log(et, "ERROR", String(e).slice(0, 200)); });
  const foto = async (n) => { await page.waitForTimeout(1100); await page.screenshot({ path: path.join(sal, `${et}-${n}.png`) }); };
  try {
    await fx.installFixtureClock(page); await fx.seedLoggedInDashboard(page, { ...base(settings), ...extra }); await page.goto(URL0);
    await page.waitForFunction(() => !document.getElementById("mc-load") && document.querySelector(".botnav"), null, { timeout: 30000 }); await fx.dismissNews(page); await page.waitForTimeout(1500);
    await page.locator(".ardilla").first().click(); await page.locator('[data-pregunta="dinero"]').click();
    const ver = page.getByRole("button", { name: await page.evaluate(() => t("cb_ver")) }); await ver.waitFor(); await foto(1);
    await ver.click(); await foto(2);
    const f = page.getByRole("checkbox"); if (extra) for (const b of await f.all()) await b.click(); else { await f.nth(0).click(); await f.nth(1).click(); } await foto(3);
    await page.getByTestId("cb-quitar").click(); await foto(4);
    await page.getByTestId("cb-listo").click(); await foto(5);
    await page.getByRole("button", { name: await page.evaluate(() => t("cb_vigilo")) }).click(); await foto(6);
  } catch (e) { mal++; console.log(et, "ROTO", String(e).slice(0, 400)); await page.screenshot({ path: path.join(sal, et + "-roto.png") }).catch(() => {}); }
  await c.close(); console.log(et, "hecho");
}
for (const theme of ["green", "light"]) await va("n-" + theme, { width: 412, height: 755 }, { theme, lang: "es" });
for (const lang of ["es", "en", "ca"]) for (const theme of ["green", "light"]) await va(`xl-${lang}-${theme}`, { width: 360, height: 740 }, { theme, lang, textSize: "huge" });
await va("r-green", { width: 412, height: 980 }, { theme: "green", lang: "es" }, raras);
for (const lang of ["es", "ca"]) await va(`xr-${lang}-light`, { width: 360, height: 1500 }, { theme: "light", lang, textSize: "huge" }, raras);
await br.close(); process.exit(mal ? 1 : 0);
