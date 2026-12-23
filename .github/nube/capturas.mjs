/* SPEC=unit: sintaxis y unitarios asociados. SPEC=ab*: fotogramas con la CPU x4 al cambiar de pestaña con el calendario
   puesto, la rama contra la 341, alternadas en la misma máquina. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync, spawn } from "node:child_process"; import { pathToFileURL } from "node:url";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, SP = process.env.SPEC; fs.mkdirSync(SAL, { recursive: true });
const corre = (c, a, o = {}) => spawnSync(c, a, { encoding: "utf8", maxBuffer: 1 << 28, ...o });
const out = []; const di = (s) => { console.log(s); out.push(s); fs.writeFileSync(SAL + "/salida.txt", out.join("\n") + "\n"); };
if (SP === "unit") {
  let mal = 0;
  const l = ["scripts/check-syntax.mjs", "scripts/guard-privacy.mjs", ...["relevant-tests", "ci-reparto-e2e", "docs-frescura", "gastos-active-bus", "gastos-cabecera-grande-ciclo", "gastos-mes-madrid", "gastos-periodo", "gastos-v5-cifra", "gastos-subs-ya-recibo",
    "gastos-recibo-sin-marca", "calendario-subs", "suscripciones-deteccion", "help-assistant", "i18n-keys", "i18n-bundle", "security", "beta-sources", "auth-disposal", "presupuesto-rendimiento"].map((x) => `tests/${x}.test.mjs`)];
  for (const f of l) { const r = corre("node", [f]); di(`EXIT ${r.status} ${f}`); if (r.status) { mal = 1; di((r.stdout + r.stderr).slice(-1500)); } }
  process.exit(mal);
}
const B = T + "/b341", ok = (r) => { if (r.status) { console.log(r.stdout.slice(-1500), r.stderr.slice(-1500)); process.exit(5); } };
// La 341 no está subida: es este mismo árbol con lo nuevo de src/ deshecho.
ok(corre("git", ["worktree", "add", "--detach", B, "HEAD"]));
ok(corre("git", ["apply", "-"], { cwd: B, input: (await import("./base.mjs")).default })); fs.symlinkSync(path.resolve("node_modules"), B + "/node_modules");
ok(corre("npm", ["run", "build"], { cwd: B })); for (const f of ["minify-html", "csp-sellar"]) ok(corre("node", [`scripts/${f}.mjs`], { cwd: B }));
const DIR = { v341: B, rama: process.cwd() }, PU = { v341: 5341, rama: 5342 };
const sv = Object.keys(DIR).map((v) => spawn("npx", ["--yes", "serve", "public", "-l", String(PU[v])], { cwd: DIR[v], stdio: "ignore", detached: true }));
const { chromium } = await import(pathToFileURL(path.resolve("node_modules/@playwright/test/index.mjs")));
const F = await import(pathToFileURL(path.resolve("e2e/fixtures.mjs")));
for (const p of Object.values(PU)) for (let i = 0; ; i++) { try { if ((await fetch(`http://127.0.0.1:${p}/`)).ok) break; } catch {} if (i > 90) process.exit(6); await new Promise((r) => setTimeout(r, 1000)); }
const c = (id, d, a, m, k) => ({ id, date: d + "T12:00:00Z", amount: a, category: k, merchant: m, source: "ob", ent: "trade_republic" });
const nombres = ["Netflix", "iCloud", "Taller Barro", "Prensa Uno", "Musica Dos", "Gimnasio Tres"], exp = [];
nombres.forEach((n, j) => [5, 6, 7, 8, 9].forEach((m) => { if (m < 9 || j < 3) exp.push(c(`s${j}${m}`, `2026-0${m}-${String(4 + j * 4).padStart(2, "0")}`, 5 + j, n, "suscripciones")); }));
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
  // Mide fotogramas y lo que cambia en Gastos desde el principio del gesto hasta un segundo después.
  const mide = async (k, gesto) => {
    await page.evaluate(() => { const M = window.__m = { d: [], n: 0, on: true }; let a = performance.now(); const r = document.querySelector(".gx-root");
      M.o = new MutationObserver((l) => { M.n += l.length; }); if (r) M.o.observe(r, { subtree: true, childList: true, attributes: true, characterData: true });
      const f = (x) => { if (!M.on) return; M.d.push(x - a); a = x; requestAnimationFrame(f); }; requestAnimationFrame((x) => { a = x; requestAnimationFrame(f); }); });
    await gesto(); await page.waitForTimeout(1000);
    mete(v, k, await page.evaluate(() => { const M = window.__m; M.on = false; M.o.disconnect(); return { malos: M.d.filter((x) => x > 32).length, peor: Math.round(Math.max(...M.d)), n: M.n, f: M.d.length }; }));
    await page.waitForTimeout(2200);
  };
  const dedo = (sig) => async () => {
    const [a, b] = sig ? [372, 40] : [80, 372], y = await page.evaluate(() => { const e = document.querySelector('.page-scroll-host [data-testid="gastos-cifra"]'); const r = e && e.getBoundingClientRect(); return r ? r.top + r.height / 2 : 200; });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: a, y }] });
    for (let i = 1; i <= 14; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: a + ((b - a) * i) / 14, y }] }); await new Promise((r) => setTimeout(r, 16)); }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const secc = () => page.locator(".gx-root").getAttribute("data-secc"), act = () => page.locator(".botnav-tab.active").getAttribute("data-tour");
  const subs = async () => { await barra("gastos"); await page.waitForTimeout(800); await page.evaluate(() => document.querySelector('[role="tab"][data-gx-tab="subs"]').click()); await page.locator('[data-cal][data-listo="1"]').first().waitFor(); await page.waitForTimeout(1200); };
  await page.waitForTimeout(1500); await subs(); for (const t of ["plan", "cartera", "inicio"]) { await barra(t); await page.waitForTimeout(700); }
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const espera = async (t) => { if ((await act()) !== t) { di(`${v}: el gesto no llegó a ${t}`); process.exitCode = 7; } };
  for (let i = 0; i < 3; i++) {
    await subs();
    await mide("sale a Plan con el dedo", dedo(true)); await espera("plan"); await mide("vuelve de Plan con el dedo", dedo(false)); await espera("gastos");
    if (foto && !i) { di(`${v}: al volver está en ${await secc()}`); await page.screenshot({ path: `${SAL}/${SP}-${v}-vuelve.png` }); }
    await subs(); await mide("sale a Inicio con el dedo", dedo(false)); await espera("inicio"); await mide("vuelve de Inicio con el dedo", dedo(true)); await espera("gastos");
    await subs(); await mide("sale a Cartera por la barra", () => barra("cartera")); await mide("vuelve de Cartera por la barra", () => barra("gastos"));
    await subs(); await barra("inicio"); await page.waitForTimeout(2600);
    await mide("Ver todo de Inicio", () => page.evaluate(() => document.querySelector('[data-testid="inicio-recent"] .v4-section-h .link').click())); await espera("gastos");
    if ((await secc()) !== "movs") { di(`${v}: «Ver todo» no acaba en movs`); process.exitCode = 8; }
  }
  await ctx.close();
}
for (let i = 0; i < 4; i++) for (const v of i % 2 ? ["rama", "v341"] : ["v341", "rama"]) await pasada(v, !i);
const med = (l) => l.slice().sort((a, b) => a - b)[l.length >> 1], media = (l) => (l.reduce((a, b) => a + b, 0) / l.length).toFixed(1);
for (const k of Object.keys(G.rama)) for (const v of ["v341", "rama"]) { const l = G[v][k]; di(`${k.padEnd(32)} ${v} n=${l.length} >32ms media ${media(l.map((x) => x.malos))} · peor mediana ${med(l.map((x) => x.peor))} max ${Math.max(...l.map((x) => x.peor))} · cambios en Gastos ${med(l.map((x) => x.n))}`); }
await nav.close(); for (const s of sv) try { process.kill(-s.pid); } catch {}
process.exit(process.exitCode || 0);
