/* A/B de los dos rojos de b344: la 344 contra la 343, alternadas en la misma máquina, con la página minificada.
   SPEC=biz*: los pasos de apuntar-sheet «un Bizum antiguo…», dos a la vez; si el último clic no vuelve, dice si la página
   responde y, en uno de los dos, saca la pila de donde está parada. SPEC=lag-*: la medida de rendimiento-tabs:49 (CPU x6);
   lag-solo de una en una, lag-par las dos versiones a la vez. */
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import { spawnSync, spawn } from "node:child_process"; import { pathToFileURL } from "node:url";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, SP = process.env.SPEC; fs.mkdirSync(SAL, { recursive: true });
const out = []; const di = (s) => { console.log(s); out.push(s); fs.writeFileSync(SAL + "/salida.txt", out.join("\n") + "\n"); };
const corre = (c, a, o = {}) => { const r = spawnSync(c, a, { encoding: "utf8", maxBuffer: 1 << 28, ...o }); if (r.status) { di("FALLO " + c + " " + a.join(" ").slice(0, 80) + "\n" + ((r.stdout || "") + (r.stderr || "")).slice(-1500)); process.exit(5); } return r; };
const B = T + "/b343", base = await import("./base.mjs");
corre("git", ["worktree", "add", "--detach", B, "HEAD"]); corre("git", ["apply", "-"], { cwd: B, input: base.default });
fs.symlinkSync(path.resolve("node_modules"), B + "/node_modules");
corre("npm", ["run", "build"], { cwd: B, env: { ...process.env, GITHUB_SHA: "" } });
const h = crypto.createHash("sha256").update(fs.readFileSync(B + "/public/index.html")).digest("hex");
di("LA BASE ES LA 343 PUBLICADA EN SU COMMIT: " + (h === base.huella ? "si" : "NO " + h)); if (h !== base.huella) process.exit(5);
for (const f of ["minify-html", "csp-sellar"]) corre("node", [`scripts/${f}.mjs`], { cwd: B });
const DIR = { v343: B, v344: process.cwd() }, PU = { v343: 5343, v344: 5344 }, VS = ["v343", "v344"];
const sv = VS.map((v) => spawn("npx", ["--yes", "serve", "public", "-l", String(PU[v])], { cwd: DIR[v], stdio: "ignore", detached: true, env: { ...process.env, NODE_OPTIONS: "--require " + path.resolve("scripts/e2e-serve-cierra.cjs") } }));
const espera = (ms) => new Promise((r) => setTimeout(r, ms)), tope = (p, ms) => Promise.race([Promise.resolve(p).then((v) => ({ v }), (e) => ({ e: String(e).slice(0, 160) })), espera(ms).then(() => ({ tarde: true }))]);
for (const v of VS) for (let i = 0; ; i++) { try { if ((await fetch(`http://127.0.0.1:${PU[v]}/`)).ok) break; } catch {} if (i > 90) process.exit(6); await espera(1000); }
const { chromium, devices } = await import(pathToFileURL(path.resolve("node_modules/@playwright/test/index.mjs")));
const F = await import(pathToFileURL(path.resolve("e2e/fixtures.mjs")));
const FIN = Date.now() + 12 * 60e3, R = { v343: [], v344: [] }; let malos = 0;
const abre = async (nav, v, estado, cpu) => {
  const ctx = await nav.newContext({ ...devices["Pixel 5"], defaultBrowserType: undefined, locale: "es-ES" }), page = await ctx.newPage(); page.setDefaultTimeout(60e3);
  if (cpu) await page.addInitScript(() => { window.__lt = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)); }).observe({ entryTypes: ["longtask"] }); });
  await F.seedLoggedInDashboard(page, structuredClone(estado)); const cdp = await ctx.newCDPSession(page);
  if (cpu) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  await page.goto(`http://127.0.0.1:${PU[v]}/`); await page.locator(".botnav").waitFor(); return { ctx, page, cdp };
};
const BIZ = { expenses: [{ id: "bizum-antiguo", date: "2026-09-24", amount: 47, merchant: "Bizum a Ana", category: "bizum", source: "macrodroid", noCard: true }] };
async function biz(nav, v, w, i) {
  const { ctx, page, cdp } = await abre(nav, v, BIZ); let paso = "noticias";
  try {
    const n = page.getByRole("button", { name: /Entendido|Got it/i }); if (await n.count()) await n.first().click();
    paso = "gastos"; await page.locator('.botnav-tab[data-tour="gastos"]').click();
    const row = page.locator('[data-expense-id="bizum-antiguo"]'); await row.waitFor(); await row.evaluate((el) => el.click());
    paso = "ficha"; const sheet = page.locator(".v4-exp-sheet"); await sheet.locator('[data-testid="exp-cat-bizum"].on').waitFor();
    await sheet.locator(".v4-ficha-cat-title .v4-ficha-todas").click();
    paso = "categorias"; const cs = page.locator(".v4-ficha-cat-sheet"); await cs.locator('[data-testid="expense-all-cat-bizum"].on').waitFor();
    const pila = []; if (w === 0) { cdp.on("Debugger.paused", (e) => { pila.push(e.callFrames.slice(0, 25).map((f) => `${f.functionName || "(anonima)"}:${f.location.lineNumber}:${f.location.columnNumber}`)); cdp.send("Debugger.resume").catch(() => {}); }); await cdp.send("Debugger.enable"); }
    paso = "ultimo clic"; const t0 = Date.now(), clic = await tope(cs.locator('[data-testid="expense-all-cat-bares"]').click({ timeout: 40e3 }), 12e3), ms = Date.now() - t0;
    if (clic.tarde || clic.e) {
      malos++; const viva = await tope(page.evaluate(() => (JSON.parse(localStorage.getItem("micartera_v3_exp") || "[]").find((x) => x.id === "bizum-antiguo") || {}).category), 5e3);
      di(`${v} w${w} i${i} CLIC SIN VOLVER a los ${ms} ms${clic.e ? " " + clic.e : ""} · la página ${viva.tarde ? "NO RESPONDE" : "responde, categoría=" + (viva.v ?? viva.e)}`);
      if (w === 0) { for (let k = 0; k < 3; k++) { await tope(cdp.send("Debugger.pause"), 3e3); await espera(700); } di("   pilas: " + (pila.length ? pila.map((p) => p.join(" < ")).join("\n          ") : "ninguna")); }
      R[v].push({ mal: true, ms }); return;
    }
    paso = "guardado"; await page.waitForFunction(() => { const e = JSON.parse(localStorage.getItem("micartera_v3_exp") || "[]").find((x) => x.id === "bizum-antiguo"); return e && e.category === "bares" && e.noCard === true; }, null, { timeout: 15e3 });
    R[v].push({ ms });
  } catch (e) { malos++; R[v].push({ mal: true, ms: 0 }); di(`${v} w${w} i${i} ROJO en «${paso}»: ${String(e).slice(0, 300)}`); }
  finally { await tope(ctx.close(), 8e3); }
}
const historico = () => Array.from({ length: 1200 }, (_, i) => ({ id: "x" + i, date: new Date(Date.now() - i * 3600e3 * 5).toISOString(), amount: (i % 7) + 1.5, merchant: ["Mercadona", "Bar Paco", "Repsol", "Amazon", "Bizum a Ana"][i % 5], category: ["super", "bares", "transporte", "compras", "otros"][i % 5], source: "manual" }));
const LAG = () => ({ expenses: historico(), debts: Array.from({ length: 6 }, (_, i) => ({ id: "d" + i, name: "Préstamo " + i, value: 6000 + i * 900, monthly: 180 + i * 12, apr: 5.5, account: "e2e", start: "2024-01-15", anchor: 8000 + i * 900 })),
  goals: Array.from({ length: 6 }, (_, i) => ({ id: "g" + i, name: "Meta " + i, target: 3000 + i * 500, saved: 400 + i * 220, emoji: "🎯", account: "e2e" })) });
