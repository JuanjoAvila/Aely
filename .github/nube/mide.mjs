// Una medida: abre la app en un movil recien clonado y mira que pasa hasta mucho despues de irse la cortina.
import fs from "node:fs"; import { chromium, MOVIL, red, apk, duerme, YO } from "./comun.mjs";
export function sonda() {
  const M = (window.__M = { f: [], m: {}, lt: [], loaf: [], ev: [], toques: [] });
  const marca = window.__marca = (k) => { if (M.m[k] == null) { M.m[k] = performance.now(); performance.mark("i8:" + k); return true; } };
  const di = (o) => console.log("i8:" + JSON.stringify(o));
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => M.lt.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ entryTypes: ["longtask"] }); } catch (e) {}
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => M.loaf.push([Math.round(e.startTime), Math.round(e.duration), Math.round(e.duration + e.startTime - e.renderStart), e.scripts.map((s) => [Math.round(s.startTime), Math.round(s.duration), s.invokerType, String(s.invoker).slice(0, 60), s.sourceFunctionName, s.sourceCharPosition, Math.round(s.forcedStyleAndLayoutDuration)])]))).observe({ type: "long-animation-frame", buffered: true }); } catch (e) {}
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (/^(pointerdown|pointerup|click|touchend)$/.test(e.name)) M.ev.push([e.name, Math.round(e.startTime), Math.round(e.processingStart), Math.round(e.processingEnd), Math.round(e.duration)]); })).observe({ type: "event", durationThreshold: 16, buffered: true }); } catch (e) {}
  const centro = (el) => { const r = el.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; };
  addEventListener("mc-splash-gone", () => { if (marca("cortina")) di({ que: "cortina", tabs: Object.fromEntries([...document.querySelectorAll(".botnav-tab")].map((b) => [b.dataset.tour, centro(b)])) }); });
  addEventListener("mc-boot-ready", () => marca("nube"));
  addEventListener("pointerdown", (e) => M.toques.push({ dedo: e.timeStamp, visto: performance.now() }), true);
  addEventListener("click", (e) => { const T = M.toques[M.toques.length - 1]; if (!T) return; T.en = (e.target.closest && (e.target.closest("[data-tour],button") || {}).className || "") + ""; const t0 = performance.now(); requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => { T.pintado = performance.now(); T.click = t0; }; c.port2.postMessage(0); }); }, true);
  let vuela = false;
  const mira = () => {
    const l = document.getElementById("mc-load"), v = document.querySelector("body>.ard");
    if (l) marca("splash");
    if (v) { vuela = true; marca("vuela"); } else if (vuela) marca("llega");
    if (document.querySelector("#root")?.firstChild) marca("react");
    const w = document.querySelector(".wn-panel");
    if (w && marca("novedades")) setTimeout(() => { const b = w.querySelector("button"); di({ que: "novedades", cierra: b ? centro(b) : null, txt: b && b.textContent }); }, 450);
  };
  new MutationObserver(mira).observe(document, { childList: true, subtree: true });
  const tick = (t) => { M.f.push(t); requestAnimationFrame(tick); }; requestAnimationFrame(tick);
}
/* Android recarga la pagina nueva con la app en segundo plano: sin fotogramas hasta que se vuelve. */
export function escondida() {
  let fuera = true; const cola = [], raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => fuera ? (cola.push(f), -cola.length) : raf(f);
  Object.defineProperty(document, "hidden", { configurable: true, get: () => fuera }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => fuera ? "hidden" : "visible" });
  window.__alFrente = () => { window.__volvio = performance.now(); performance.mark("i8:frente"); fuera = false; cola.splice(0).forEach((f) => raf(f)); document.dispatchEvent(new Event("visibilitychange")); };
}
const lee = async (io, h) => { const t = []; for (;;) { const r = await io.send("IO.read", { handle: h, size: 5e6 }); t.push(r.base64Encoded ? Buffer.from(r.data, "base64") : Buffer.from(r.data)); if (r.eof) break; } await io.send("IO.close", { handle: h }); return Buffer.concat(t); };
/* o: { url, semilla, version, cpu, caso: a|a2|b|c, modo: quieto|toques, traza, sinApk, antes(ctx,p), cola } */
export async function mide(o) {
  const d = fs.mkdtempSync(process.env.TMPDIR ? process.env.TMPDIR + "/i8-" : o.semilla + "/../m-");
  const c = await chromium.launchPersistentContext(d, { ...MOVIL, serviceWorkers: "block", headless: true, reducedMotion: o.sinMovimiento ? "reduce" : null }), errores = [];
  const nube = { usuarios: new Map([[YO.email, YO]]), tablas: JSON.parse(fs.readFileSync(o.semilla + "/nube.json", "utf8")), rpc: [], fuera: [] };
  const n = await red(c, nube, "dev"), p0 = c.pages()[0];
  /* Clonar el perfil en disco NO vale en Linux (run 51388357169): localStorage tardaba 3,9 s en abrir y salia VACIO, y se media la bienvenida.
     Se siembra en otra pestaña y se cierra: la que se mide estrena proceso, sin nada compilado (como la WebView, que no guarda codigo de esta pagina). */
  await p0.route("**/siembra.html", (r) => r.fulfill({ contentType: "text/html", body: "<title>x</title>" })); await p0.goto(o.url + "siembra.html");
  await p0.evaluate((v) => { for (const k in v) localStorage.setItem(k, v[k]); }, JSON.parse(fs.readFileSync(o.semilla + "/ls.json", "utf8")));
  const p = await c.newPage(); await p0.close(); await duerme(1500); p.on("pageerror", (e) => errores.push(e.message.slice(0, 120)));
  await c.addInitScript(apk);
  if (o.caso[0] === "a") await c.addInitScript(() => { if (!localStorage.getItem("i8")) { localStorage.setItem("i8", "1"); localStorage.setItem("_seenVersion", "4.26.1"); } });
  if (o.caso === "a2") await c.addInitScript(escondida);
  await c.addInitScript(sonda); if (o.antes) await o.antes(c, p);
  const io = await c.newCDPSession(p); await io.send("Emulation.setCPUThrottlingRate", { rate: o.cpu });
  const oye = {}, avisos = {}; p.on("console", (m) => { const t = m.text(); if (t.startsWith("i8:")) { const j = JSON.parse(t.slice(3)); avisos[j.que] = j; (oye[j.que] || (() => {}))(j); } });
  const espera = (k, ms) => avisos[k] ? Promise.resolve(avisos[k]) : Promise.race([new Promise((ok) => { oye[k] = ok; }), duerme(ms).then(() => null)]);
  if (o.traza) await io.send("Tracing.start", { transferMode: "ReturnAsStream", traceConfig: { recordMode: "recordAsMuchAsPossible", includedCategories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "v8.execute", "v8", "disabled-by-default-v8.compile", "blink.user_timing", "toplevel", "disabled-by-default-v8.cpu_profiler"] } });
  const toca = async ([x, y]) => { await io.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }); await duerme(50); await io.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); };
  await p.goto(o.url, { waitUntil: "commit" });
  if (o.caso === "a2") { await duerme(o.fondo || 4000); await p.evaluate(() => window.__alFrente()); }
  const cor = await espera("cortina", 60000), serie = async (cuales) => { for (const k of cuales) { await toca(cor.tabs[k]); await duerme(1300); } };
  if (!cor) errores.push("SIN CORTINA");
  else if (!cor.tabs.gastos) errores.push("SIN BARRA AL IRSE LA CORTINA");
  else if (o.modo === "toques") {
    await duerme(250); await serie(["gastos"]);
    if (o.caso[0] === "a") { const w = await espera("novedades", 8000); if (w && w.cierra) { await duerme(300); await toca(w.cierra); await duerme(900); } else errores.push("SIN NOVEDADES"); }
    await serie(["plan", "cartera", "inicio"]); await duerme(5000); await serie(["gastos", "plan", "cartera", "inicio"]);
  } else await duerme(o.cola || 11000);
  if (o.caso === "c") {
    await p.evaluate(() => { let h = true; Object.defineProperty(document, "hidden", { configurable: true, get: () => h }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => h ? "hidden" : "visible" }); window.__ver = () => { h = false; document.dispatchEvent(new Event("visibilitychange")); (window.__oyen.resume || []).forEach((f) => f({})); (window.__oyen.appStateChange || []).forEach((f) => f({ isActive: true })); window.dispatchEvent(new Event("focus")); };
      document.dispatchEvent(new Event("visibilitychange")); (window.__oyen.pause || []).forEach((f) => f({})); (window.__oyen.appStateChange || []).forEach((f) => f({ isActive: false })); });
    await duerme(60000);
    // La vuelta trae un movimiento nuevo de la nube, que es lo que pasa cada dia.
    const e = nube.tablas.expenses[0]; nube.tablas.expenses.push({ ...e, id: "550e8400-e29b-41d4-a716-446655449999", fecha: new Date().toISOString(), created_at: new Date().toISOString(), importe: 7.77, comercio: "Cafe nuevo" });
    await p.evaluate(() => { window.__marca("vuelve"); setTimeout(window.__ver, 0); }); await duerme(150);
    if (o.modo === "toques") await serie(["gastos", "plan", "cartera", "inicio"]); else await duerme(7000);
  }
  const M = await p.evaluate(() => { const l = window.__M; l.volvio = window.__volvio; l.gastos = (JSON.parse(localStorage.getItem("micartera_v3_exp")) || []).length; l.barra = document.querySelectorAll(".botnav-tab").length; return l; });
  if (M.gastos < 5000 || M.barra !== 4) errores.push("INVALIDA: gastos " + M.gastos + ", barra " + M.barra);
  if (o.foto) await p.screenshot({ path: o.foto });
  let traza = null; if (o.traza) { const fin = new Promise((ok) => io.once("Tracing.tracingComplete", ok)); await io.send("Tracing.end"); traza = await lee(io, (await fin).stream); }
  await c.close(); try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 }); } catch {}
  return { M, r: resume(M, o.caso), errores, traza, pedidas: n.pedidas };
}
export function resume(M, caso) {
  const R = (x) => x == null ? null : Math.round(x), base = caso === "c" ? M.m.vuelve : M.volvio || 0, m = Object.fromEntries(Object.entries(M.m).map(([k, v]) => [k, R(v - base)]));
  const tramo = (a, z) => { if (a == null) return null; const d = []; for (let i = 1; i < M.f.length; i++) if (M.f[i] > a && M.f[i - 1] < z) d.push(M.f[i] - M.f[i - 1]); const ms = d.filter((x) => x > 32), k = Math.max(0, ...d); let en = null; for (let i = 1; i < M.f.length; i++) if (M.f[i] > a && M.f[i - 1] < z && M.f[i] - M.f[i - 1] === k) { en = R(M.f[i - 1] - base); break; } return { en, n: d.length, malos: ms.length, peor: R(Math.max(0, ...d)), perdido: R(ms.reduce((s, x) => s + x - 16.7, 0)) }; };
  const L = (a, z) => M.lt.filter((x) => x[0] + x[1] > a && x[0] < z).map((x) => R(x[0] - base) + "+" + x[1]).join(" ");
  const c = M.m.cortina, v = M.m.vuela, ll = M.m.llega;
  // Un fotograma largo SIN tarea larga detras no es codigo de la app: por eso se guarda que habia en cada uno de mas de 120 ms.
  const fl = M.loaf.filter((x) => x[1] > 120 && x[0] + x[1] > (caso === "c" ? M.m.vuelve : c)).map((x) => [R(x[0] - base), x[1], x[2], x[3].map((s) => [R(s[0] - base), s[1], s[3], s[4], s[6]])]);
  const out = { m, fl, toques: M.toques.map((t) => ({ t: R(t.dedo - base), visto: R(t.visto - t.dedo), resp: R(t.pintado - t.dedo), en: (t.en || "").slice(0, 22) })) };
  if (caso === "c") { out.vuelta = tramo(M.m.vuelve, M.m.vuelve + 6500); out.largas = L(M.m.vuelve, 1e9); }
  else Object.assign(out, { carga: tramo(M.m.splash, c), vuelo: tramo(v, ll), tras3: tramo(c, c + 3000), tras10: tramo(c + 3000, c + 10000), largasAntes: L(0, c), largasTras: L(c, 1e9) });
  return out;
}
