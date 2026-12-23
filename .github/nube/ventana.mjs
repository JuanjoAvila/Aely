// Que hacia cada hilo del navegador durante el fotograma largo. a y z = principio y fin del hueco, en ms de performance.now().
export function ventana(buf, a, z) {
  const ev = JSON.parse(buf.toString("utf8")).traceEvents, sale = [], cor = ev.find((e) => e.name === "i8:cortina" && e.ts);
  if (!cor) return { texto: "SIN MARCA DE CORTINA EN LA TRAZA", recorte: [] };
  // La marca dice su hora de pagina en startTime; si no viene, la calcula quien llama.
  return { cor, ev, hacer(cortinaMs) {
    const pid = cor.pid, a0 = cor.ts + (a - cortinaMs) * 1000, z0 = cor.ts + (z - cortinaMs) * 1000, nomP = {}, nomH = {};
    for (const e of ev) if (e.ph === "M") { if (e.name === "process_name") nomP[e.pid] = e.args.name; if (e.name === "thread_name") nomH[e.pid + "/" + e.tid] = e.args.name; }
    const hilos = new Map(), abre = new Map();
    for (const e of ev.filter((e) => "XBE".includes(e.ph) && e.ts).sort((x, y) => x.ts - y.ts || (y.dur || 0) - (x.dur || 0))) {
      const k = e.pid + "/" + e.tid, l = hilos.get(k) || hilos.set(k, []).get(k), p = abre.get(k) || abre.set(k, []).get(k);
      if (e.ph === "X") l.push({ n: e.name, a: e.ts, z: e.ts + (e.dur || 0), d: e.args && e.args.data, src: e.args && (e.args.src_func || (e.args.task && e.args.task.posted_from)) }); else if (e.ph === "B") p.push(e); else { const b = p.pop(); if (b) l.push({ n: b.name, a: b.ts, z: e.ts, d: b.args && b.args.data }); }
    }
    // Lo que se quedo abierto dentro del hueco tambien cuenta: puede ser justo lo que lo alarga.
    for (const [k, p] of abre) for (const b of p) hilos.get(k).push({ n: b.name + " (sin cerrar)", a: b.ts, z: z0 });
    const ms = (x) => Math.round(x / 100) / 10, filas = [];
    for (const [k, l] of hilos) {
      const den = l.filter((e) => e.z > a0 && e.a < z0).map((e) => ({ ...e, a: Math.max(e.a, a0), z: Math.min(e.z, z0) })).sort((x, y) => x.a - y.a || y.z - x.z); if (!den.length) continue;
      let ocupa = 0, fin = a0; const propio = new Map(), pila = []; for (const e of den) { if (e.z > fin) { ocupa += e.z - Math.max(e.a, fin); fin = e.z; } while (pila.length && pila[pila.length - 1].z <= e.a) pila.pop(); if (pila.length) pila[pila.length - 1].h += e.z - e.a; e.h = 0; pila.push(e); }
      for (const e of den) { const v = propio.get(e.n) || [0, 0]; v[0] += e.z - e.a - e.h; v[1]++; propio.set(e.n, v); }
      filas.push({ ocupa, t: `  ${(nomP[k.split("/")[0]] || "?")}${+k.split("/")[0] === pid ? "*" : ""} / ${nomH[k] || k}: ocupado ${ms(ocupa)} de ${ms(z0 - a0)} ms\n     propio: ` + [...propio].sort((x, y) => y[1][0] - x[1][0]).slice(0, 10).map(([n, v]) => `${n} ${ms(v[0])} (${v[1]})`).join(" · ") +
        "\n     largos: " + den.filter((e) => e.z - e.a > 15000).sort((x, y) => y.z - y.a - (x.z - x.a)).slice(0, 12).map((e) => `${e.n} +${ms(e.a - a0)} ${ms(e.z - e.a)}${e.src ? " [" + (e.src.function_name || e.src) + "]" : ""}`).join(" · ") });
    }
    filas.sort((x, y) => y.ocupa - x.ocupa); sale.push(...filas.slice(0, 14).map((f) => f.t));
    const cuenta = new Map(); for (const e of ev) if (e.ts >= a0 && e.ts <= z0 && /BeginFrame|DrawFrame|DroppedFrame|CompositeLayers|ActivateLayerTree|RasterTask|ImageDecode|Decode Image|Paint$|Layerize|Commit$/.test(e.name)) cuenta.set(e.name, (cuenta.get(e.name) || 0) + 1);
    sale.push("  fotogramas y capas dentro: " + ([...cuenta].map(([n, v]) => n + " " + v).join(" · ") || "ninguno"));
    return { texto: sale.join("\n"), recorte: ev.filter((e) => e.ph === "M" || (e.ts && e.ts + (e.dur || 0) > a0 - 3e5 && e.ts < z0 + 3e5)) };
  } };
}
