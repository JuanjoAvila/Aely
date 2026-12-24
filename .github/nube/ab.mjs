/* Iconos 2: bajar Gastos con la CPU x6 en la MISMA maquina, alternadas: base, base otra vez (A/A), nueva y dos arreglos candidatos.
   3.000 gastos inventados. Cada fotograma de mas de 32 ms se atribuye: tanda nueva (filas montadas), dia que entra en pantalla o nada de eso.
   Al final, unas rondas con traza para saber en que se va el tiempo. */
import fs from "node:fs"; import path from "node:path"; import http from "node:http"; import { execSync } from "node:child_process";
import { chromium } from "@playwright/test"; import { seedLoggedInDashboard } from "../../e2e/fixtures.mjs";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, T0 = Date.now(), MIDE = T0 + 15.5 * 60e3, TRAZA = T0 + 18.5 * 60e3; fs.mkdirSync(SAL, { recursive: true });
const di = (l) => { console.log(l); fs.appendFileSync(SAL + "/salida.txt", l + "\n"); };
const tipos = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2" };
const sirve = (dir) => new Promise((ok) => { const s = http.createServer((q, r) => { let f = path.join(dir, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith(path.sep)) f += "index.html"; fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": tipos[path.extname(f)] || "application/octet-stream" }); r.end(b); }); }).listen(0, () => ok(s)); });
const cambia = (f, a, b) => { const s = fs.readFileSync(f, "utf8"); if (s.split(a).length !== 2) throw Error("ancla distinta en " + f + ": " + a.slice(0, 60)); fs.writeFileSync(f, s.replace(a, () => b)); };
// Arreglo 1: la letra gruesa solo en las iniciales (un emoji en 800 es otra fuente, engordada a mano) y el filo como borde, no como sombra interior.
const css = (d) => { const f = d + "/src/modules/02-ui-shared.js";
  cambia(f, `color:liso&&"var(--muted)",fontWeight:800,fontSize`, `color:liso&&"var(--muted)",fontWeight:x.ini?800:undefined,fontSize`);
  cambia(f, `boxShadow:liso&&"inset 0 0 0 1px var(--line)"`, `border:liso&&"1px solid var(--line)"`); };
// Arreglo 2: el 1 y ademas el logo como imagen guardada, no como SVG en linea en cada fila.
const img = (d) => { css(d); const f = d + "/src/lazy/marcas.js", s = fs.readFileSync(f, "utf8"), a = s.indexOf("  window.mcMarcaSvg="), b = s.indexOf("  window.mcMarcaTrazo="); if (a < 0 || b < a) throw Error("ancla distinta: mcMarcaSvg");
  fs.writeFileSync(f, s.slice(0, a) + `  var fotos={};
  window.mcMarcaSvg=function(id,px){
    var T=trazo(id), lleno=T[3]===CUADRO, i, p="";
    if(!fotos[id]){ for(i=2;i<T.length;i+=2) p+='<path fill="#'+T[i]+'" d="'+T[i+1]+'"/>';
      fotos[id]="data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="'+(lleno?"-4.75 -4.75 33.5 33.5":"0 0 "+T[0]+" "+T[1])+'">'+p+"</svg>"); }
    if(lleno) px=px/0.64;
    return React.createElement("img",{src:fotos[id],alt:"",width:px,height:px,style:{display:"block",width:px,height:px,maxWidth:"none"}});
  };
` + s.slice(b)); };
const V = {}, R = [];
for (const [c, sha, arregla] of [["base", "e1ac06b9f"], ["nueva", "HEAD"], ["css", "HEAD", css], ["img", "HEAD", img]]) {
  const d = T + "/" + c; execSync(`git worktree add --detach ${d} ${sha}`, { stdio: "ignore" }); fs.symlinkSync(path.resolve("node_modules"), d + "/node_modules"); if (arregla) arregla(d);
  execSync("npm run build", { cwd: d, stdio: "ignore" }); for (const s of ["stamp-version", "minify-html", "csp-sellar"]) execSync("node scripts/" + s + ".mjs", { cwd: d });
  V[c] = { version: fs.readFileSync(d + "/VERSION", "utf8").trim(), srv: await sirve(d + "/public") };
  di(`PESO ${c}: index.html ${fs.statSync(d + "/public/index.html").size}, marcas.js ${fs.statSync(d + "/public/marcas.js").size}`);
}
V.base2 = { version: V.base.version, srv: await sirve(T + "/base/public") };
const BRAZOS = ["base", "nueva", "base2", "css", "img"];
di("construido en " + Math.round((Date.now() - T0) / 1e3) + " s; " + execSync("lscpu | grep 'Model name'").toString().trim());
const N = [["IKEA", "hogar"], ["Cafetería Nube", "bares"], ["NETFLIX.COM", "suscripciones"], ["Zorba Lum", "otros"], ["Repsol 1234", "transporte"], ["Gimnasio Lumbre", "deporte"], ["GC RE OCTOPUS ENERGY", "luz"], ["Mercado Lum", "super"]];
const gastos = Array.from({ length: 3000 }, (_, i) => ({ id: "x" + i, date: new Date(Date.now() - i * 3 * 3600e3).toISOString(), amount: (i % 7) + 1.5, merchant: N[i % 8][0] + (i % 8 === 7 ? " " + i : ""), category: N[i % 8][1], source: "ob", ent: "sabadell" }));
const fijos = Array.from({ length: 16 }, (_, i) => ({ id: "f" + i, name: N[i % 8][0], amount: 10 + i, freq: "mes", day: i % 27 + 1, account: "sabadell", category: N[i % 8][1] }));
const st = (c) => ({ __seenVersion: V[c].version, budget: 1200, debts: [], flows: [], oneoffs: [], bankTx: [], settings: { lang: "es", theme: "green", autoPrices: false, expenseBanks: ["sabadell"] }, accounts: [{ id: "sb", ent: "sabadell", name: "Cuenta", value: 3000, role: "ambos", spendFrom: true }], fixed: fijos, expenses: gastos });
const abre = async (c) => {
  const b = await chromium.launch({ headless: true }), ctx = await b.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true, serviceWorkers: "block" }), page = await ctx.newPage();
  page.setDefaultTimeout(60e3); page.on("pageerror", (e) => { di("  ERROR DE PAGINA " + c + ": " + e.message); mal++; });
  await page.addInitScript(() => {
    window.__f = []; window.__m = []; let a = 0, tabla = false;
    const p = (x) => { if (a) window.__f.push([x, x - a]); a = x; if (!tabla && window.mcMarcaDe) { tabla = true; window.__m.push([performance.now(), "tabla"]); } requestAnimationFrame(p); }; requestAnimationFrame(p);
    document.addEventListener("contentvisibilityautostatechange", (e) => { if (!e.skipped) window.__m.push([performance.now(), "dia"]); }, true);
    window.__mira = () => new MutationObserver((l) => { let n = 0; for (const r of l) for (const x of r.addedNodes) if (x.nodeType === 1) n += x.matches(".v4-mov") ? 1 : x.querySelectorAll(".v4-mov").length; if (n) window.__m.push([performance.now(), "tanda", n]); }).observe(document.querySelector(".page-live .gx-list"), { childList: true, subtree: true });
  });
  await seedLoggedInDashboard(page, st(c)); const cdp = await ctx.newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  await page.goto("http://localhost:" + V[c].srv.address().port + "/"); await page.waitForFunction(() => document.querySelector(".botnav") && !document.getElementById("mc-load"));
  return { b, page, cdp };
};
const toca = (page) => page.evaluate(() => new Promise((ok) => { const fin = () => { const e = document.querySelector(".page-live button.v4-mov"), r = e && e.getBoundingClientRect(); return r && r.width && r.left >= 0 && r.left < innerWidth ? ok(1) : requestAnimationFrame(fin); }; document.querySelector('.botnav-tab[data-tour="gastos"]').click(); fin(); setTimeout(() => ok(-1), 20000); }));
let mal = 0;
const ronda = async (c, i, traza) => {
  const { b, page, cdp } = await abre(c); await page.waitForTimeout(4000);
  const ab = await toca(page); await page.waitForTimeout(2500);
  if (!i && !traza) await page.screenshot({ path: SAL + `/${c}-arriba.png` });
  const dedo = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 200, y }] });
  if (traza) await b.startTracing(page, { categories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "cc", "toplevel"] });
  await page.evaluate(() => { window.__f.length = 0; window.__t0 = performance.now(); window.__mira(); });
  for (let k = 0; k < 6; k++) { await dedo("touchStart", 700); for (let y = 675; y >= 200; y -= 25) { await dedo("touchMove", y); await page.waitForTimeout(16); } await dedo("touchEnd"); await page.waitForTimeout(250); }
  const r = await page.evaluate(() => ({ f: window.__f.slice(), m: window.__m.filter((x) => x[0] >= window.__t0), logos: document.querySelectorAll(".page-live .gx-list [data-marca]").length, filas: document.querySelectorAll(".page-live .gx-list .v4-mov").length, baja: document.querySelector(".page-live.page-scroll-host").scrollTop }));
  if (traza) { const ev = JSON.parse((await b.stopTracing()).toString()).traceEvents, s = {}; for (const e of ev) if (e.ph === "X" && e.dur) { const o = s[e.name] = s[e.name] || [0, 0]; o[0] += e.dur / 1e3; o[1]++; } traza.push({ c, s }); await b.close(); return; }
  if (!i) { await page.waitForTimeout(600); await page.evaluate(() => { document.querySelector(".page-live.page-scroll-host").scrollTop = 1500; }); await page.waitForTimeout(900); await page.screenshot({ path: SAL + `/${c}-medio.png` }); }
  await b.close();
  if (ab < 0 || r.baja < 1000) { mal++; di(`  NO VALE ${c} ronda ${i}: abre ${ab} baja ${r.baja}`); return; }
  // El fotograma [x-dt, x] es de una tanda si se montaron filas dentro o en el fotograma de antes; si no, de un dia que entra; si no, de nada.
  const que = ([x, dt]) => { const en = r.m.filter((m) => m[0] >= x - dt - 17 && m[0] <= x + 1).map((m) => m[1]); return en.includes("tabla") ? "tabla" : en.includes("tanda") ? "tanda" : en.includes("dia") ? "dia" : "nada"; };
  const lentos = r.f.filter((x) => x[1] > 32), cu = (l) => l.reduce((o, x) => { const q = que(x); o[q] = (o[q] || 0) + 1; return o; }, {});
  R.push({ c, i, n: r.f.length, lentos: lentos.length, peor: Math.round(Math.max(...r.f.map((x) => x[1]))), de: cu(lentos), todos: cu(r.f), tandas: r.m.filter((m) => m[1] === "tanda").map((m) => m[2]), dias: r.m.filter((m) => m[1] === "dia").length, logos: r.logos, filas: r.filas, baja: Math.round(r.baja) });
  fs.writeFileSync(SAL + "/rondas.json", JSON.stringify(R)); if (!i) di(JSON.stringify(R.at(-1)));
};
let i = 0;
for (; i < 40 && Date.now() < MIDE; i++) { const o = BRAZOS.map((_, k) => BRAZOS[(k + i) % 5]); for (const c of i % 2 ? o.reverse() : o) await ronda(c, i); }
di("rondas " + i + " fallos " + mal);
const cuan = (l, q) => l[Math.min(l.length - 1, Math.ceil(q * l.length) - 1)];
for (const c of BRAZOS) { const l = R.filter((x) => x.c === c), s = l.map((x) => x.lentos).sort((a, b) => a - b), de = {}, todos = {}; for (const x of l) { for (const k in x.de) de[k] = (de[k] || 0) + x.de[k]; for (const k in x.todos) todos[k] = (todos[k] || 0) + x.todos[k]; }
  di(`${c} n=${s.length} media ${(s.reduce((a, b) => a + b, 0) / s.length).toFixed(2)} mediana ${cuan(s, 0.5)} p90 ${cuan(s, 0.9)} max ${s.at(-1)} peor ${Math.max(...l.map((x) => x.peor))} ms; lentos por causa ${JSON.stringify(de)} de ${JSON.stringify(todos)}: ${s.join(" ")}`); if (s.length < 5) mal++; }
const TR = []; for (let k = 0; Date.now() < TRAZA && k < 4; k++) for (const c of k % 2 ? [...BRAZOS].reverse() : BRAZOS) if (Date.now() < TRAZA) await ronda(c, k, TR);
fs.writeFileSync(SAL + "/traza.json", JSON.stringify(TR));
for (const s of Object.values(V)) s.srv.close();
process.exit(mal ? 1 : 0);
