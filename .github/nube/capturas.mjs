/* Peso 2: abrir «Pregúntame», la proyección y el informe con la CPU x6, la 4.26.337 contra la nueva, alternadas. Las dos selladas como al publicar.
   Antes, la causa del atasco de la sonda vieja: una pasada sin dar por vistas las novedades, con tope corto. */
import fs from "node:fs"; import path from "node:path"; import http from "node:http"; import { execSync } from "node:child_process";
import { chromium } from "@playwright/test"; import { seedLoggedInDashboard } from "../../e2e/fixtures.mjs";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, ACABA = Date.now() + 17 * 60e3; fs.mkdirSync(SAL, { recursive: true });
const di = (l) => { console.log(l); fs.appendFileSync(SAL + "/salida.txt", l + "\n"); };
const tipos = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2" };
const sirve = (dir) => new Promise((ok) => { const s = http.createServer((q, r) => { let f = path.join(dir, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith(path.sep)) f += "index.html"; fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": tipos[path.extname(f)] || "application/octet-stream" }); r.end(b); }); }).listen(0, () => ok(s)); });
const V = {}, K = ["arranque", "ayuda", "proyeccion", "informe"], ACC = {
  ayuda: ['[data-sheet="help"]', ".page-live .ardilla"], proyeccion: ["[data-inv-projection] input[type=range]", "[data-inv-projection-card] button.v4-mov"], informe: [".askback.ask-preview img.ask-img", "informe"] };
for (const [c, sha] of [["v337", "eafaae5f9f6751508aefe0af7e631ee7686772d3"], ["nueva", "HEAD"]]) {
  const d = T + "/" + c; fs.mkdirSync(d); execSync(`git archive ${sha} -- scripts src public package.json VERSION | tar xf - -C ${d}`, { shell: "/bin/bash" }); fs.symlinkSync(path.resolve("node_modules"), d + "/node_modules");
  for (const s of ["stamp-version", "minify-html", "csp-sellar"]) execSync("node scripts/" + s + ".mjs", { cwd: d });
  V[c] = { srv: await sirve(d + "/public"), ms: Object.fromEntries(K.map((k) => [k, []])), leido: {}, version: fs.readFileSync(d + "/VERSION", "utf8").trim() };
  di(`${c} VERSION ${V[c].version} trozos ${["ayuda", "proyeccion", "informe"].map((f) => fs.existsSync(d + "/public/" + f + ".js"))}`);
}
const abre = async (c, vista, freno) => {
  const ctx = await chromium.launchPersistentContext(T + "/perfil-" + c + (vista ? "" : "-nov"), { viewport: { width: 393, height: 852 }, serviceWorkers: "allow", headless: true }), page = ctx.pages()[0] || await ctx.newPage();
  page.setDefaultTimeout(45e3); page.on("pageerror", (e) => di("  ERROR DE PAGINA " + c + ": " + e.message)); // sin tope, un botón tapado espera para siempre
  await seedLoggedInDashboard(page, { ...(vista ? { __seenVersion: V[c].version } : {}), settings: { lang: "es", autoPrices: false }, investments: [{ id: "fondo", name: "Fondo inventado", ent: "myinvestor", cost: 900, value: 1000 }] });
  if (freno) await (await ctx.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 6 });
  await page.goto("http://localhost:" + V[c].srv.address().port + "/"); await page.waitForFunction(() => document.querySelector(".botnav") && !document.getElementById("mc-load"));
  return { ctx, page, listo: await page.evaluate(() => performance.now()) };
};
const mide = (page, [sel, acc]) => page.evaluate(([sel, acc]) => new Promise((ok) => {
  const t0 = performance.now(), fin = () => document.querySelector(sel) ? requestAnimationFrame(() => setTimeout(() => ok(performance.now() - t0), 0)) : requestAnimationFrame(fin);
  if (acc === "informe") shareMonthReport(mcLoadRaw(mcStateKey()), { netWorth: 0 }); else document.querySelector(acc).click();
  fin(); setTimeout(() => ok(-1), 15000); }), [sel, acc]);
const aInversiones = async (page, tope) => { await page.locator('.botnav-tab[data-tour="cartera"]').click({ timeout: tope }); await page.getByRole("button", { name: /Ver todas tus inversiones/i }).click({ timeout: tope }); await page.locator(ACC.proyeccion[1]).waitFor({ timeout: tope }); };
for (const c of ["v337", "nueva"]) { const { ctx, page } = await abre(c, false); await page.waitForTimeout(4000);
  const nov = await page.locator(".wn-panel").count(); let r = "llega"; try { await aInversiones(page, 10e3); } catch (e) { r = "NO llega: " + e.message.replace(/\x1b\[\d+m/g, "").split("\n").filter((l) => /Timeout|intercepts/.test(l)).slice(0, 2).join(" / ").slice(0, 400); }
  di(`CAUSA ${c}: sin dar por vistas las novedades, paneles de novedades ${nov}, camino a la proyección: ${r}`); await page.screenshot({ path: SAL + `/causa-${c}.png` }); await ctx.close(); }
for (const c of ["v337", "nueva"]) { const { ctx, page } = await abre(c, true); await page.waitForTimeout(8000); await ctx.close(); }
let mal = 0, i = 0;
for (; i < 10 && Date.now() < ACABA; i++) for (const c of i % 2 ? ["nueva", "v337"] : ["v337", "nueva"]) for (const k of ["ayuda", "proyeccion", "informe"]) {
  const { ctx, page, listo } = await abre(c, true, true); V[c].ms.arranque.push(Math.round(listo)); await page.waitForTimeout(5000);
  try { if (k === "proyeccion") { await aInversiones(page, 45e3); await page.waitForTimeout(1500); }
    const ms = Math.round(await mide(page, ACC[k])); if (ms < 0) { mal++; di(`  SIN ABRIR ${c} ${k} ronda ${i}`); await page.screenshot({ path: SAL + `/mal-${c}-${k}-${i}.png` }); } else V[c].ms[k].push(ms);
  } catch (e) { mal++; di(`  FALLO ${c} ${k} ronda ${i}: ${e.message.split("\n")[0]}`); await page.screenshot({ path: SAL + `/mal-${c}-${k}-${i}.png` }).catch(() => {}); }
  await ctx.close();
}
di("rondas " + i + " fallos " + mal);
for (const k of K) for (const c of ["v337", "nueva"]) { const l = [...V[c].ms[k]].sort((a, b) => a - b); di(`${k} ${c} n=${l.length} mediana ${l[l.length >> 1]} min ${l[0]} max ${l.at(-1)}: ${l.join(" ")}`); if (l.length < 5) mal++; }
for (const c in V) V[c].srv.close();
process.exit(mal ? 1 : 0);
