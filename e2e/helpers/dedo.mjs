/* EL DEDO DE MENTIRA, PARA TODO LO QUE LO SIGUE (26/12/2026). El reloj es de mentira de punta a punta: los fotogramas
   (uno cada 8,33 ms), los temporizadores, la hora y las transiciones de CSS avanzan solo cuando la prueba pinta. Con el
   reloj de verdad, un tirón de la máquina se confunde con el que se busca. Lo que se mide sí es real: dónde queda pintada
   cada cosa. Es lo mismo que `carrusel-sin-temblor`, con las transiciones de CSS además (las hojas y las páginas las usan). */
export const FOTOGRAMA = 1000 / 120;
const n = (v, k) => Array(k).fill(v);
/** Px por fotograma del dedo. `resto`: lo que llega con el fin del toque, ya dentro del fotograma siguiente (como en su móvil). */
export const GESTOS = {
  rápido: { pasos: [4, 12, 20, 26, 28, 28, 26, 22], resto: 9 },
  "tirón corto": { pasos: [4, 9, 11, 11, 11, 11, 9.5, 7], resto: 3 },
  lento: { pasos: n(2, 55), resto: 0.8 },
  "frena antes de soltar": { pasos: [4, ...n(11, 9), 7, 4, 2, 1], resto: 0.3 },
  "a medias, vuelve": { pasos: n(2.5, 18), resto: 1 },
};

/** Da el gesto y devuelve, por fotograma, dónde estaba lo que se mira. `mira`: selector de lo que se mueve; `eje`: "x", "y", "w",
 *  "h" o "sonda" (lo que diga `window[o.sonda]()`, para lo que se pinta en un lienzo); `dedoEje`: por dónde va el dedo si no es el mismo;
 *  `luego`: más gestos encadenados, cada uno `espera` fotogramas después de soltar el anterior. */
