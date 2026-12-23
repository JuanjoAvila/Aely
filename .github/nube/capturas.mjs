/* SPEC=unit: sintaxis, unitarios y topes. SPEC=ab*: fotogramas del calendario con la CPU x6, la rama contra su base, alternadas en la misma máquina. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync, spawn } from "node:child_process"; import { pathToFileURL } from "node:url";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, SP = process.env.SPEC; fs.mkdirSync(SAL, { recursive: true });
const corre = (c, a, o = {}) => spawnSync(c, a, { encoding: "utf8", maxBuffer: 1 << 28, ...o });
const out = []; const di = (s) => { console.log(s); out.push(s); fs.writeFileSync(SAL + "/salida.txt", out.join("\n") + "\n"); };
if (SP === "unit") {
  let mal = 0;
  const l = ["scripts/check-syntax.mjs", "scripts/guard-privacy.mjs", ...["marcas-logos", "relevant-tests", "ci-reparto-e2e", "docs-frescura", "sw-trozos-sin-red", "puerta-trozo", "calendario-subs", "suscripciones-deteccion",
    "gastos-subs-ya-recibo", "i18n-keys", "i18n-bundle", "security", "beta-sources", "presupuesto-rendimiento"].map((x) => `tests/${x}.test.mjs`)].filter((f) => fs.existsSync(f) || (di("NO EXISTE " + f), 0));
  for (const f of l) { const r = corre("node", [f]); di(`EXIT ${r.status} ${f}`); if (r.status) { mal = 1; di((r.stdout + r.stderr).slice(-1500)); } }
  process.exit(mal);
}
const B = T + "/base", ok = (r) => { if (r.status) { console.log(r.stdout.slice(-1500), r.stderr.slice(-1500)); process.exit(5); } };
// La base no está subida: es este mismo árbol con lo nuevo de src/ deshecho.
ok(corre("git", ["worktree", "add", "--detach", B, "HEAD"]));
ok(corre("git", ["apply", "-"], { cwd: B, input: (await import("./base.mjs")).default })); fs.symlinkSync(path.resolve("node_modules"), B + "/node_modules");
ok(corre("npm", ["run", "build"], { cwd: B })); for (const f of ["minify-html", "csp-sellar"]) ok(corre("node", [`scripts/${f}.mjs`], { cwd: B }));
const DIR = { base: B, rama: process.cwd() }, PU = { base: 5341, rama: 5342 };
for (const v in DIR) di(`${v}: marcas.js ${fs.existsSync(DIR[v] + "/public/marcas.js")} index ${fs.statSync(DIR[v] + "/public/index.html").size}`);
const sv = Object.keys(DIR).map((v) => spawn("npx", ["--yes", "serve", "public", "-l", String(PU[v])], { cwd: DIR[v], stdio: "ignore", detached: true }));
const { chromium } = await import(pathToFileURL(path.resolve("node_modules/@playwright/test/index.mjs")));
const F = await import(pathToFileURL(path.resolve("e2e/fixtures.mjs")));
for (const p of Object.values(PU)) for (let i = 0; ; i++) { try { if ((await fetch(`http://127.0.0.1:${p}/`)).ok) break; } catch {} if (i > 90) process.exit(6); await new Promise((r) => setTimeout(r, 1000)); }
const c = (id, d, a, m, k) => ({ id, date: d + "T12:00:00Z", amount: a, category: k, merchant: m, source: "ob", ent: "trade_republic" });
const nombres = ["Netflix", "iCloud", "YouTube Premium", "DAZN", "Crunchyroll", "PlayStation Plus", "OpenAI ChatGPT", "Disney Plus", "Taller Barro", "Gimnasio Tres"], exp = [];
nombres.forEach((n, j) => [5, 6, 7, 8, 9].forEach((m) => { const d = 2 + (j >> 1) * 5 + (j % 2 ? 0 : j % 4); if (m < 9 || d < 26) exp.push(c(`s${j}${m}`, `2026-0${m}-${String(d).padStart(2, "0")}`, 5 + j, n, "suscripciones")); }));
for (let i = 0; i < 900; i++) exp.push(c("g" + i, new Date(Date.UTC(2026, 8, 25) - Math.floor(i / 4) * 864e5).toISOString().slice(0, 10), 3 + (i * 7) % 40, "Compra " + (i % 60), ["super", "bares", "compras", "salud"][i % 4]));
const estado = { budget: 1000, settings: { autoPrices: false, theme: "green", lang: "es", expenseBanks: ["trade_republic"] },
  accounts: [{ id: "tr", ent: "trade_republic", name: "Efectivo", value: 3000, role: "ambos", spendFrom: true }], expenses: exp };
const G = {}; const mete = (v, k, m) => ((G[v] ||= {})[k] ||= []).push(m);
const nav = await chromium.launch();
async function pasada(v, foto) {
  const ctx = await nav.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: "es-ES", serviceWorkers: "block" }), page = await ctx.newPage();
  await F.installFixtureClock(page); await F.seedLoggedInDashboard(page, structuredClone(estado));
  await page.goto(`http://127.0.0.1:${PU[v]}/`); await page.locator(".botnav").waitFor(); await page.waitForFunction(() => !document.getElementById("mc-load")); await F.dismissNews(page);
  const cdp = await ctx.newCDPSession(page);
  const barra = (id) => page.evaluate((x) => document.querySelector(`.botnav-tab[data-tour="${x}"]`).click(), id);
  const mide = async (k, gesto, tras = 1200) => {
    await page.evaluate(() => { const M = window.__m = { d: [], on: true }; let a = 0; const f = (x) => { if (!M.on) return; M.d.push(x - a); a = x; requestAnimationFrame(f); }; requestAnimationFrame((x) => { a = x; requestAnimationFrame(f); }); });
    await gesto(); await page.waitForTimeout(tras);
    mete(v, k, await page.evaluate(() => { const M = window.__m; M.on = false; return { malos: M.d.filter((x) => x > 32).length, peor: Math.round(Math.max(...M.d)), f: M.d.length }; })); await page.waitForTimeout(700);
  };
  const mes = () => page.evaluate(() => document.querySelector("[data-cal]").textContent.length + "|" + document.querySelector('[data-testid="sub-cal"]').innerText.slice(0, 60));
  const dedo = (sig) => async () => {
    const r = await page.locator("[data-cal]").boundingBox(), y = r.y + r.height / 2, a = sig ? 330 : 90, b = sig ? 90 : 330;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: a, y }] });
    for (let i = 1; i <= 14; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: a + ((b - a) * i) / 14, y }] }); await new Promise((q) => setTimeout(q, 16)); }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const subs = () => page.evaluate(() => document.querySelector('[role="tab"][data-gx-tab="subs"]').click());
  await page.waitForTimeout(1500); await barra("gastos"); await page.waitForTimeout(1500);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  await mide("entra la primera vez", async () => { await subs(); await page.locator('[data-cal][data-listo="1"]').first().waitFor(); }, 2500);
  if (foto) await page.screenshot({ path: `${SAL}/${SP}-${v}.png` });
  for (let i = 0; i < 3; i++) {
    const m0 = await mes(); await mide("pasa de mes con el dedo", dedo(false)); if ((await mes()) === m0) { di(`${v}: el gesto no pasó de mes`); process.exitCode = 7; }
    await mide("vuelve de mes con el dedo", dedo(true)); if ((await mes()) !== m0) { di(`${v}: no volvió al mes`); process.exitCode = 8; }
    await mide("toca un día", () => page.evaluate(() => document.querySelector('[data-cal] [data-d="12"]').click())); await page.evaluate(() => document.querySelector('[data-cal] [data-d="12"]').click()); await page.waitForTimeout(900);
    await barra("plan"); await page.waitForTimeout(1800); await mide("vuelve de Plan", () => barra("gastos")); await page.waitForTimeout(600);
  }
  await ctx.close();
}
for (let i = 0; i < 6; i++) for (const v of i % 2 ? ["rama", "base"] : ["base", "rama"]) await pasada(v, !i);
const med = (l) => l.slice().sort((a, b) => a - b)[l.length >> 1], media = (l) => (l.reduce((a, b) => a + b, 0) / l.length).toFixed(1);
for (const k of Object.keys(G.rama)) for (const v of ["base", "rama"]) { const l = G[v][k]; di(`${k.padEnd(28)} ${v} n=${l.length} >32ms media ${media(l.map((x) => x.malos))} de ${media(l.map((x) => x.f))} · peor mediana ${med(l.map((x) => x.peor))} max ${Math.max(...l.map((x) => x.peor))}`); }
await nav.close(); for (const s of sv) try { process.kill(-s.pid); } catch {}
process.exit(process.exitCode || 0);
