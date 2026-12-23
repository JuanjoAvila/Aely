/* f198: ¿se cuelga de verdad al pasar un Bizum antiguo a «Bares»? orig = la prueba original tal cual; sis = la misma con el reloj de
   la máquina movido; reloj = la misma con la hora de la página y la edad del gasto cambiadas; causa = quién repite, y volver a abrir. */
import fs from "node:fs"; import http from "node:http"; import path from "node:path"; import { spawnSync } from "node:child_process"; import { pathToFileURL } from "node:url";
const SAL = path.resolve(process.argv[2]), SP = process.env.SPEC, T = process.env.RUNNER_TEMP; fs.mkdirSync(SAL, { recursive: true });
const out = [], di = (s) => { console.log(s); out.push(s); fs.writeFileSync(SAL + "/salida.txt", out.join("\n") + "\n"); };
di(`${SP} · versión ${JSON.parse(fs.readFileSync("package.json")).version} · hora real ${new Date().toISOString()} · ${process.version}`);
const prueba = (que, a) => { const r = spawnSync("npx", ["playwright", "test", ...a, "--project=chromium", "--workers=2", "--retries=0", "--timeout=30000", "--reporter=list", "--output=" + T + "/pw"], { encoding: "utf8", maxBuffer: 1 << 28, timeout: 6 * 60e3 });
  const t = (r.stdout || "") + (r.stderr || ""); di(`== ${que} (máquina a ${new Date().toISOString()}) exit ${r.status}`); di((t.match(/^\s*(?:[✓✘]|ok|x|-)\s+\d+ .*$|^\s*\d+ (?:passed|failed).*$|^\s*Error: .*$|- (?:performing click action|click action done)/gm) || [t.slice(-1200)]).map((l) => "  " + l.trim()).join("\n")); };