export const dedo = (page, o) => page.evaluate(async (o) => {
  const F = o.F, w = window, nat = { raf: w.requestAnimationFrame, caf: w.cancelAnimationFrame, st: w.setTimeout, ct: w.clearTimeout,
    si: w.setInterval, ci: w.clearInterval, fecha: Date.now, ahora: performance.now };
  const T0 = performance.now(), D0 = Date.now();
  let T = T0, id = 5e8, cola = new Map();
  const relojes = new Map(), anim = new Map();
  w.requestAnimationFrame = (f) => { cola.set(++id, f); return id; };
  w.cancelAnimationFrame = (k) => { if (!cola.delete(k)) nat.caf.call(w, k); };
  w.setTimeout = (f, ms, ...a) => { relojes.set(++id, { t: T + (+ms || 0), f, a }); return id; };
  w.setInterval = (f, ms, ...a) => { relojes.set(++id, { t: T + (+ms || 0), f, a, cada: Math.max(1, +ms || 0) }); return id; };
  w.clearTimeout = w.clearInterval = (k) => { if (!relojes.delete(k)) { nat.ct.call(w, k); } };
  performance.now = () => T;
  Date.now = () => D0 + (T - T0);
  const canal = new MessageChannel(), respira = () => new Promise((k) => { canal.port1.onmessage = k; canal.port2.postMessage(0); });
  const naf = () => new Promise((k) => nat.raf.call(w, k));
  for (const a of document.getAnimations()) { try { a.pause(); anim.set(a, 1); } catch (e) { /* sin línea de tiempo */ } }
  const vence = async () => {
    for (let v = 0; v < 50; v++) {
      const t = [...relojes].filter(([, r]) => r.t <= T).sort((a, b) => a[1].t - b[1].t)[0];
      if (!t) return;
      if (t[1].cada) t[1].t += t[1].cada; else relojes.delete(t[0]);
      t[1].f(...t[1].a); await null;
    }
  };
  /* Una transición nueva enseña su salida en el primer fotograma y avanza desde el siguiente, igual que en el navegador. */
  const avanzaCss = () => {
    let acaba = false;
    for (const a of document.getAnimations()) {
      if (!anim.has(a)) { anim.set(a, 1); a.pause(); a.currentTime = 0; continue; }
      if (a.playState === "finished") continue;
      const fin = a.effect ? a.effect.getComputedTiming().endTime : Infinity;
      const t = (a.currentTime || 0) + F;
      if (t >= fin - 0.001) { a.finish(); acaba = true; } else a.currentTime = t;
    }
    return acaba;
  };
  const q = (s) => (s ? document.querySelector(s) : null);
  const vib = []; const vibra = navigator.vibrate; try { navigator.vibrate = (p) => { vib.push([x.length, String(p)]); return true; }; } catch (e) { /* de solo lectura */ }
  const x = [], pos = [], dedos = [], sucesos = [];
  /* Lo que se ve dentro de lo que se mueve: si algo cambia de sitio RESPECTO a ello, se ha recolocado solo. */
  let hojas = [];
  const cuenta = () => {
    const c = q(o.dentro || o.mira); hojas = []; if (!c) return;
    const alto = innerHeight, ancho = innerWidth;
    for (const e of c.querySelectorAll("*")) {
      if (hojas.length >= 70) break;
      const tieneTexto = [...e.childNodes].some((k) => k.nodeType === 3 && k.data.trim());
      if (!tieneTexto && !/^(BUTTON|INPUT|svg|IMG|CANVAS)$/i.test(e.tagName)) continue;
      const r = e.getBoundingClientRect(); if (!r.width || !r.height || r.bottom < 0 || r.top > alto || r.right < 0 || r.left > ancho) continue;
      hojas.push({ e, q: (e.textContent || e.getAttribute("aria-label") || e.tagName).trim().slice(0, 24) + "." + String(e.className.baseVal ?? e.className).slice(0, 24), r: null, d: 0, k: -1 });
    }
  };
  const mira = () => {
    const e = q(o.mira);
    if (!e) { pos.push(null); return; }
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    pos.push({ x: r.left, y: r.top, w: r.width, h: r.height, o: +cs.opacity, sonda: o.sonda ? +w[o.sonda]() : 0 });
    if (o.sinHuella) return;
    const c = q(o.dentro || o.mira).getBoundingClientRect(), z = c.width / (q(o.dentro || o.mira).offsetWidth || c.width);
    for (const h of hojas) {
      if (!h.e.isConnected) continue;
      const b = h.e.getBoundingClientRect(), d = [(b.left - c.left) / z, (b.top - c.top) / z];
      if (h.r) { const s = Math.max(Math.abs(d[0] - h.r[0]), Math.abs(d[1] - h.r[1])); if (s > h.d) { h.d = s; h.k = pos.length - 1; } }
      h.r = d;
    }
  };
  const pinta = async (p) => {
    T += F;
    await vence();
    const c = cola; cola = new Map(); c.forEach((f) => f(T));
    await respira(); await respira();
    const acaba = avanzaCss();
    if (acaba) { await naf(); await naf(); await respira(); }
    dedos.push(p); mira(); x.push(pos[pos.length - 1] ? pos[pos.length - 1][o.eje] : null);
  };
  let px, py, el, pid = 40;
  const toca = (tipo) => {
    let e;
    if (o.nativo) { // el gesto de atrás de Android, tal como lo manda la app nativa
      e = new Event("mcNativeEdgeBack"); e.phase = { touchstart: "start", touchmove: "progress", touchend: "invoke", touchcancel: "cancel" }[tipo];
      e.progress = Math.max(0, Math.min(1, (px - o.x0) / innerWidth)); w.dispatchEvent(e); return;
    }
    if (o.puntero) {
      const nombre = { touchstart: "pointerdown", touchmove: "pointermove", touchend: "pointerup", touchcancel: "pointercancel" }[tipo];
      e = new PointerEvent(nombre, { bubbles: true, cancelable: true, pointerId: pid, pointerType: "touch", isPrimary: true, button: tipo === "touchmove" ? -1 : 0, buttons: 1, clientX: px, clientY: py });
    } else {
      const t = new Touch({ identifier: pid, target: el, clientX: px, clientY: py });
      e = new TouchEvent(tipo, { bubbles: true, cancelable: true, touches: /end|cancel/.test(tipo) ? [] : [t], changedTouches: [t] });
    }
    Object.defineProperty(e, "timeStamp", { value: T });
    (el.isConnected ? el : document.body).dispatchEvent(e);
  };
  try {
    cuenta(); mira(); x.push(pos[0] ? pos[0][o.eje] : null); dedos.push(null);
    const sueltas = [], empieza = [];
    for (const g of [o, ...(o.luego || [])]) {
      if (g.espera != null) for (let k = 0; k < g.espera; k++) await pinta(null);
      px = g.x0; py = g.y0; pid++;
      el = document.elementFromPoint(px, py) || document.body;
      sucesos.push(String(el.className.baseVal ?? el.className).slice(0, 40) || el.tagName);
      empieza.push(x.length - 1);
      toca("touchstart"); await respira();
      const eje = g.dedoEje || o.dedoEje || o.eje;
      const mueve = (p) => { if (eje === "x") px += p; else py += p; };
      for (const p of g.pasos) { mueve(p); toca("touchmove"); await pinta(eje === "x" ? px : py); }
      sueltas.push(x.length - 1);
      if (g.cancela) { toca("touchcancel"); } else {
        // Se levanta como en su móvil: el último movimiento y el fin llegan ya dentro del fotograma siguiente.
        T += F * 1.03; mueve(g.resto || 0); toca("touchmove"); toca("touchend"); T -= F * 1.03;
      }
      await respira();
    }
    for (let k = 0; k < (o.tras || 130); k++) await pinta(null);
    const v = (s) => +s.toFixed(3);
    return { x: x.map((k) => (k == null ? null : v(k))), dedos, sueltas, empieza, toca: sucesos, vib, alto: innerHeight, ancho: innerWidth,
      h: pos.map((p) => (p ? v(p.h) : null)), op: pos.map((p) => (p ? v(p.o) : null)),
      recoloca: hojas.filter((h) => h.d > 0.5).sort((a, b) => b.d - a.d).slice(0, 4).map((h) => ({ q: h.q, px: v(h.d), k: h.k })), miradas: hojas.length,
      sigue: !!q(o.mira) };
  } finally {
    w.requestAnimationFrame = nat.raf; w.cancelAnimationFrame = nat.caf; w.setTimeout = nat.st; w.clearTimeout = nat.ct; w.setInterval = nat.si; w.clearInterval = nat.ci;
    Date.now = nat.fecha; performance.now = nat.ahora; try { navigator.vibrate = vibra; } catch (e) { /* de solo lectura */ }
    cola.forEach((f) => nat.raf.call(w, f));
    relojes.forEach((r) => (r.cada ? nat.si : nat.st).call(w, r.f, r.cada || Math.max(0, r.t - T), ...r.a));
    anim.forEach((_, a) => { try { if (a.playState === "paused") a.play(); } catch (e) { /* ya no está */ } });
  }
}, { F: FOTOGRAMA, ...o });
