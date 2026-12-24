/* LOS DIEZ PRIMEROS SEGUNDOS TRAS ABRIR (24/12/2026).
 *
 * «Al moverme por la app se ralentiza justo al principio y al pasar unos segundos ya va bien». Aquí se fija
 * que el trabajo que nadie ha pedido no caiga en ese rato, y que quitarlo no cambie ningún dato:
 *   · los ensayos en seco de las hojas esperan a que quien está tocando pare de verdad, y nunca van con el
 *     dedo puesto; sin nadie tocando se hacen como siempre. */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const read = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

/* El bloque REAL de los ensayos con un reloj de mentira: `pasa(ms)` lo adelanta y dispara lo que venza. */
function ensayos() {
  const src = read("src/modules/02-ui-shared.js");
  const a = src.indexOf("let _mcDedos=0"), z = src.indexOf("function mcEnsayarEnHueco(", a);
  assert.ok(a >= 0 && z > a, "no se encontró el bloque de los ensayos");
  const oyen = {}, clases = new Set(), env = { ahora: 0, hechos: [], cola: [] };
  const nodo = () => ({ setAttribute() {}, appendChild(n) { n.parentNode = this; }, removeChild(n) { n.parentNode = null; }, offsetHeight: 0 });
  const c = vm.createContext({
    window: { addEventListener: (t, f) => { (oyen[t] = oyen[t] || []).push(f); } },
    performance: { now: () => env.ahora },
    document: { documentElement: { classList: clases }, body: nodo(), createElement: nodo },
    ReactDOM: { createRoot: () => ({ render: (el) => env.hechos.push([el, env.ahora]), unmount() {} }), flushSync: (f) => f() },
    setTimeout: (f, ms) => { env.cola.push({ f, en: env.ahora + ms }); },
    mcScheduleIdle: (f) => f(), Math, console,
  });
  clases.contains = clases.has;
  vm.runInContext(src.slice(a, z), c);
  env.avisa = (t, e) => (oyen[t] || []).forEach((f) => f(e || {}));
  env.toca = () => { env.avisa("touchstart", { touches: [1] }); env.avisa("touchend", { touches: [] }); };
  env.pasa = (ms) => {
    const fin = env.ahora + ms;
    for (;;) {
      env.cola.sort((x, y) => x.en - y.en);
      if (!env.cola.length || env.cola[0].en > fin) break;
      const t = env.cola.shift(); env.ahora = t.en; t.f();
    }
    env.ahora = fin;
  };
  env.ensaya = (el) => c.mcEnsayar(el);
  env.clases = clases;
  return env;
}

test("recién abierta, un ensayo no cae entre dos toques: espera a que pare de moverse", () => {
  const e = ensayos();
  e.pasa(1000); e.avisa("mc-splash-gone");
  e.toca(); e.ensaya("hoja");
  // Un toque cada segundo durante nueve segundos: antes el primer hueco de 600 ms bastaba.
  for (let i = 0; i < 9; i++) { e.pasa(1000); e.toca(); }
  assert.deepEqual(e.hechos, [], "ensayó con alguien moviéndose por la app");
  e.pasa(5000);
  assert.equal(e.hechos.length, 1, "al parar tiene que ensayarse, una vez");
});

test("sin nadie tocando se ensaya en el acto, y pasada la apertura basta la calma de siempre", () => {
  const e = ensayos();
  e.pasa(1000); e.avisa("mc-splash-gone");
  e.ensaya("sola");
  assert.deepEqual(e.hechos, [["sola", 1000]]);
  e.pasa(20000); e.toca(); e.pasa(700); e.ensaya("luego");
  assert.deepEqual(e.hechos[1], ["luego", 21700]);
});

test("con el dedo puesto o una hoja abierta no se ensaya por mucho que dure", () => {
  const e = ensayos();
  e.avisa("touchstart", { touches: [1] }); e.ensaya("hoja");
  e.pasa(60000);
  assert.deepEqual(e.hechos, [], "se agotó la espera y ensayó en mitad del gesto");
  e.avisa("touchend", { touches: [] }); e.clases.add("sheet-open");
  e.pasa(30000);
  assert.deepEqual(e.hechos, [], "ensayó con una hoja abierta encima");
  e.clases.delete("sheet-open"); e.pasa(2000);
  assert.equal(e.hechos.length, 1);
});
