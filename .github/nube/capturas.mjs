/* Arreglo A MANO de un gasto ligado a una meta que ya no existe, en la app de la 330: ficha del gasto, «Meta borrada», quitar.
   Datos inventados, nube de los fixtures. */
import { spawn } from "node:child_process"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const sal = path.resolve(process.argv[2]), aqui = process.cwd(), PUERTO = process.env.PUERTO || "4999"; fs.mkdirSync(sal, { recursive: true });
const { chromium } = createRequire(path.join(aqui, "package.json"))("@playwright/test");
const fx = await import(pathToFileURL(path.join(aqui, "e2e/fixtures.mjs")).href);
if (!process.env.PUERTO) spawn("npx", ["--yes", "serve", "public", "-l", PUERTO], { stdio: "ignore", detached: true }).unref();
const URL0 = `http://127.0.0.1:${PUERTO}/`; for (let i = 0; i < 60; i++) { try { if ((await fetch(URL0)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
const G = "550e8400-e29b-41d4-a716-4466554400a1", BORRADA = { es: "Meta borrada", en: "Deleted goal", ca: "Meta esborrada" };
const e = (id, dia, amount, category, extra = {}) => ({ id, date: "2026-09-" + dia + "T12:00:00Z", amount, category, merchant: id, source: "ob", ent: "trade_republic", ...extra });
const estado = (settings) => ({ __seedOnce: true, budget: 1000, bankTx: [], flows: [], oneoffs: [], debts: [], fixed: [], goals: [],
  settings: { autoPrices: false, expenseBanks: ["trade_republic"], ...settings },
  accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "diario", spendFrom: true }],
  expenses: [e("550e8400-e29b-41d4-a716-4466554400a2", "26", 20, "super", { merchant: "Super" }), e("550e8400-e29b-41d4-a716-4466554400a3", "20", 30, "compras", { merchant: "Compra" }),
    e(G, "20", 250, "otros", { merchant: "TRASPASO HUCHA", extId: "ref-hucha", goalId: "viaje" })] });
const br = await chromium.launch(), linea = (l) => { console.log(l); fs.appendFileSync(path.join(sal, "salida.txt"), l + "\n"); }; let mal = 0;
async function va(et, viewport, settings) {
  const c = await br.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: "es-ES", timezoneId: "Europe/Madrid", serviceWorkers: "block" }), page = await c.newPage();
  page.on("pageerror", (x) => { mal++; linea(et + " ERROR " + String(x).slice(0, 200)); });
  const di = (ok, q) => { if (!ok) mal++; linea(`${et} ${ok ? "OK" : "MAL"} ${q}`); };
  const cifra = async () => (await fx.gastosCifra(page).textContent()).replace(/[^0-9]/g, "");
  const ver = () => page.evaluate((id) => { const s = loadState(), x = s.expenses.find((y) => y.id === id), r = window.__e2eCloudRows.expenses.find((y) => y.id === id); return { gastos: s.expenses.map((y) => y.amount + ">" + (y.goalId || "-")).sort().join(), pend: !!x.metaPend, nube: r && r.source }; }, G);
  const entra = async () => { await page.locator(".botnav").waitFor({ timeout: 30000 }); await page.waitForFunction(() => !document.getElementById("mc-load")); await fx.dismissNews(page); };
  const espera = async (q) => { for (let i = 0; i < 40 && (await cifra()) !== q; i++) await page.waitForTimeout(250); return cifra(); };
  try {
    await fx.installFixtureClock(page); await fx.seedLoggedInDashboard(page, estado(settings)); await page.goto(URL0); await entra();
    await fx.mirrorExpensesToCloud(page); await fx.esperaNubeQuieta(page);
    await page.locator('.botnav-tab[data-tour="gastos"]').click();
    di((await espera("5000")) === "5000", "antes cuentan 50,00: " + await cifra() + " " + JSON.stringify(await ver()));
    await (await fx.gastosGrisFila(page, "TRASPASO HUCHA")).click(); await page.getByTestId("exp-meta").waitFor();
    const val = await page.getByTestId("exp-meta-value").textContent(); di(val === BORRADA[settings.lang], "la ficha dice " + val);
    await page.getByTestId("exp-meta").click(); const b = page.getByTestId("exp-meta-quitar"); await b.waitFor(); await b.scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
    linea(et + " boton: " + await b.textContent()); await page.screenshot({ path: path.join(sal, et + "-ficha.png") }); await b.click();
    await page.getByTestId("exp-meta-value").waitFor({ state: "detached", timeout: 8000 }); await page.waitForTimeout(400); await page.screenshot({ path: path.join(sal, et + "-quitada.png") });
    await page.locator(".v4-sheet-back").click({ position: { x: 5, y: 5 } }); await page.locator(".v4-sheet-back").waitFor({ state: "detached" });
    di((await espera("30000")) === "30000", "despues cuentan 300,00: " + await cifra()); await fx.esperaNubeQuieta(page);
    let v = await ver(); di(v.gastos === "20>-,250>-,30>-" && !v.pend && !!v.nube && !v.nube.includes("~meta."), "guardado y en la nube " + JSON.stringify(v));
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await fx.esperaNubeQuieta(page);
    v = await ver(); di(v.gastos === "20>-,250>-,30>-" && (await cifra()) === "30000", "al volver a la app sigue igual " + await cifra() + " " + JSON.stringify(v)); await page.screenshot({ path: path.join(sal, et + "-despues.png") });
  } catch (x) { mal++; linea(et + " ROTO " + String(x).slice(0, 500)); await page.screenshot({ path: path.join(sal, et + "-roto.png") }).catch(() => {}); }
  await c.close();
}
await Promise.all([va("es-green", { width: 412, height: 755 }, { theme: "green", lang: "es" }), va("en-light", { width: 412, height: 755 }, { theme: "light", lang: "en" }), va("ca-xl", { width: 360, height: 740 }, { theme: "green", lang: "ca", textSize: "huge" })]);
await br.close(); linea("mal " + mal); process.exit(mal ? 1 : 0);
