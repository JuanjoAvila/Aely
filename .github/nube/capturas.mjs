/* Chat de la ardilla, entrega A: peso y arranque con la CPU x6, la base (4.26.342) contra la nueva, alternadas y selladas como al publicar. */
import fs from "node:fs"; import path from "node:path"; import http from "node:http"; import zlib from "node:zlib"; import { execSync } from "node:child_process";
import { chromium } from "@playwright/test"; import { seedLoggedInDashboard } from "../../e2e/fixtures.mjs";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, ACABA = Date.now() + 17 * 60e3; fs.mkdirSync(SAL, { recursive: true });
const di = (l) => { console.log(l); fs.appendFileSync(SAL + "/salida.txt", l + "\n"); };
const tipos = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2" };
const V = {}, orden = [], K = ["arranque", "largas", "bytes", "abrir"];
const sirve = (dir, c) => new Promise((ok) => { const s = http.createServer((q, r) => { let f = path.join(dir, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith(path.sep)) f += "index.html"; fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } V[c].pide.push([path.basename(f), b.length]); r.writeHead(200, { "content-type": tipos[path.extname(f)] || "application/octet-stream" }); r.end(b); }); }).listen(0, () => ok(s)); });
for (const [c, sha] of [["base", "ae3c6431b"], ["nueva", "HEAD"]]) {
  const d = T + "/" + c; execSync(`git worktree add --detach ${d} ${sha}`, { stdio: "ignore" }); fs.symlinkSync(path.resolve("node_modules"), d + "/node_modules");
  execSync("npm run build", { cwd: d, stdio: "ignore" }); for (const s of ["stamp-version", "minify-html", "csp-sellar"]) execSync("node scripts/" + s + ".mjs", { cwd: d });
  V[c] = { pide: [], ms: Object.fromEntries(K.map((k) => [k, []])), version: fs.readFileSync(d + "/VERSION", "utf8").trim() }; V[c].srv = await sirve(d + "/public", c);
  const h = fs.readFileSync(d + "/public/index.html"), l = fs.readdirSync(d + "/public").filter((f) => /^chat/.test(f)).map((f) => { const b = fs.readFileSync(d + "/public/" + f); return `${f} ${b.length} gzip ${zlib.gzipSync(b).length}`; });
  di(`PESO ${c} ${V[c].version}: index.html ${h.length} gzip ${zlib.gzipSync(h, { level: 9 }).length}; ${l.join(", ")}`);
}
const st = (c) => ({ __seenVersion: V[c].version, settings: { lang: "es", autoPrices: false }, investments: [{ id: "fondo", name: "Fondo inventado", ent: "myinvestor", cost: 900, value: 1000 }] });
const abre = async (c, freno, sw) => {
  const ctx = await chromium.launchPersistentContext(T + "/perfil-" + c + sw, { viewport: { width: 393, height: 852 }, serviceWorkers: sw, headless: true }), page = ctx.pages()[0] || await ctx.newPage();
  page.setDefaultTimeout(45e3); page.on("pageerror", (e) => di("  ERROR DE PAGINA " + c + ": " + e.message));
  await page.addInitScript(() => { window.__l = 0; new PerformanceObserver((o) => o.getEntries().forEach((e) => { window.__l += e.duration; })).observe({ type: "longtask", buffered: true }); });
  await seedLoggedInDashboard(page, st(c)); if (freno) await (await ctx.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 6 });
  V[c].pide.length = 0; await page.goto("http://localhost:" + V[c].srv.address().port + "/"); await page.waitForFunction(() => document.querySelector(".botnav") && !document.getElementById("mc-load"));
  return { ctx, page, listo: await page.evaluate(() => performance.now()) };
};
let mal = 0, i = 0;
for (const c in V) { const { ctx, page } = await abre(c, false, "block"); await page.waitForTimeout(6000); const l = [...new Set(V[c].pide.map((x) => x[0]))]; di(`PIDE AL ARRANCAR ${c}: ${V[c].pide.length} ficheros, ${V[c].pide.reduce((a, x) => a + x[1], 0)} bytes; del chat: ${l.filter((f) => /^chat|ardilla-(mira|pelo|piensa)/.test(f)).join(" ") || "nada"}`); await ctx.close(); }
for (const c in V) { const { ctx, page } = await abre(c, false, "allow"); await page.waitForTimeout(9000); di(`CON SERVICE WORKER ${c}: ${V[c].pide.reduce((a, x) => a + x[1], 0)} bytes en total`); await ctx.close(); }
for (; i < 30 && Date.now() < ACABA; i++) for (const c of i % 2 ? ["nueva", "base"] : ["base", "nueva"]) {
  const { ctx, page, listo } = await abre(c, true, "allow"); await page.waitForTimeout(5000);
  V[c].ms.arranque.push(Math.round(listo)); V[c].ms.largas.push(Math.round(await page.evaluate(() => window.__l))); V[c].ms.bytes.push(await page.evaluate(() => document.querySelectorAll("*").length));
  const estaba = await page.evaluate(() => typeof window.ChatArdilla === "function" ? "ya" : "no");
  const ms = Math.round(await page.evaluate(() => new Promise((ok) => { const t0 = performance.now(), fin = () => document.querySelector('[data-sheet="help"]') ? requestAnimationFrame(() => setTimeout(() => ok(performance.now() - t0), 0)) : requestAnimationFrame(fin); document.querySelector(".page-live .ardilla").click(); fin(); setTimeout(() => ok(-1), 15000); })));
  if (ms < 0) { mal++; di(`  SIN ABRIR ${c} ronda ${i}`); } else { V[c].ms.abrir.push(ms); orden.push(`${c[0]}${i}:${ms}/${estaba}`); }
  if (!i) { await page.waitForTimeout(1500); await page.screenshot({ path: SAL + `/${c}.png` }); }
  await ctx.close();
}
di("ABRIR en orden (ms/chat ya leido): " + orden.join(" "));
di("rondas " + i + " fallos " + mal + " (bytes = nodos del DOM tras arrancar)");
for (const k of K) for (const c in V) { const l = [...V[c].ms[k]].sort((a, b) => a - b); di(`${k} ${c} n=${l.length} mediana ${l[l.length >> 1]} min ${l[0]} max ${l.at(-1)}: ${l.join(" ")}`); if (l.length < 5) mal++; }
for (const c in V) V[c].srv.close();
process.exit(mal ? 1 : 0);
