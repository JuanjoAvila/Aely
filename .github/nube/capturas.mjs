/* La candidata del límite con ahorro, en la nube. SPEC: rejilla k/n · node k/n · fotos · mezcla. Datos inventados. */
import fs from "node:fs"; import path from "node:path"; import http from "node:http"; import zlib from "node:zlib"; import { spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"), T = process.env.RUNNER_TEMP, [QUE, TROZO = "1/1"] = process.env.SPEC.split(" "), [k, n] = TROZO.split("/").map(Number); fs.mkdirSync(SAL, { recursive: true });
const di = l => { console.log(l); fs.appendFileSync(path.join(SAL, "salida.txt"), l + "\n"); };
const sh = c => { const r = spawnSync("bash", ["-c", c], { encoding: "utf8", maxBuffer: 1 << 28 }); if (r.status) { di("FALLA " + c.slice(0, 200) + "\n" + (r.stdout + r.stderr).slice(-2000)); process.exit(3); } return r.stdout; };
const V = T + "/v337"; const SHA337 = sh("git rev-list --all | grep '^eafaae5f9'").trim();
sh(`mkdir -p ${V} && git archive ${SHA337} | tar -x -C ${V}`); di("337 = " + SHA337 + " VERSION " + fs.readFileSync(V + "/VERSION", "utf8").trim());
if (QUE === "rejilla") { const r = spawnSync("node", [".github/nube/rejilla.mjs", V, ".", TROZO, "9000"], { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, TZ: "Europe/Madrid" } }); di(r.stdout + r.stderr); process.exit(r.status); }
if (QUE === "node") {
  const min = fs.readFileSync("public/index.html"); di("PESO sellado gzip -9: " + zlib.gzipSync(min, { level: 9 }).length + " B de " + 613 * 1024);
  fs.copyFileSync(T + "/legible/index.html", "public/index.html");
  const txt = fs.readFileSync("scripts/run-tests.mjs", "utf8"), fijo = (await import(path.resolve("scripts/beta-rapida.mjs"))).PAQUETE_FIJO.node, mal = [];
  const L = [...new Set([...fijo, ...("limite-sugerido plan-reparto plan-reparto-ahorromes recibo-apuntado-a-mano recibo-invariante gastado-paridad saldos-sin-leer presupuesto-servidor presupuesto-deudas-servidor i18n-keys relevant-tests presupuesto-rendimiento check-syntax docs-frescura finance-core month-budget-stats month-window plan-charges plan-cifras-255 plan-fin-deuda plan-cerrado-interruptor plan-recibos-cerrado plan-traspaso-tabla traspaso-propio-derivado pareja-nomina-traspaso-recibo ciclo-varios-sueldos ciclo-ingreso-recurrente ciclo-tope-ingresos f937-recibo-adelantado fin25-charge-months din05-dia-31 deudas-fin-mes deuda-ultima-cuota deuda-globo cuotas-deudas cobros-parciales recibos-manual-pausa recibos-tabla recibos-prueba-permanencia despensa widget-coherente dash-metricas dinero-ciclo dinero-240-clientes persist-commit goals-three-way merge-expenses-cloud no-lock-icons security edge-sintaxis").split(" ")])];
  let q = 0; for (const x of L.filter((_, i) => i % n === k - 1)) { const m = txt.match(new RegExp('\\["' + x + '",\\s*\\["node",\\s*([^\\]]+)\\]')); q++; if (!m) { di(x + " NO ESTÁ"); mal.push(x); continue; }
    const r = spawnSync("node", JSON.parse("[" + m[1] + "]"), { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, TZ: "Europe/Madrid", GITHUB_REF_NAME: "beta" } }); di(x + " EXIT " + r.status); if (r.status) { mal.push(x); di((r.stdout + r.stderr).slice(-1500)); } }
  fs.copyFileSync(T + "/min.html", "public/index.html"); di(`NODE ${TROZO}: ${q} de ${L.length}; rojos: ${mal.join(",") || "ninguno"}`); process.exit(mal.length ? 1 : 0);
}
if (QUE === "rojo") { fs.copyFileSync(V + "/public/index.html", "public/index.html"); const r = spawnSync("npx", ["playwright", "test", "e2e/presupuesto-fluido.spec.mjs", "--project=chromium", "--workers=2", "--retries=0", "--reporter=list"], { encoding: "utf8", maxBuffer: 1 << 28 }); fs.mkdirSync(SAL, { recursive: true });
  di((r.stdout + r.stderr).split("\n").filter(l => /^\s*(✓|✘|ok|x|\d+ (passed|failed))/.test(l)).join("\n")); di("contra la 337 EXIT " + r.status); fs.copyFileSync(T + "/min.html", "public/index.html"); process.exit(r.status ? 0 : 1); }
