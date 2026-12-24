/* Dos máquinas. «alcance»: solo la prueba de los datos leídos transitivamente. «sonda»: qué se ve en la tarjeta mientras la despensa se recoge. */
import { spawn, spawnSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const S = path.resolve(process.argv[2]); fs.mkdirSync(S, { recursive: true });
const di = (l) => { console.log(l); fs.appendFileSync(path.join(S, "salida.txt"), l + "\n"); };
if (process.env.SPEC === "alcance") {
  fs.copyFileSync(process.env.RUNNER_TEMP + "/legible/index.html", "public/index.html");
  const r = spawnSync("node", ["tests/beta-sources.test.mjs"], { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, BETA_SOURCES_ONLY: "cada dato leído transitivamente", GITHUB_REF_NAME: "beta" } });
  di((r.stdout + r.stderr).slice(-3000)); di("ALCANCE EXIT " + r.status);
  fs.copyFileSync(process.env.RUNNER_TEMP + "/min.html", "public/index.html"); process.exit(r.status === null ? 9 : r.status);
}
const { chromium } = createRequire(path.resolve("package.json"))("@playwright/test"), fx = await import(pathToFileURL(path.resolve("e2e/fixtures.mjs")).href);
spawn("npx", ["--yes", "serve", "public", "-l", "4999"], { stdio: "ignore", detached: true }).unref();
const U = "http://127.0.0.1:4999/"; for (let i = 0; i < 60; i++) { try { if ((await fetch(U)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
const br = await chromium.launch(); let mal = 0;
for (let v = 1; v <= 3; v++) {
  const c = await br.newContext({ viewport: { width: 412, height: 755 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: "es-ES", timezoneId: "Europe/Madrid", recordVideo: { dir: path.join(S, "video"), size: { width: 412, height: 755 } } });
  const page = await c.newPage(); page.on("pageerror", (e) => { mal++; di("ERROR " + e); });
  const g = (i, dia, amount, category, merchant) => ({ id: "00000000-0000-4000-8000-00000000000" + i, date: dia + "T10:00:00.000Z", amount, category, merchant });
  const ex = [g(1, "2026-11-03", -930, "ingreso", "Nómina Empresa SL"), g(2, "2026-11-05", 910, "super", "Tienda inventada")];
  await fx.installFixtureClock(page, Date.parse("2026-11-21T12:00:00+01:00"));
  await fx.seedLoggedInDashboard(page, { budget: 900, accounts: [{ id: "c1", ent: "caixabank", name: "Cuenta inventada", value: 2380, spendFrom: true, role: "diario" }], fixed: [], expenses: ex,
    settings: { autoPrices: false, theme: "green", lang: "es", globito: true, expenseBanks: ["caixabank"] }, __cloudRows: { expenses: ex.map((e) => ({ id: e.id, user_id: "e2e-user", fecha: e.date, comercio: e.merchant, importe: e.amount, cat: e.category, source: "manual", _e2ePullVisible: true })) } });
  await page.goto(U); await page.waitForFunction(() => !document.getElementById("mc-load") && document.querySelector(".botnav"), null, { timeout: 30000 }); await fx.dismissNews(page);
  await page.waitForTimeout(1200); await page.screenshot({ path: path.join(S, `v${v}-antes.png`) });
  await page.evaluate(() => { const t0 = performance.now(), L = window.__L = []; let u = "";
    const f = () => { const s = document.querySelector(".page-live .v42-cycle-section"), q = (r) => { const n = r && r.querySelector(".v42-cycle-amount .num"); return n ? [getComputedStyle(n).visibility, n.innerText, n.textContent].join("|") : "no está"; };
      const card = s && [...s.querySelectorAll(".desp")].find((x) => !x.closest("[data-despensa]") && !x.hasAttribute("data-despensa"));
      const m = { real: q(card), copia: q(s && s.querySelector('[data-despensa="copia"]')), aviso: !!document.querySelector('[data-testid="despensa-deshacer"]') }, k = JSON.stringify(m);
      if (k !== u) { u = k; L.push([Math.round(performance.now() - t0), m]); } if (performance.now() - t0 < 6000) requestAnimationFrame(f); }; f(); });
  await page.locator(".page-live").getByTestId("despensa-franja").locator(".btn").tap();
  const t = Date.now(); let hecho = false;
  while (Date.now() - t < 4500) { const ms = Date.now() - t; await page.screenshot({ path: path.join(S, `v${v}-${String(ms).padStart(4, "0")}.png`) });
    if (!hecho && await page.getByTestId("despensa-deshacer").count()) { hecho = true; di(`v${v} al salir el aviso (${ms} ms): innerText de la primera = ` + JSON.stringify(await page.locator(".page-live .v42-cycle-amount .num").first().innerText())); }
    await page.waitForTimeout(90); }
  await page.waitForTimeout(1500); for (const x of await page.evaluate(() => window.__L)) di(`v${v} ` + JSON.stringify(x));
  await page.screenshot({ path: path.join(S, `v${v}-final.png`) }); await c.close();
}
await br.close(); process.exit(mal ? 1 : 0);