const ORIG = ["e2e/apuntar-sheet.spec.mjs", "-g", "un Bizum antiguo"];
if (SP.startsWith("orig")) prueba("original sin tocar", [...ORIG, "--repeat-each=6"]);
if (SP === "sis") {
  const up = () => Number(fs.readFileSync("/proc/uptime", "utf8").split(" ")[0]) * 1000, u0 = up(), r0 = Date.now(), pon = (ms) => spawnSync("sudo", ["date", "-u", "-s", "@" + Math.round(ms / 1000)]);
  spawnSync("sudo", ["timedatectl", "set-ntp", "false"]); spawnSync("sudo", ["systemctl", "stop", "chrony", "systemd-timesyncd"]);
  try { for (const [q, h] of [["23/12 18:00 Madrid", "2026-12-23T17:00:00Z"], ["23/12 23:30 Madrid", "2026-12-23T22:30:00Z"], ["24/12 12:00 Madrid", "2026-12-24T11:00:00Z"]]) { pon(Date.parse(h)); prueba("original, reloj de la máquina a " + q, [...ORIG, "--repeat-each=3"]); } }
  finally { pon(r0 + up() - u0); }
}
if (SP === "reloj") {
  const f = fs.readFileSync("e2e/apuntar-sheet.spec.mjs", "utf8"), i = f.indexOf('test("un Bizum antiguo'), fin = f.indexOf("\n});", i) + 4, cuerpo = f.slice(i, fin);
  const E = { "18:00": "2026-12-23T17:00:00Z", "23:30": "2026-12-23T22:30:00Z", "24/12 12:00": "2026-12-24T11:00:00Z" }, casos = [];
  for (const [n, e] of Object.entries(E)) casos.push([`gasto 24/09, ${n}`, e, "2026-09-24"]);
  for (const d of [30, 89, 90, 91, 120]) casos.push([`hace ${d} dias, 23:30`, E["23:30"], new Date(Date.parse("2026-12-23T12:00:00Z") - d * 864e5).toISOString().slice(0, 10)]);
  let s = 'import { test, expect } from "@playwright/test";\nimport { seedLoggedInDashboard, installFixtureClock } from "./fixtures.mjs";\ntest.use({ viewport: { width: 375, height: 812 }, hasTouch: true });\n';
  for (const [n, e, d] of casos) { const c = cuerpo.replace(/test\("[^"]*"/, `test(${JSON.stringify(n)}`).replace('date:"2026-09-24"', `date:"${d}"`).replace("async ({ page }) => {", `async ({ page }) => { await installFixtureClock(page, ${Date.parse(e)});`); if (!c.includes(`date:"${d}"`) || !c.includes("installFixtureClock")) { di("NO CASA EL TEXTO"); process.exit(5); } s += c + "\n"; }
  fs.writeFileSync("e2e/zz-reloj.spec.mjs", s); prueba("hora de la página y edad del gasto", ["e2e/zz-reloj.spec.mjs", "--repeat-each=2"]);
}
if (SP === "causa") {
  const { chromium, devices } = await import(pathToFileURL(path.resolve("node_modules/@playwright/test/index.mjs"))), F = await import(pathToFileURL(path.resolve("e2e/fixtures.mjs")));
  const MT = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
  const sirve = (leg) => new Promise((ok) => { const s = http.createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, "http://x").pathname); if (p === "/") p = "/index.html"; const l = T + "/legible" + p, a = leg && fs.existsSync(l) ? l : "public" + p; fs.readFile(a, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": MT[path.extname(p)] || "application/octet-stream" }); r.end(b); }); }).listen(0, "127.0.0.1", () => ok(`http://127.0.0.1:${s.address().port}/`)); });
  const U = { min: await sirve(false), leg: await sirve(true) }, wait = (ms) => new Promise((r) => setTimeout(r, ms)), tope = (p, ms) => Promise.race([Promise.resolve(p).then((v) => ({ v }), (e) => ({ e: String(e).slice(0, 200) })), wait(ms).then(() => ({ tarde: true }))]);
  const espia = () => { let R; Object.defineProperty(window, "React", { configurable: true, get: () => R, set: (v) => { R = v; let real; const c = {}, mapa = new WeakMap(); Object.defineProperty(v, "useState", { configurable: true, enumerable: true, get: () => real && envuelve, set: (f) => { real = f; } });
    function envuelve(i) { const r = real(i), s = r[1]; let w = mapa.get(s); if (!w) { w = function (x) { if (window.__on) { const k = (new Error().stack || "").split("\n").slice(2, 8).map((l) => l.trim().replace(/https?:\/\/[^/]+\//, "")).join(" < "); c[k] = (c[k] || 0) + 1; if (c[k] === 5 || c[k] === 100) console.log("@@" + c[k] + " " + k); } return s(x); }; mapa.set(s, w); } return [r[0], w]; } } }); };
  const G = [{ id: "bizum-antiguo", date: "2026-09-24", amount: 47, merchant: "Bizum a Ana", category: "bizum", source: "macrodroid", noCard: true }, { id: "otro-1", date: "2026-12-20", amount: 12.5, merchant: "Mercado", category: "super", source: "manual" }, { id: "otro-2", date: "2026-11-02", amount: 30, merchant: "Libros", category: "otros", source: "manual", note: "nota" }];
  const lee = (p) => p.evaluate(() => { const o = {}; for (const k of Object.keys(localStorage)) if (k.startsWith("micartera")) o[k] = localStorage.getItem(k); return o; });
  const pasos = async (page, id) => { await page.locator(".botnav").waitFor(); const n = page.getByRole("button", { name: /Entendido|Got it/i }); if (await n.count()) await n.first().click(); await page.locator('.botnav-tab[data-tour="gastos"]').click(); const row = page.locator(`[data-expense-id="${id}"]`); await row.waitFor({ timeout: 10e3 }); await row.evaluate((e) => e.click()); await page.locator(".v4-exp-sheet .v4-ficha-cat-title .v4-ficha-todas").click(); await page.locator('.v4-ficha-cat-sheet [data-testid="expense-all-cat-bares"]').waitFor(); };
  const caso = async (n, o) => {
    const dir = fs.mkdtempSync(T + "/perfil-"), op = { ...devices["Pixel 5"], defaultBrowserType: undefined, viewport: { width: 375, height: 812 }, locale: "es-ES", timezoneId: o.tz || "UTC", headless: true }, con = [], red = {}; let ctx = await chromium.launchPersistentContext(dir, op), page = await ctx.newPage(), paso = "abrir"; page.setDefaultTimeout(15e3);
    page.on("console", (m) => { if (m.text().startsWith("@@")) con.push(m.text()); }); page.on("response", (r) => { const h = new URL(r.url()).host; if (!h.startsWith("127.")) r.text().then((b) => { red[r.url().slice(0, 140) + " " + r.status() + " " + b.length + " " + b.slice(0, 160).replace(/\s+/g, " ")] = 1; }).catch(() => {}); });
    if (o.sinred) await ctx.route((u) => !u.host.startsWith("127."), (r) => r.abort()); if (o.espia) await page.addInitScript(espia); if (o.fijo) await F.installFixtureClock(page);
    await F.seedLoggedInDashboard(page, { expenses: structuredClone(G) });
    try { await page.goto(U[o.web || "min"]); await pasos(page, "bizum-antiguo"); const antes = await lee(page); await page.evaluate(() => { window.__on = 1; }); paso = "clic";
      const c = await tope(page.locator('.v4-ficha-cat-sheet [data-testid="expense-all-cat-bares"]').click({ timeout: 10e3 }), 11e3); await wait(1500); const v = await tope(page.evaluate(() => 1), 4e3);
      di(`${n}: ${v.tarde ? "NO RESPONDE" : "responde"} · clic ${c.tarde ? "sin volver" : c.e || "ok"} · red ${Object.keys(red).join(", ") || "nada"}`); for (const l of con.slice(0, 8)) di("    " + l.slice(0, 900));
      if (o.reabre) { paso = "reabrir"; spawnSync("pkill", ["-9", "-f", dir]); await wait(1500); for (const f of ["SingletonLock", "SingletonCookie", "SingletonSocket"]) fs.rmSync(dir + "/" + f, { force: true });
        ctx = await chromium.launchPersistentContext(dir, op); page = await ctx.newPage(); page.setDefaultTimeout(15e3); await page.goto(U[o.web || "min"]); const b = await tope(page.locator(".botnav").waitFor(), 15e3); await wait(3000); const viva = await tope(lee(page), 5e3);
        di(`  AL VOLVER A ABRIR: ${b.v === undefined && (b.e || b.tarde) ? "no sale la barra" : "sale la barra"} · ${viva.tarde ? "NO RESPONDE" : "responde"}`);
        if (viva.v) { for (const k of new Set([...Object.keys(antes), ...Object.keys(viva.v)])) if (antes[k] !== viva.v[k]) { let a, z; try { a = JSON.parse(antes[k] ?? "null"); z = JSON.parse(viva.v[k] ?? "null"); } catch { a = antes[k]; z = viva.v[k]; } const obj = a && z && typeof a === "object" && typeof z === "object"; di(`  cambia ${k}: ` + (obj ? [...new Set([...Object.keys(a), ...Object.keys(z)])].filter((q) => JSON.stringify(a[q]) !== JSON.stringify(z[q])).map((q) => `${q}: ${(JSON.stringify(a[q]) ?? "-").slice(0, 260)} -> ${(JSON.stringify(z[q]) ?? "-").slice(0, 400)}`).join(" | ") : `${String(antes[k]).slice(0, 120)} -> ${String(viva.v[k]).slice(0, 120)}`)); }
          await pasos(page, "otro-2"); const c2 = await tope(page.locator('.v4-ficha-cat-sheet [data-testid="expense-all-cat-bares"]').click({ timeout: 8e3 }), 9e3), v2 = await tope(page.evaluate(() => 1), 4e3); di(`  y al cambiar otro gasto después: ${v2.tarde ? "NO RESPONDE" : "responde"} · clic ${c2.tarde ? "sin volver" : c2.e || "ok"}`); } }
    } catch (e) { di(`${n} ROJO en ${paso}: ${String(e).slice(0, 400)}`); } finally { spawnSync("pkill", ["-9", "-f", dir]); }
  };
  await caso("1 minificada, UTC, con red, reabrir", { reabre: true }); await caso("2 legible, UTC, con espía", { web: "leg", espia: true }); await caso("3 minificada, Madrid", { tz: "Europe/Madrid" });
  await caso("4 minificada, UTC, sin red", { sinred: true }); await caso("5 minificada, UTC, reloj 26/09, reabrir", { fijo: true, reabre: true }); await caso("6 legible, sin espía", { web: "leg" });
}
di("fin " + new Date().toISOString()); process.exit(0);