async function lag(nav, v, i) {
  const { ctx, page } = await abre(nav, v, LAG(), 6);
  try {
    await F.dismissNews(page); await page.waitForTimeout(6000); await page.evaluate(() => { window.__lt = []; });
    await page.locator('.botnav-tab[data-tour="plan"]').click(); await page.locator(".v4-debt, .v4-goal").first().waitFor({ timeout: 30e3 });
    const a = await page.evaluate(() => window.__lt.slice()); await page.waitForTimeout(1500); const b = await page.evaluate(() => window.__lt.slice()), s = (l) => l.reduce((x, y) => x + y, 0);
    R[v].push({ ms: s(a), luego: s(b) }); if (s(a) >= 50) di(`${v} i${i}: ${s(a)} ms (${a}) · a los 1,5 s ${s(b)}`);
  } catch (e) { malos++; di(`${v} i${i} ROJO: ${String(e).slice(0, 300)}`); }
  finally { await tope(ctx.close(), 8e3); }
}
const navs = [await chromium.launch(), await chromium.launch()];
if (SP.startsWith("biz")) await Promise.all([0, 1].map(async (w) => { for (let i = w; Date.now() < FIN && malos < 12; i++) await biz(navs[w], VS[i % 2], w, i); }));
else if (SP === "lag-solo") for (let i = 0; Date.now() < FIN; i++) for (const v of i % 2 ? ["v344", "v343"] : VS) await lag(navs[0], v, i);
else for (let i = 0; Date.now() < FIN; i++) await Promise.all((i % 2 ? ["v344", "v343"] : VS).map((v, k) => lag(navs[i % 2 ? 1 - k : k], v, i)));
const med = (l) => l.slice().sort((a, b) => a - b)[l.length >> 1];
for (const v of VS) { const l = R[v], m = l.map((x) => x.ms);
  if (!l.length) { di(v + " SIN MUESTRAS"); process.exitCode = 7; continue; }
  di(SP.startsWith("biz") ? `${v} n=${l.length} · clic que no vuelve o rojo ${l.filter((x) => x.mal).length} · clic mediana ${med(m)} max ${Math.max(...m)} ms` : `${v} n=${l.length} · bloqueo mediana ${med(m)} max ${Math.max(...m)} · >=50: ${m.filter((x) => x >= 50).length} · >=80 (rojo): ${m.filter((x) => x >= 80).length} · a 1,5 s mediana ${med(l.map((x) => x.luego))} max ${Math.max(...l.map((x) => x.luego))} · ${m}`); }
for (const n of navs) await tope(n.close(), 5e3); for (const s of sv) try { process.kill(-s.pid); } catch {}
process.exit(process.exitCode || 0);
