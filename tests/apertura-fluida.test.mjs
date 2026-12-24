/* LOS DIEZ PRIMEROS SEGUNDOS TRAS ABRIR (24/12/2026).
 *
 * «Al moverme por la app se ralentiza justo al principio y al pasar unos segundos ya va bien». Aquí se fija
 * que el trabajo que nadie ha pedido no caiga en ese rato, y que quitarlo no cambie ningún dato:
 *   · los ensayos en seco de las hojas esperan a que quien está tocando pare de verdad, y nunca van con el
 *     dedo puesto; sin nadie tocando se hacen como siempre;
 *   · empezar a deslizar no mide la página si no hay un scroll recién hecho que frenar. */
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
  env.fuera = () => c.mcEnsayosFuera();
  env.quedan = () => vm.runInContext("_mcEnsayos.length", c);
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

test("recién abierta, el primero tampoco se cuela antes del primer toque", () => {
  const e = ensayos();
  e.pasa(1000); e.avisa("mc-splash-gone");
  e.pasa(900); e.ensaya("hoja"); e.pasa(500);
  assert.deepEqual(e.hechos, [], "ensayó nada más entrar, justo cuando iba a tocar");
  e.pasa(5000);
  assert.equal(e.hechos.length, 1, "sin nadie tocando tiene que ensayarse igual");
});

test("los aplazados salen de uno en uno, y si vuelve a tocar los demás esperan", () => {
  const e = ensayos();
  e.pasa(1000); e.avisa("mc-splash-gone"); e.toca();
  for (const h of ["a", "b", "c", "d"]) e.ensaya(h);
  while (!e.hechos.length) e.pasa(50);
  e.pasa(100);
  assert.equal(e.hechos.length, 1, "cayeron varios de golpe");
  e.toca(); e.pasa(2000);
  assert.equal(e.hechos.length, 1, "siguió ensayando con alguien tocando otra vez");
  e.pasa(20000);
  assert.deepEqual(e.hechos.map((x) => x[0]), ["a", "b", "c", "d"], "ninguno se pierde ni se repite, y en su orden");
  for (let i = 1; i < 4; i++) assert.ok(e.hechos[i][1] - e.hechos[i - 1][1] >= 300, "dos ensayos pegados");
});

test("pasada la apertura basta la calma de siempre, y sin nadie tocando se ensaya en el acto", () => {
  const e = ensayos();
  e.pasa(1000); e.avisa("mc-splash-gone");
  e.pasa(20000); e.toca(); e.pasa(700); e.ensaya("luego");
  assert.deepEqual(e.hechos, [["luego", 21700]]);
  e.pasa(60000); e.ensaya("sola");
  assert.deepEqual(e.hechos[1], ["sola", 81700]);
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

test("al cambiar de cartera o salir, la cola se vacía y lo que esperaba no llega a montarse", () => {
  const e = ensayos();
  e.pasa(1000); e.avisa("mc-splash-gone");
  e.ensaya("de A"); e.ensaya("otra de A"); e.pasa(500);
  e.fuera(); e.ensaya("de B");
  e.pasa(20000);
  assert.deepEqual(e.hechos.map((x) => x[0]), ["de B"], "se montó una hoja con los datos de la cartera anterior");
});

// Los efectos de App tal cual, con el ciclo de React: al cambiar la dependencia corre la limpieza de antes y luego el efecto.
function dueno(e) {
  const src = read("src/modules/11-app-main.js").split("\n").filter((l) => /^  useLayoutEffect\(.*mcEnsayosFuera/.test(l)).join("\n");
  assert.ok(src, "no se encontraron los efectos que vacían la cola");
  const huecos = []; let i = 0;
  const hook = (f, deps) => {
    const h = huecos[i++] || (huecos[i - 1] = {});
    if (h.deps && deps.every((d, k) => Object.is(d, h.deps[k]))) return;
    if (h.limpia) h.limpia();
    h.deps = deps; h.limpia = f();
  };
  const f = vm.runInNewContext("(function(uid,state){" + src + "})", { useLayoutEffect: hook, mcEnsayosFuera: e.fuera });
  return (uid, owner) => { i = 0; f(uid, { _historyOwner: owner }); };
}
for (const [caso, de, a] of [["sin dueño entra B", [null, undefined], ["B", "B"]], ["con B dentro, la cartera sin dueño pasa a ser suya", ["B", undefined], ["B", "B"]],
  ["de A a B", ["A", "A"], ["B", "B"]], ["A sale", ["A", "A"], [null, undefined]]])
  test("la cola se vacía al cambiar de dueño: " + caso, () => {
    const e = ensayos(), pinta = dueno(e);
    e.pasa(1000); e.avisa("mc-splash-gone");
    pinta(...de); e.avisa("touchstart", { touches: [1] }); e.ensaya("vieja"); e.ensaya("vieja 2");
    pinta(...de); assert.equal(e.quedan(), 2, "un repintado sin cambio de dueño no tira nada");
    e.pasa(3000); pinta(...a); assert.equal(e.quedan(), 0, "la cola seguía con las hojas de antes");
    e.ensaya("nueva"); e.avisa("touchend", { touches: [] }); e.pasa(20000);
    assert.deepEqual(e.hechos.map((x) => x[0]), ["nueva"]);
  });

test("antes de cada montaje se mira si hay una hoja abierta, también en el primero", () => {
  const e = ensayos();
  e.clases.add("bills-open"); e.pasa(20000); e.ensaya("a"); e.ensaya("b");
  assert.deepEqual(e.hechos, [], "ensayó encima de una hoja abierta");
  e.clases.delete("bills-open");
  while (!e.hechos.length) e.pasa(50);
  e.clases.add("sheet-open"); e.pasa(20000);
  assert.equal(e.hechos.length, 1, "el segundo no volvió a mirar");
  e.clases.delete("sheet-open"); e.pasa(5000);
  assert.equal(e.hechos.length, 2);
});

test("deslizar entre pestañas solo mide la página si acaba de moverse, y frena lo mismo que antes", () => {
  const src = read("src/modules/11-app-main.js");
  const a = src.indexOf("const freezeShell="), z = src.indexOf("\n  };", a);
  assert.ok(a >= 0 && z > a, "no se encontró freezeShell");
  const desliza = ({ hace, alto, arriba }) => {
    let medidas = 0;
    const pag = { clientHeight: 700, scrollTop: arriba, dataset: {}, style: {}, get scrollHeight() { medidas++; return alto; } };
    const c = vm.createContext({ appShellRef: { current: { classList: new Set() } }, trackRef: { current: { children: [pag] } }, tabRef: { current: 0 }, lastScrollAt: { current: 50000 - hace }, Date: { now: () => 50000 } });
    vm.runInContext(src.slice(a, z) + "\n};freezeShell(true,'tab')", c);
    return [medidas > 0, pag.style.overflow === "hidden", pag.dataset.mcLockY];
  };
  assert.deepEqual(desliza({ hace: 5000, alto: 3000, arriba: 900 }), [false, false, undefined], "midió la página sin nada que frenar");
  assert.deepEqual(desliza({ hace: 100, alto: 3000, arriba: 900 }), [true, true, "900"], "con la inercia viva tiene que frenarla");
  assert.deepEqual(desliza({ hace: 100, alto: 3000, arriba: 2300 }), [true, false, undefined], "abajo del todo no se pone el candado");
});
