// QUIEN pide el trabajo que cae con la ardilla en el aire: traza + perfil + pila de cada peticion a React. No mide tiempos.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { execFileSync } from "node:child_process";
const sal = path.resolve(process.argv[2]); fs.mkdirSync(sal, { recursive: true });
const sh = (c) => execFileSync("bash", ["-c", c], { stdio: "inherit" }), BASE = "2e4e3431a", D = path.resolve("..", "bancos");
sh(`mkdir -p ${D}/antes && git archive ${BASE} public | tar -x -C ${D}/antes`);
const H = await import("./comun.mjs"), AQUI = path.dirname(new URL(import.meta.url).pathname);
const sella = (d) => { execFileSync(process.execPath, ["scripts/minify-html.mjs", "--out", d + "/index.html"], { stdio: "inherit" }); const t = fs.readFileSync(d + "/index.html", "utf8").split('APP_VERSION:"dev"'); if (t.length !== 2) throw new Error("sello " + t.length); fs.writeFileSync(d + "/index.html", t.join('APP_VERSION:"4.26.313"')); };
sh(`cp -r public ${D}/despues`); sella(D + "/despues");
sh(`cp public/index.html ${D}/guarda.html && cp ${D}/antes/public/index.html public/index.html`); sella(D + "/antes/public"); sh(`cp ${D}/guarda.html public/index.html`);
execFileSync(process.execPath, [AQUI + "/semilla.mjs", D + "/antes/public"], { stdio: "inherit" });
const sem = JSON.parse(fs.readFileSync("semilla.json", "utf8"));
const LINEAS = { antes: fs.readFileSync(D + "/antes/public/index.html", "utf8").split("\n"), despues: fs.readFileSync(D + "/despues/index.html", "utf8").split("\n") };
function sonda() {
  Error.stackTraceLimit = 30; const M = (window.__M = { m: {}, q: [] }), marca = (k, t) => { if (M.m[k] == null) { M.m[k] = t == null ? performance.now() : t; if (t == null) performance.mark("i314:" + k); } };
  const pm = MessagePort.prototype.postMessage; MessagePort.prototype.postMessage = function (...a) { M.q.push([performance.now(), new Error().stack.split("\n").slice(2).map((l) => l.trim().replace(/^at /, "").replace(/https?:\/\/[^/]+\//, "")).join(" < ")]); return pm.apply(this, a); };
  addEventListener("mc-splash-gone", () => marca("cortina")); addEventListener("mc-boot-ready", () => marca("nube"));
  let espera = false, tapa = false; const anima = Element.prototype.animate;
  Element.prototype.animate = function (...a) { const x = anima.apply(this, a); if (this.parentNode === document.body && this.classList.contains("ard")) x.ready.then(() => { if (M.m.sale == null || x.startTime < M.m.sale) M.m.sale = x.startTime; }, () => {}); return x; };
  const mira = () => { const l = document.getElementById("mc-load"), T = document.querySelector(".mcl-tapa"), v = document.querySelector("body>.ard");
    if (l && l.classList.contains("mcl-espera")) espera = true; else if (l && espera) marca("ardilla");
    if (T) tapa = true; if (v) marca("vuela"); if (M.m.vuela != null && !v) marca("llega"); if (tapa && !T && !v && M.m.ardilla != null) marca("sinFigura");
    if (document.querySelector(".wn-panel")) marca("novedades"); if (document.querySelector("#root")?.firstChild) marca("react");
    if ((M.m.llega != null || M.m.sinFigura != null) && !M.fin) { M.fin = 1; setTimeout(() => console.log("i314:fin"), 1500); } };
  new MutationObserver(mira).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  const tick = () => { const l = document.getElementById("mc-load"); if (M.m.react != null && (!l || l.style.pointerEvents === "none")) marca("toca"); mira(); requestAnimationFrame(tick); }; requestAnimationFrame(tick);
}
const out = [], di = (t) => { console.log(t); out.push(t); }, corto = (s, L) => s.split(" < ").map((x) => x.replace(/\(?index\.html:|\(?:(\d+)/g, (m, n) => n ? "(" + n : "(").slice(0, 60)).slice(0, 14).join(" < ");
async function abre(url, v, cpu, caso, c) {
  const vista = caso === "A" ? "4.26.312" : "4.26.313", p = await c.newPage(), t = await c.newCDPSession(p); for (const q of c.pages()) if (q !== p) await q.close();
  await H.seedLoggedInDashboard(p, { __cloudRows: sem.nube, __cloudDelays: { app_state: 180, expenses: [260, 220, 200], profiles: 120 }, __seenVersion: vista });
  await p.addInitScript(({ ls, vista }) => { for (const k in ls) if (k !== "_seenVersion") localStorage.setItem(k, ls[k]); localStorage.setItem("_seenVersion", vista); }, { ls: sem.ls, vista });
  await p.addInitScript(sonda); await t.send("Emulation.setCPUThrottlingRate", { rate: cpu }); await t.send("Profiler.enable"); await t.send("Profiler.setSamplingInterval", { interval: 1000 });
  await t.send("Tracing.start", { transferMode: "ReturnAsStream", traceConfig: { recordMode: "recordAsMuchAsPossible", includedCategories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "disabled-by-default-devtools.timeline.stack", "disabled-by-default-devtools.timeline.invalidationTracking", "blink.user_timing"] } });
  await t.send("Profiler.start"); const fin = p.waitForEvent("console", { predicate: (m) => m.text() === "i314:fin", timeout: 60000 }); fin.catch(() => {});
  await p.goto(url, { waitUntil: "commit" }); await fin; const { profile: P } = await t.send("Profiler.stop"), M = await p.evaluate(() => window.__M);
  const ya = new Promise((ok) => t.once("Tracing.tracingComplete", ok)); await t.send("Tracing.end"); const { stream } = await ya; let s = "";
  for (;;) { const r = await t.send("IO.read", { handle: stream, size: 5e6 }); s += r.base64Encoded ? Buffer.from(r.data, "base64").toString() : r.data; if (r.eof) break; }
  const ev = JSON.parse(s).traceEvents, x = ev.find((e) => e.name === "i314:ardilla"), base = x.ts / 1000 - M.m.ardilla, ms = (q) => q / 1000 - base, m = M.m, V = m.vuela, posa = (m.sale ?? V) + 600, rel = (q) => Math.round(q - V);
  di(`\n#### ${v} 1/${cpu} ${caso} · ` + Object.entries(m).map(([k, q]) => k + " " + rel(q)).join(" · ") + ` · posa ${rel(posa)}`); if (V == null) return;
  const X = ev.filter((e) => e.pid === x.pid && e.tid === x.tid && e.ph === "X"), T = X.filter((e) => e.name === "RunTask" && e.dur > 6000 && ms(e.ts + e.dur) > V - 900 && ms(e.ts) < posa + 60);
  const N = new Map(P.nodes.map((n) => [n.id, n])); for (const n of P.nodes) for (const h of n.children || []) N.get(h).padre = n; let tt = P.startTime; const S = P.samples.map((id, i) => [ms(tt += P.timeDeltas[i]), N.get(id), P.timeDeltas[i] / 1000]);
  const nombre = (n) => n.callFrame.functionName || "·" + (n.callFrame.lineNumber + 1) + ":" + n.callFrame.columnNumber;
  for (const e of T) { const a = ms(e.ts), z = ms(e.ts + e.dur), den = X.filter((h) => h !== e && h.ts >= e.ts && h.ts + h.dur <= e.ts + e.dur && h.dur > 3000).sort((p, q) => q.dur - p.dur), pesa = {}, hoja = {};
    for (const [q, n, d] of S) if (q >= a && q <= z) { const vistos = new Set(); for (let k = n; k; k = k.padre) { const o = nombre(k); if (!vistos.has(o)) { vistos.add(o); pesa[o] = (pesa[o] || 0) + d; } } hoja[nombre(n)] = (hoja[nombre(n)] || 0) + d; }
    const top = (o, k, f) => Object.entries(o).filter(([q]) => !/^\((root|program|idle)\)$/.test(q) && (!f || q.length > 2)).sort((p, q) => q[1] - p[1]).slice(0, k).map(([q, d]) => q + " " + Math.round(d)).join(", ");
    di(`  ${rel(a)}..${rel(z)} ${Math.round(e.dur / 1000)} ms :: ` + den.slice(0, 4).map((h) => h.name + (h.args?.data?.type ? ":" + h.args.data.type : "") + " " + Math.round(h.dur / 1000)).join(", ")); di(`      dentro: ${top(pesa, 14, true)}`);
    for (const h of den.filter((h) => /Layout|UpdateLayoutTree/.test(h.name) && h.dur > 8000).slice(0, 2)) { const st = h.args?.beginData?.stackTrace || h.args?.data?.stackTrace; if (st) di(`      ${h.name} ${Math.round(h.dur / 1000)} pedido por: ` + st.slice(0, 8).map((q) => (q.functionName || "·") + ":" + q.lineNumber + ":" + q.columnNumber).join(" < ")); } }
  for (const [q, st] of M.q) if (q > V - 700 && q < posa) di(`  React pedido en ${rel(q)}: ${corto(st)}`);
  const inv = ev.filter((e) => e.pid === x.pid && e.tid === x.tid && /^(InvalidateLayout|ScheduleStyleRecalculation)$/.test(e.name) && ms(e.ts) > V + 20 && ms(e.ts) < posa); for (const e of inv.slice(0, 8)) di(`  ${e.name} en ${rel(ms(e.ts))}: ` + (e.args?.data?.stackTrace || []).slice(0, 5).map((q) => (q.functionName || "·") + ":" + q.lineNumber + ":" + q.columnNumber).join(" < "));
  const G = new Map(); for (const e of ev) if (e.pid === x.pid && /InvalidationTracking$/.test(e.name) && ms(e.ts) > V - 120 && ms(e.ts) < posa) { const d = e.args?.data || {}, k = e.name.replace("InvalidationTracking", "") + " | " + (d.reason || d.invalidationSet || "") + " " + (d.extraData || "") + " | " + (d.stackTrace || []).slice(0, 4).map((q) => (q.functionName || "·") + ":" + q.lineNumber + ":" + q.columnNumber).join(" < "), g = G.get(k) || { n: 0, a: 1e9, z: -1e9, nodos: new Set() }; g.n++; const q = rel(ms(e.ts)); g.a = Math.min(g.a, q); g.z = Math.max(g.z, q); if (g.nodos.size < 4) g.nodos.add(String(d.nodeName || "").slice(0, 60)); G.set(k, g); }
  for (const [k, g] of [...G].sort((p, q) => q[1].n - p[1].n).slice(0, 16)) di(`  ENSUCIA x${g.n} ${g.a}..${g.z} ${k} :: ${[...g.nodos].join(" ; ")}`);
}
const U = { antes: (await H.sirve(D + "/antes/public")).url, despues: (await H.sirve(D + "/despues")).url };
for (const [v, cpu, casos] of [["despues",8,"ABC"],["despues",12,"ABC"],["despues",16,"ABC"],["despues",12,"ABC"],["antes",12,"AB"]]) {
  let perfil = fs.mkdtempSync(path.join(os.tmpdir(), "q-")), c = null;
  const nuevo = async () => { await c?.close(); c = await H.chromium.launchPersistentContext(perfil, { ...H.MOVIL, headless: true }); await H.sinRed(c, U[v]); };
  try { for (const k of casos) { if (k !== "B" || !c) await nuevo(); await abre(U[v], v, cpu, k, c); } } catch (e) { di("MALA " + v + " " + cpu + " " + String(e.message || e).slice(0, 200)); }
  await c?.close(); fs.writeFileSync(path.join(sal, "quien.txt"), out.join("\n") + "\n");
}
// Donde cae cada linea:columna de las pilas, para leerlas sin la pagina
const cita = new Set(); for (const l of out) for (const m of l.matchAll(/:(\d+):(\d+)/g)) cita.add(m[1] + ":" + m[2]); const cod = []; for (const q of [...cita].slice(0, 400)) { const [l, c] = q.split(":").map(Number); cod.push(q + "  " + (LINEAS.despues[l] || "").slice(Math.max(0, c - 60), c + 90)); } fs.writeFileSync(path.join(sal, "sitios.txt"), cod.join("\n"));
process.exit(0);