const { chromium, devices } = await import("@playwright/test"), { seedLoggedInDashboard, dismissNews } = await import(path.resolve("e2e/fixtures.mjs"));
/* Una web que sirve la carpeta que se le diga, con los idiomas de otra si se pide y sin ellos si `corta`. */
let raiz = "public", idiomas = null, corta = false; const TIPO = { html: "text/html; charset=utf-8", js: "text/javascript", json: "application/json", css: "text/css", webp: "image/webp", png: "image/png", svg: "image/svg+xml", woff2: "font/woff2" };
const web = http.createServer((q, r) => { let f = decodeURIComponent(q.url.split("?")[0]); if (f.endsWith("/")) f += "index.html"; const de = f.startsWith("/i18n/"); if (de && corta) return q.destroy(); const p = path.join(de && idiomas || raiz, f);
  fs.readFile(p, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": TIPO[p.split(".").pop()] || "application/octet-stream", "cache-control": "no-cache" }); r.end(b); }); }).listen(4999);
const nom = m => ({ id: "n" + m, date: "2026-" + m + "-28T10:00:00Z", amount: -2100, merchant: "Nómina Empresa SL", category: "ingreso", ent: "sabadell", source: "ob:sabadell" });
const estado = (settings, over) => Object.assign({ __seedOnce: true, budget: 900, accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta de prueba", value: 3000, role: "diario", spendFrom: true }],
  expenses: [{ id: "v", date: "2026-07-01T10:00:00Z", amount: 20, merchant: "Compra de prueba", category: "super", ent: "sabadell", source: "ob:sabadell" }, nom("08"), nom("09"), nom("10")],
  fixed: [{ id: "r1", name: "Alquiler sintético", amount: 640, day: 10, freq: "mes", account: "sabadell" }], debts: [{ id: "d1", name: "Préstamo sintético", value: 12000, monthly: 300, months: 40, day: 25, asOf: 2026 * 12 + 4, account: "sabadell" }], goals: [], flows: [], aportaciones: [], reservaLog: [] }, over, { settings: Object.assign({ autoPrices: false, expenseBanks: ["sabadell"] }, settings) });
const nav = await chromium.launch(); let mal = 0;
const abre = async p => { await p.locator(".botnav").waitFor({ timeout: 30000 }); await p.waitForFunction(() => !document.getElementById("mc-load")); await dismissNews(p); await p.locator(".v4-budget").click(); await p.locator(".v4-budget-sheet").waitFor(); await p.waitForTimeout(900); };
const nuevo = async (settings, over) => { const ctx = await nav.newContext({ ...devices["Pixel 5"], viewport: { width: 360, height: 720 }, locale: "es-ES", baseURL: "http://localhost:4999" }), p = await ctx.newPage(); await p.clock.install({ time: new Date("2026-11-21T11:00:00Z") }); await seedLoggedInDashboard(p, estado(settings, over)); return { ctx, p }; };
if (QUE === "fotos") for (const lang of ["es", "en", "ca"]) for (const [textSize, theme, metas] of [["huge", "light"], ["huge", "dark"], ["normal", "light"], ["huge", "light", 1], ["normal", "dark", 1]]) {
  const nombre = [lang, textSize, theme].concat(metas ? ["metas630"] : []).join("-"), { ctx, p } = await nuevo({ lang, textSize, theme, ...(metas ? { reservaRules: [{ id: "k", name: "", kind: "fixed", value: 630, goalId: "g1", mensual: true }] } : {}) }, metas ? { goals: [{ id: "g1", name: "Viaje sintético", target: 90000, saved: 0 }], fixed: [{ id: "r1", name: "Alquiler sintético", amount: 635, day: 10, freq: "mes", account: "sabadell" }], reservaLog: [{ id: "mensual|k|2026-11", ruleId: "k", goalId: "g1", name: "Viaje sintético", amount: 630, date: "2026-11-02T10:00:00Z", incomeKey: "mensual|k|2026-11", mensual: "2026-11", aportado: 630 }] } : {});
  try { await p.goto("/"); await abre(p); await p.screenshot({ path: path.join(SAL, nombre + ".png") }); di("ok " + nombre + " " + await p.getByTestId("budget-sheet-sugerido-cuenta").innerText()); } catch (e) { mal++; di("MAL " + nombre + " " + String(e.message).slice(0, 300)); }
  await ctx.close();
}
if (QUE === "mezcla") {
  const otros = T + "/idiomas-main"; sh(`mkdir -p ${otros}/i18n && for l in es en ca; do git show origin/main:public/i18n/$l.json > ${otros}/i18n/$l.json; done`);
  const SELLO = 'budget-sheet-sugerido-cuenta';
  for (const lang of ["es", "en", "ca"]) for (const [cual, vieja, viejos] of [["idiomas 337", V + "/public", V + "/public"], ["idiomas de main", V + "/public", otros]]) {
    const { ctx, p } = await nuevo({ lang, theme: "light" }, {}); const pasa = async (paso, quiere) => { await abre(p); const s = p.locator(".v4-budget-sheet"), txt = await s.innerText(), c = p.getByTestId(SELLO), linea = await c.count() ? await c.innerText() : "(no propone)", todo = await p.locator("body").innerText(), crudas = todo.match(/\b(v4|rpt|desp|d)_[a-z_]+\b/g) || [], num = await s.locator(".v4-ob-stepper .serif").innerText(); const ok = !crudas.length && /900/.test(num) && quiere(linea); if (!ok) { mal++; await p.screenshot({ path: path.join(SAL, `MAL-${lang}-${cual}-${paso}.png`.replace(/ /g, "_")) }); } di((ok ? "ok  " : "MAL ") + [lang, cual, paso, num, linea, crudas.join(",")].join(" | ")); };
    const carga = async () => { await p.goto("/"); await p.waitForTimeout(2500); }, AH = { es: "ahorro 420", en: "savings 420", ca: "estalvi 420" }[lang], nueva = l => l.includes(AH), prudente = l => cual === "idiomas 337" ? nueva(l) : l === "(no propone)";
    try {
      raiz = vieja; idiomas = viejos; corta = false; await carga();
      await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 30000 }).catch(() => di("sin SW " + lang)); await carga();
      raiz = "public"; await carga(); await carga(); await pasa("código nuevo con esos idiomas", prudente);
      corta = true; await carga(); await pasa("los idiomas no llegan", prudente);
      await ctx.setOffline(true); await carga(); await pasa("sin red", prudente); await ctx.setOffline(false);
      corta = false; idiomas = null; await carga(); await carga(); await pasa("todo nuevo", nueva);
      raiz = vieja; await carga(); await carga(); await pasa("vuelta a la 337", l => !l.includes(AH)); raiz = "public"; await carga(); await carga(); await pasa("y otra vez la nueva", nueva);
    } catch (e) { mal++; di("MAL " + lang + " " + cual + " " + String(e.message).slice(0, 400)); }
    await ctx.close();
  }
}
await nav.close(); web.close(); di(QUE + ": fallos " + mal); process.exit(mal ? 1 : 0);
