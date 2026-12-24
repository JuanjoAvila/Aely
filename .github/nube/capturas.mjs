/* El aviso `gl_vuelve` pintado: él borra una meta en Plan, otro móvil le había aportado un gasto y, al volver a la app, la meta
   vuelve y se dice UNA vez. App real, nube de los fixtures. Datos inventados. */
import { spawn } from "node:child_process"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const sal = path.resolve(process.argv[2]), aqui = process.cwd(), PUERTO = process.env.PUERTO || "4999"; fs.mkdirSync(sal, { recursive: true });
const { chromium } = createRequire(path.join(aqui, "package.json"))("@playwright/test");
const fx = await import(pathToFileURL(path.join(aqui, "e2e/fixtures.mjs")).href);
if (!process.env.PUERTO) spawn("npx", ["--yes", "serve", "public", "-l", PUERTO], { stdio: "ignore", detached: true }).unref();
const URL0 = `http://127.0.0.1:${PUERTO}/`; for (let i = 0; i < 60; i++) { try { if ((await fetch(URL0)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
const G = "550e8400-e29b-41d4-a716-4466554400a1", META = { es: "Metas", en: "Goals", ca: "Metes" }, QUITA = { es: "Eliminar meta", en: "Delete goal", ca: "Elimina la meta" };
const estado = (settings) => ({ __seedOnce: true, gmLevel: 99, badges: ["first_goal","first_underbudget","first_reto","streak_3","save_100","save_500","save_1000","save_5000"], budget: 1000, bankTx: [], flows: [], oneoffs: [], debts: [], fixed: [],
  settings: { autoPrices: false, expenseBanks: ["trade_republic"], ...settings },
  accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "diario", spendFrom: true }],
  goals: [{ id: "viaje", name: "Viaje", emoji: "✈️", target: 1000, saved: 100, done: false, createdAt: "2026-08-01T10:00:00Z" }, { id: "bici", name: "Bici", emoji: "🚲", target: 400, saved: 50, done: false, createdAt: "2026-08-02T10:00:00Z" }],
  expenses: [{ id: G, date: "2026-09-20T12:00:00Z", amount: 250, category: "otros", merchant: "TRASPASO HUCHA", source: "ob", ent: "trade_republic", extId: "ref-hucha" }] });
const br = await chromium.launch(), linea = (l) => { console.log(l); fs.appendFileSync(path.join(sal, "salida.txt"), l + "\n"); }; let mal = 0;
async function va(et, viewport, settings) {
  const c = await br.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: "es-ES", timezoneId: "Europe/Madrid", serviceWorkers: "block" }), page = await c.newPage();
  page.on("pageerror", (e) => { mal++; linea(et + " ERROR " + String(e).slice(0, 200)); });
  const ver = () => page.evaluate(() => { const s = loadState(); return { metas: (s.goals || []).map((g) => g.id + ":" + g.saved).sort().join(), quitadas: ((s._goalSync || {}).quitadas || []).map((q) => q.g.id).join(), gasto: (s.expenses || []).map((e) => e.amount + ">" + (e.goalId || "-")).join() }; });
  const di = (ok, q) => { if (!ok) mal++; linea(`${et} ${ok ? "OK" : "MAL"} ${q}`); };
  try {
    await fx.installFixtureClock(page); await fx.seedLoggedInDashboard(page, estado(settings));
    await page.addInitScript(() => { window.__avisos = []; new MutationObserver(() => { const t = document.querySelector(".toast"), x = t && t.textContent; if (x && x !== window.__ultimo) window.__avisos.push(x); window.__ultimo = x; }).observe(document, { childList: true, subtree: true, characterData: true }); });
    await page.goto(URL0); await page.locator(".botnav").waitFor({ timeout: 30000 }); await page.waitForFunction(() => !document.getElementById("mc-load")); await fx.dismissNews(page);
    await fx.mirrorExpensesToCloud(page); await fx.esperaNubeQuieta(page);
    await page.locator('.botnav-tab[data-tour="plan"]').click(); await page.getByRole("tab", { name: META[settings.lang], exact: true }).click();
    await page.locator('[data-goal-id="viaje"]').click(); await page.locator('[data-act="ficha-editar"]').click();
    const quita = page.locator(".v4-sheet, [role=dialog]").getByRole("button", { name: QUITA[settings.lang] }).first(); await quita.scrollIntoViewIfNeeded(); await quita.click();
    await page.locator('[role="dialog"]').last().getByRole("button", { name: QUITA[settings.lang] }).last().click();
    await page.locator('[data-goal-id="viaje"]').waitFor({ state: "detached", timeout: 8000 }); await fx.esperaNubeQuieta(page);
    let v = await ver(); di(v.metas === "bici:50" && v.quitadas === "viaje", "borrada en Plan " + JSON.stringify(v));
    // El otro móvil marca el gasto; este vuelve a primer plano y relee la tabla.
    const src = await page.evaluate((id) => { const e = { ...loadState().expenses.find((x) => x.id === id), goalId: "viaje" }, r = window.__e2eCloudRows.expenses.find((x) => x.id === id); r.source = expenseSourceForCloud(e); window.__avisos.length = 0; document.dispatchEvent(new Event("visibilitychange")); return r.source; }, G);
    const av = page.locator(".toast"); await av.waitFor({ timeout: 10000 }); await page.waitForTimeout(500); await page.screenshot({ path: path.join(sal, et + "-aviso.png") });
    linea(et + " source " + src + " · caja " + JSON.stringify(await av.evaluate((e) => { const r = e.getBoundingClientRect(), n = document.querySelector(".botnav").getBoundingClientRect(); return { aviso: [r.left, r.top, r.right, r.bottom].map(Math.round), barra: Math.round(n.top), ancho: innerWidth }; })));
    await page.locator('[data-goal-id="viaje"]').waitFor({ timeout: 5000 }); await fx.esperaNubeQuieta(page);
    v = await ver(); di(v.metas === "bici:50,viaje:100" && v.quitadas === "" && v.gasto === "250>viaje", "vuelve " + JSON.stringify(v));
    const nube = await page.evaluate(() => window.__e2eCloudRows.app_state[0].data.goals.map((g) => g.id).sort().join()); di(nube === "bici,viaje", "la vuelta se sube: " + nube);
    const n0 = await page.evaluate(() => window.__e2eStateWrites || 0); await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await page.waitForTimeout(3500);
    const n1 = await page.evaluate(() => window.__e2eStateWrites || 0), avisos = await page.evaluate(() => window.__avisos); di(n1 === n0, `quieta al volver otra vez: ${n0} y ${n1} subidas`); di(avisos.length === 1 && avisos[0].includes("Viaje"), "avisos " + JSON.stringify(avisos));
    await page.screenshot({ path: path.join(sal, et + "-despues.png") });
  } catch (e) { mal++; linea(et + " ROTO " + String(e).slice(0, 500)); await page.screenshot({ path: path.join(sal, et + "-roto.png") }).catch(() => {}); }
  await c.close();
}
await Promise.all([va("es-green", { width: 412, height: 755 }, { theme: "green", lang: "es" }), va("en-light", { width: 412, height: 755 }, { theme: "light", lang: "en" }), va("ca-xl", { width: 360, height: 740 }, { theme: "green", lang: "ca", textSize: "huge" })]);
await br.close(); linea("mal " + mal); process.exit(mal ? 1 : 0);
