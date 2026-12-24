/* Iconos 2: fluidez con la CPU x6, la base (e1ac06b9f) contra la nueva, alternadas y selladas como al publicar. 3.000 gastos inventados.
   Se miden el arranque, abrir Gastos, los fotogramas de más de 32 ms al entrar y al bajar la lista con el dedo, y lo mismo en Plan. */
import fs from "node:fs"; import path from "node:path"; import http from "node:http"; import zlib from "node:zlib"; import { execSync } from "node:child_process";
import { chromium } from "@playwright/test"; import { seedLoggedInDashboard } from "../../e2e/fixtures.mjs";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, ACABA = Date.now() + 16 * 60e3; fs.mkdirSync(SAL, { recursive: true });
const di = (l) => { console.log(l); fs.appendFileSync(SAL + "/salida.txt", l + "\n"); };
const tipos = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2" };
const K = ["arranque", "abrirGastos", "entrarLentos", "entrarPeor", "bajarLentos", "bajarPeor", "bajarTotal", "bajado", "abrirPlan", "planLentos", "planPeor", "largas"], V = {};
const sirve = (dir) => new Promise((ok) => { const s = http.createServer((q, r) => { let f = path.join(dir, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith(path.sep)) f += "index.html"; fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": tipos[path.extname(f)] || "application/octet-stream" }); r.end(b); }); }).listen(0, () => ok(s)); });
for (const [c, sha] of [["base", "e1ac06b9f"], ["nueva", "HEAD"]]) {
  const d = T + "/" + c; execSync(`git worktree add --detach ${d} ${sha}`, { stdio: "ignore" }); fs.symlinkSync(path.resolve("node_modules"), d + "/node_modules");
  execSync("npm run build", { cwd: d, stdio: "ignore" }); for (const s of ["stamp-version", "minify-html", "csp-sellar"]) execSync("node scripts/" + s + ".mjs", { cwd: d });
  V[c] = { ms: Object.fromEntries(K.map((k) => [k, []])), version: fs.readFileSync(d + "/VERSION", "utf8").trim(), srv: await sirve(d + "/public") };
  const h = fs.readFileSync(d + "/public/index.html"), l = ["compartido.js", "marcas.js"].map((f) => f + " " + fs.readFileSync(d + "/public/" + f).length);
  di(`PESO ${c} ${V[c].version}: index.html ${h.length} gzip ${zlib.gzipSync(h, { level: 9 }).length}; ${l.join(", ")}`);
}
const N = [["IKEA", "hogar"], ["Cafetería Nube", "bares"], ["NETFLIX.COM", "suscripciones"], ["Zorba Lum", "otros"], ["Repsol 1234", "transporte"], ["Gimnasio Lumbre", "deporte"], ["GC RE OCTOPUS ENERGY", "luz"], ["Mercado Lum", "super"]];
const gastos = Array.from({ length: 3000 }, (_, i) => ({ id: "x" + i, date: new Date(Date.now() - i * 3 * 3600e3).toISOString(), amount: (i % 7) + 1.5, merchant: N[i % 8][0] + (i % 8 === 7 ? " " + i : ""), category: N[i % 8][1], source: "ob", ent: "sabadell" }));
const fijos = Array.from({ length: 16 }, (_, i) => ({ id: "f" + i, name: N[i % 8][0], amount: 10 + i, freq: "mes", day: i % 27 + 1, account: "sabadell", category: N[i % 8][1] }));
const st = (c) => ({ __seenVersion: V[c].version, budget: 1200, debts: [], flows: [], oneoffs: [], bankTx: [], settings: { lang: "es", theme: "green", autoPrices: false, expenseBanks: ["sabadell"] }, accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 3000, role: "ambos", spendFrom: true }], fixed: fijos, expenses: gastos });
const abre = async (c) => {
  const b = await chromium.launch({ headless: true }), ctx = await b.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true, serviceWorkers: "block" }), page = await ctx.newPage();
  page.setDefaultTimeout(60e3); page.on("pageerror", (e) => { di("  ERROR DE PAGINA " + c + ": " + e.message); mal++; });
  await page.addInitScript(() => { window.__l = 0; window.__f = []; new PerformanceObserver((o) => o.getEntries().forEach((e) => { window.__l += e.duration; })).observe({ type: "longtask", buffered: true }); let a = 0; const p = (x) => { if (a) window.__f.push(x - a); a = x; requestAnimationFrame(p); }; requestAnimationFrame(p); });
  await seedLoggedInDashboard(page, st(c)); const cdp = await ctx.newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  await page.goto("http://localhost:" + V[c].srv.address().port + "/"); await page.waitForFunction(() => document.querySelector(".botnav") && !document.getElementById("mc-load"));
  return { b, page, cdp, listo: await page.evaluate(() => performance.now()) };
};
// El toque, crudo y desde la página; y nada de esperas que sondean mientras se cuentan fotogramas.
const toca = (page, tab, sel) => page.evaluate(([tab, sel]) => new Promise((ok) => { window.__f.length = 0; const t0 = performance.now(), fin = () => { const e = document.querySelector(sel); const r = e && e.getBoundingClientRect(); return r && r.width && r.left >= 0 && r.left < innerWidth ? requestAnimationFrame(() => setTimeout(() => ok(performance.now() - t0), 0)) : requestAnimationFrame(fin); }; document.querySelector(`.botnav-tab[data-tour="${tab}"]`).click(); fin(); setTimeout(() => ok(-1), 20000); }), [tab, sel]);
const cuenta = async (page) => { const f = await page.evaluate(() => window.__f.splice(0)); return { n: f.length, lentos: f.filter((x) => x > 32).length, peor: Math.round(Math.max(0, ...f)) }; };
let mal = 0, i = 0;
for (; i < 30 && Date.now() < ACABA; i++) for (const c of i % 2 ? ["nueva", "base"] : ["base", "nueva"]) {
  const { b, page, cdp, listo } = await abre(c), m = V[c].ms; await page.waitForTimeout(4000); m.arranque.push(Math.round(listo));
  const g = await toca(page, "gastos", ".page-live button.v4-mov, .viewport button.v4-mov"); await page.waitForTimeout(2500); const e = await cuenta(page);
  const dedo = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 200, y }] });
  // synthesizeScrollGesture no movía la lista (0 px): se arrastra con toques, y la ronda solo vale si de verdad bajó.
  for (let k = 0; k < 6; k++) { await dedo("touchStart", 700); for (let y = 675; y >= 200; y -= 25) { await dedo("touchMove", y); await page.waitForTimeout(16); } await dedo("touchEnd"); await page.waitForTimeout(250); }
  const s = await cuenta(page), baja = await page.evaluate(() => document.querySelector(".page-live.page-scroll-host").scrollTop);
  if (baja < 1000) { mal++; di(`  SIN BAJAR ${c} ronda ${i}: ${baja}`); } m.bajado.push(Math.round(baja));
  if (!i) { await page.screenshot({ path: SAL + `/${c}-gastos.png` }); di(`${c}: bajado hasta ${baja} px, ${await page.evaluate(() => document.querySelectorAll("[data-marca]").length)} logos`); }
  const p = await toca(page, "plan", '.page-scroll-host [data-testid="plan-due"]'); await page.waitForTimeout(2000); const q = await cuenta(page);
  if (!i) await page.screenshot({ path: SAL + `/${c}-plan.png` });
  if (g < 0 || p < 0) { mal++; di(`  SIN ABRIR ${c} ronda ${i}: ${g} ${p}`); }
  else { m.abrirGastos.push(Math.round(g)); m.entrarLentos.push(e.lentos); m.entrarPeor.push(e.peor); m.bajarLentos.push(s.lentos); m.bajarPeor.push(s.peor); m.bajarTotal.push(s.n); m.abrirPlan.push(Math.round(p)); m.planLentos.push(q.lentos); m.planPeor.push(q.peor); m.largas.push(Math.round(await page.evaluate(() => window.__l))); }
  await b.close();
}
di("rondas " + i + " fallos " + mal);
for (const k of K) for (const c in V) { const l = [...V[c].ms[k]].sort((a, b) => a - b); di(`${k} ${c} n=${l.length} mediana ${l[l.length >> 1]} min ${l[0]} max ${l.at(-1)}: ${l.join(" ")}`); if (l.length < 5) mal++; }
for (const c in V) V[c].srv.close();
process.exit(mal ? 1 : 0);
