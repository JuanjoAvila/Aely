const enPlazo = (p, q) => Promise.race([p.catch((e) => q + " ERROR " + String(e).slice(0, 200)), new Promise((ok) => setTimeout(() => ok(q + " SIN RESPUESTA en 5 s"), 5000))]);
function escucha(context, page) {
  const o = [], t0 = Date.now(), di = (q, x) => o.push(`${Date.now() - t0} ${q} ${String(x).slice(0, 220)}`);
  page.on("console", (m) => di("consola", m.type() + " " + m.text())); page.on("pageerror", (e) => di("pageerror", e));
  page.on("request", (r) => di("pide", r.url())); page.on("requestfailed", (r) => di("falla", r.url() + " " + (r.failure() || {}).errorText));
  page.on("requestfinished", (r) => di("acaba", r.url())); page.on("framenavigated", (f) => di("navega", f.url())); page.on("domcontentloaded", () => di("dcl", "")); page.on("load", () => di("load", ""));
  context.on("serviceworker", (w) => di("worker", w.url())); page.on("crash", () => di("CRASH", ""));
  return o;
}
async function vuelca(page, oido) {
  const ev = (q, f) => enPlazo(page.evaluate(f), q).then((r) => console.log("VOLCADO", q, JSON.stringify(r)));
  await ev("vista", () => ({ url: location.href, listo: document.readyState, visible: document.visibilityState, foco: document.hasFocus(), root: document.getElementById("root") && document.getElementById("root").childElementCount,
    carga: (document.getElementById("mc-load") || {}).outerHTML ? document.getElementById("mc-load").className + "|" + document.getElementById("mc-load").style.cssText : "no", boot: window.__mcBootReady, vuelo: window.__mcVuelo, gone: window.__mcSplashGone, html: document.documentElement.className, react: typeof React, ahora: performance.now() }));
  await ev("raf", () => new Promise((ok) => { const a = performance.now(); let n = 0; const f = () => { if (++n < 5) requestAnimationFrame(f); else ok("5 fotogramas en " + Math.round(performance.now() - a)); }; requestAnimationFrame(f); setTimeout(() => ok("rAF parado: " + n + " en 3 s"), 3000); }));
  await ev("sw", async () => { const r = await navigator.serviceWorker.getRegistration(); return { manda: navigator.serviceWorker.controller && navigator.serviceWorker.controller.state, i: r && r.installing && r.installing.state, w: r && r.waiting && r.waiting.state, a: r && r.active && r.active.state }; });
  await ev("caches", async () => { const o = {}; for (const k of await caches.keys()) o[k] = (await (await caches.open(k)).keys()).length; return o; });
  await ev("recursos", () => performance.getEntriesByType("resource").map((e) => [e.name.slice(-40), Math.round(e.startTime), Math.round(e.responseEnd), e.responseStatus]));
  await ev("textos", () => ({ parcial: typeof LANG_ES_PARCIAL === "undefined" ? "?" : LANG_ES_PARCIAL, cargas: typeof _langPackLoads === "undefined" ? "?" : Object.keys(_langPackLoads) }));
  console.log("OIDO\n" + oido.join("\n"));
}
