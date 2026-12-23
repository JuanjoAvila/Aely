// Fotograma malo por fotograma malo (no tarea por tarea): lo que hizo el hilo principal entre dos rAF separados mas de MIN ms.
export function cuadros(buf, desde = "cortina", MIN = 50, cuantos = 12) {
  const ev = JSON.parse(buf.toString("utf8")).traceEvents, marca = {}; let pid, tid; const sale = [];
  for (const e of ev) if (typeof e.name === "string" && e.name.startsWith("i8:") && marca[e.name.slice(3)] == null) { marca[e.name.slice(3)] = e.ts; pid = e.pid; tid = e.tid; }
  const t0 = (ev.filter((e) => e.name === "navigationStart" && e.pid === pid && e.ts < (marca.splash ?? Infinity)).pop() || { ts: 0 }).ts, ms = (x) => Math.round((x - t0) / 1000);
  sale.push("marcas " + Object.entries(marca).map(([k, v]) => k + "=" + ms(v)).join(" "));
  const h = ev.filter((e) => e.pid === pid && e.tid === tid && e.ph === "X").sort((a, b) => a.ts - b.ts || b.dur - a.dur);
  const rafs = [...new Set(ev.filter((e) => e.pid === pid && e.tid === tid && e.name === "FireAnimationFrame").map((e) => e.ts))].sort((a, b) => a - b);
  const nodos = new Map(), mu = [], per = ev.filter((e) => e.name === "Profile" && e.pid === pid && e.tid === tid), ids = new Set(per.map((e) => e.id));
  let t = Math.min(...per.map((e) => e.args.data.startTime));
  for (const e of ev.filter((e) => e.name === "ProfileChunk" && ids.has(e.id)).sort((a, b) => a.ts - b.ts)) { const p = e.args.data.cpuProfile || {}, dt = e.args.data.timeDeltas || [];
    for (const n of p.nodes || []) nodos.set(n.id, { f: n.callFrame.functionName || "(anon:" + n.callFrame.lineNumber + ":" + n.callFrame.columnNumber + ")", p: n.parent });
    (p.samples || []).forEach((s, i) => { t += dt[i] || 0; mu.push([t, dt[i] || 0, s]); }); }
  const quien = (a, z) => { const tot = new Map(), solo = new Map(); for (const [T, d, s] of mu) if (T > a && T <= z) { const vis = new Set(); let n = nodos.get(s); if (n) solo.set(n.f, (solo.get(n.f) || 0) + d); while (n) { if (!vis.has(n.f)) { vis.add(n.f); tot.set(n.f, (tot.get(n.f) || 0) + d); } n = nodos.get(n.p); } }
    const l = (m, k) => [...m].filter(([f]) => !/^\((root|program)\)$/.test(f)).sort((x, y) => y[1] - x[1]).slice(0, k).map(([f, d]) => f + " " + Math.round(d / 1000)).join(" · "); return ["    total: " + l(tot, 44), "    propio: " + l(solo, 14)]; };
  const ini = marca[desde] ?? 0, malos = [];
  for (let i = 1; i < rafs.length; i++) if (rafs[i] > ini && rafs[i] - rafs[i - 1] > MIN * 1000) malos.push([rafs[i - 1], rafs[i]]);
  for (const [a, z] of malos.sort((x, y) => (y[1] - y[0]) - (x[1] - x[0])).slice(0, cuantos)) {
    const T = h.filter((e) => /RunTask$/.test(e.name) && e.ts + e.dur > a && e.ts < z), top = []; let fin = 0; for (const x of T) if (x.ts >= fin) { top.push(x); fin = x.ts + x.dur; }
    const ocupa = top.reduce((s, x) => s + Math.min(z, x.ts + x.dur) - Math.max(a, x.ts), 0);
    sale.push(`\nCUADRO ${ms(a)} -> ${ms(z)} = ${Math.round((z - a) / 1000)} ms, hilo ocupado ${Math.round(ocupa / 1000)} en ${top.length} tareas`);
    for (const x of top.filter((x) => x.dur > 4000)) {
      const den = h.filter((e) => e !== x && e.ts >= x.ts && e.ts + e.dur <= x.ts + x.dur + 1), propio = new Map(), st = [];
      for (const e of den) { while (st.length && st[st.length - 1].ts + st[st.length - 1].dur <= e.ts) st.pop(); e._h = 0; if (st.length) st[st.length - 1]._h += e.dur; st.push(e); }
      for (const e of den) propio.set(e.name, (propio.get(e.name) || 0) + e.dur - e._h);
      sale.push(`  tarea ${ms(x.ts)} +${Math.round(x.dur / 1000)}: ` + [...propio].sort((p, q) => q[1] - p[1]).slice(0, 7).map(([k, v]) => k + " " + Math.round(v / 1000)).join(" · ") + (den.some((e) => e.name === "UpdateLayoutTree") ? " [estilo de " + den.filter((e) => e.name === "UpdateLayoutTree").map((e) => (e.args.elementCount ?? e.args.beginData?.elementCount ?? "?") + "=" + Math.round(e.dur / 1000)).join(",") + "]" : ""), ...(x.dur > 12000 ? quien(x.ts, x.ts + x.dur) : []));
    }
  }
  return sale.join("\n");
}
