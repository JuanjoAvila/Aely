// Lámina de «A una meta», «A la despensa» (final) y la vuelta a Inicio: 412x755 en dos temas, y Enorme a 360 en tres idiomas. Datos inventados.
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
    const boton = async (k) => page.locator(".ch-hoja").getByRole("button", { name: await page.evaluate((k) => t(k), k), exact: true });
    await (await boton("cb_ver")).click(); await page.getByTestId("cb-sube").getByRole("checkbox", { name: /Netflix/ }).click();
    await page.getByTestId("cb-quitar").click(); await page.getByTestId("cb-listo").click(); await page.getByTestId("cb-baja").waitFor({ state: "detached" }); await foto(1);
    if (extra) {
      await (await boton("cm_desp")).click(); await page.getByTestId("cm-final").waitFor(); await foto(2); await page.waitForTimeout(4500); await foto(3);
      await page.goBack(); await page.getByTestId("cm-final").waitFor({ state: "detached" }); await foto(4);
    } else {
      await (await boton("cm_meta")).click(); await (await boton("cm_crear")).waitFor(); await foto(2);
      const br2 = page.locator(".ch-hoja .ch-barras").last(); await br2.scrollIntoViewIfNeeded(); await page.waitForTimeout(600);
      const b = await br2.boundingBox(), en = (m) => [b.x + (b.width * (m - 0.5)) / 12, b.y + b.height / 2];
      await page.mouse.move(...en(12)); await page.mouse.down(); await page.mouse.move(...en(7), { steps: 6 }); await page.mouse.up(); await foto(3);
      await (await boton("cm_crear")).click(); await page.getByTestId("cm-final").waitFor(); await foto(4); await page.waitForTimeout(5000); await foto(5);
      await page.getByTestId("cm-inicio").click(); const av = page.getByTestId("cm-aviso"); await av.waitFor();
      const t0 = Date.now(); await av.evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));
      console.log(et, "aviso entero en", Date.now() - t0, "ms", JSON.stringify(await av.evaluate((e) => { const r = e.getBoundingClientRect(), n = document.querySelector(".botnav").getBoundingClientRect(), f = document.querySelector(".botnav-fab").getBoundingClientRect(), p = document.querySelector(".page-live"); return { opacidad: getComputedStyle(e).opacity, aviso: [r.top, r.bottom], barra: n.top, mas: f.top, sobra: p.scrollHeight - p.clientHeight }; })));
      await page.waitForTimeout(300); await page.screenshot({ path: path.join(sal, `${et}-6.png`) }); await av.waitFor({ state: "detached", timeout: 15000 }); await foto(7);
    }
  } catch (e) { mal++; console.log(et, "ROTO", String(e).slice(0, 400)); await page.screenshot({ path: path.join(sal, et + "-roto.png") }).catch(() => {}); }
  await c.close(); console.log(et, "hecho");
}
for (const theme of ["green", "light"]) { await va("n-" + theme, { width: 412, height: 755 }, { theme, lang: "es" }); await va("d-" + theme, { width: 412, height: 755 }, { theme, lang: "es" }, despensa); }
for (const lang of ["es", "en", "ca"]) { const v = { width: 360, height: 740 }; await va(`xl-${lang}-green`, v, { theme: "green", lang, textSize: "huge" }); await va(`xd-${lang}-light`, v, { theme: "light", lang, textSize: "huge" }, despensa); }
await br.close(); process.exit(mal ? 1 : 0);
