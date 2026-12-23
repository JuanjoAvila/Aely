// Nombres de los trozos largos: tarea por tarea, que lleva dentro y que funciones suman mas (muestreo de V8 dentro de la misma traza).
export function analiza(buf, MIN = 50) {
  const ev = JSON.parse(buf.toString("utf8")).traceEvents, marca = {}; let pid, tid; const sale = [];
  for (const e of ev) if (typeof e.name === "string" && e.name.startsWith("i8:") && marca[e.name.slice(3)] == null) { marca[e.name.slice(3)] = e.ts; pid = e.pid; tid = e.tid; }
  const nav = ev.filter((e) => e.name === "navigationStart" && e.pid === pid && e.ts < (marca.splash ?? Infinity)).pop(), t0 = nav ? nav.ts : 0, ms = (x) => Math.round((x - t0) / 1000);
  sale.push("marcas " + Object.entries(marca).map(([k, v]) => k + "=" + ms(v)).join(" "));
  const h = [], pila = [];
  for (const e of ev.filter((e) => e.pid === pid && e.tid === tid && "XBE".includes(e.ph)).sort((a, b) => a.ts - b.ts || (b.dur || 0) - (a.dur || 0))) { if (e.ph === "X") h.push(e); else if (e.ph === "B") pila.push(e); else { const b = pila.pop(); if (b) h.push({ ...b, dur: e.ts - b.ts }); } }
  h.sort((a, b) => a.ts - b.ts || b.dur - a.dur);
  // Perfil: nodos y muestras del hilo principal.
  const nodos = new Map(), mu = []; const ids = new Set(ev.filter((e) => e.name === "Profile" && e.pid === pid && e.tid === tid).map((e) => e.id));
  for (const e of ev.filter((e) => e.name === "Profile" && ids.has(e.id))) for (const x of [e]) x._t = x.args.data.startTime;
  let t = Math.min(...ev.filter((e) => e.name === "Profile" && ids.has(e.id)).map((e) => e._t));
  for (const e of ev.filter((e) => e.name === "ProfileChunk" && ids.has(e.id)).sort((a, b) => a.ts - b.ts)) { const p = e.args.data.cpuProfile || {}, dt = e.args.data.timeDeltas || [];
    for (const n of p.nodes || []) nodos.set(n.id, { f: n.callFrame.functionName || "(anon:" + n.callFrame.lineNumber + ":" + n.callFrame.columnNumber + ")", p: n.parent });
    (p.samples || []).forEach((s, i) => { t += dt[i] || 0; mu.push([t, dt[i] || 0, s]); }); }
  const quien = (a, z) => { const tot = new Map(), solo = new Map(); for (const [T, d, s] of mu) if (T > a && T <= z) { const vis = new Set(); let n = nodos.get(s); if (n) solo.set(n.f, (solo.get(n.f) || 0) + d); while (n) { if (!vis.has(n.f)) { vis.add(n.f); tot.set(n.f, (tot.get(n.f) || 0) + d); } n = nodos.get(n.p); } }
    const lista = (m, k) => [...m].filter(([f]) => !/^\((root|program|idle)\)$/.test(f)).sort((x, y) => y[1] - x[1]).slice(0, k).map(([f, d]) => f + " " + Math.round(d / 1000)).join(" · "); return ["total: " + lista(tot, 34), "propio: " + lista(solo, 14)]; };
  const vistas = new Set();
  for (const T of h.filter((e) => /RunTask$/.test(e.name) && e.dur >= MIN * 1000)) {
    const k = Math.round(T.ts / 2000); if (vistas.has(k)) continue; vistas.add(k);
    const den = h.filter((e) => e !== T && e.ts >= T.ts && e.ts + e.dur <= T.ts + T.dur + 1), propio = new Map(), st = [];
    for (const e of den) { while (st.length && st[st.length - 1].ts + st[st.length - 1].dur <= e.ts) st.pop(); e._h = 0; if (st.length) st[st.length - 1]._h += e.dur; st.push(e); }
    for (const e of den) propio.set(e.name, (propio.get(e.name) || 0) + e.dur - e._h);
    const f = marca.cortina && T.ts > marca.cortina ? (marca.vuela && T.ts > marca.vuela && !(T.ts > marca.llega) ? "VUELO" : "TRAS CORTINA") : "carga";
    sale.push(`\n${ms(T.ts)} +${Math.round(T.dur / 1000)} ms ${f}`, "  tipos: " + [...propio].sort((a, b) => b[1] - a[1]).slice(0, 9).map(([k, v]) => k + " " + Math.round(v / 1000)).join(" · "),
      "  llama: " + den.filter((e) => /^(FunctionCall|EvaluateScript|TimerFire|FireAnimationFrame|FireIdleCallback|EventDispatch|v8\.compile|XHRLoad)$/.test(e.name) && e.dur > T.dur * .08).slice(0, 8).map((e) => { const d = e.args?.data || {}; return e.name + (d.functionName ? " " + d.functionName : "") + (d.type ? " " + d.type : "") + (d.lineNumber != null ? " L" + d.lineNumber + ":" + d.columnNumber : "") + " " + Math.round(e.dur / 1000); }).join(" · "), ...quien(T.ts, T.ts + T.dur).map((x) => "  " + x));
  }
  const suma = (re, a, z) => Math.round(h.filter((e) => re.test(e.name) && e.ts >= a && e.ts < z).reduce((s, e) => s + e.dur, 0) / 1000);
  const c = marca.cortina ?? Infinity; sale.push("\nSUMAS hasta la cortina: compilar " + suma(/^(v8\.compile|V8\.CompileCode|V8\.CompileFullCode)$/, 0, c) + " · compilar funciones sueltas " + suma(/^(v8\.parseFunction|V8\.CompileLazy|V8\.CompileFunction|V8\.ParseFunction)$/, 0, c) + " · GC " + suma(/^(MinorGC|MajorGC)$/, 0, c), "SUMAS despues: funciones sueltas " + suma(/^(v8\.parseFunction|V8\.CompileLazy|V8\.CompileFunction|V8\.ParseFunction)$/, c, Infinity) + " · GC " + suma(/^(MinorGC|MajorGC)$/, c, Infinity),
    "nombres v8: " + [...h.reduce((m, e) => (/v8|V8|Compile|GC/.test(e.name) && m.set(e.name, (m.get(e.name) || 0) + e.dur), m), new Map())].sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k, v]) => k + " " + Math.round(v / 1000)).join(" · "));
  return sale.join("\n");
}
