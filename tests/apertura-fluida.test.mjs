/* LOS DIEZ PRIMEROS SEGUNDOS TRAS ABRIR (24/12/2026).
 *
 * «Al moverme por la app se ralentiza justo al principio y al pasar unos segundos ya va bien». Aquí se fija
 * que el trabajo que nadie ha pedido no caiga en ese rato, y que quitarlo no cambie ningún dato:
 *   · los ensayos en seco de las hojas esperan a que quien está tocando pare de verdad, y nunca van con el
 *     dedo puesto; sin nadie tocando se hacen como siempre;
 *   · lo que contesta la nube y repinta la app espera a que suelte y pare, sale de uno en uno y nunca se pierde;
 *   · empezar a deslizar no mide la página si no hay un scroll recién hecho que frenar. */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const read = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

/* El bloque REAL de los ensayos con un reloj de mentira: `pasa(ms)` lo adelanta y dispara lo que venza. */
function ensayos() {
  const src = read("src/modules/02-ui-shared.js");
  const a = src.indexOf("let _mcDedos="), z = src.indexOf("function mcEnsayarEnHueco(", a);
  assert.ok(a >= 0 && z > a, "no se encontró el bloque de los ensayos");
  const nucleo = read("src/modules/00-core.js"), n = nucleo.indexOf("function mcAlPosarse("), m = nucleo.indexOf("/* Sin `requestIdleCallback`", n);
  assert.ok(n >= 0 && m > n, "no se encontró el bloque de la calma");
  const oyen = {}, clases = new Set(), env = { ahora: 0, hechos: [], cola: [] };
  const nodo = () => ({ setAttribute() {}, appendChild(n) { n.parentNode = this; }, removeChild(n) { n.parentNode = null; }, offsetHeight: 0 });
  const c = vm.createContext({
    addEventListener: (t, f) => { (oyen[t] = oyen[t] || []).push(f); }, dispatchEvent: (t) => env.avisa(t), Event: function (t) { return Object(t); },
    window: { addEventListener: (t, f) => { (oyen[t] = oyen[t] || []).push(f); } },
    performance: { now: () => env.ahora },
    document: { hidden: false, getElementById: () => null, addEventListener: (t, f) => { (oyen[t] = oyen[t] || []).push(f); }, documentElement: { classList: clases }, body: nodo(), createElement: nodo },
    Date: { now: () => env.ahora }, requestAnimationFrame: (f) => { env.cola.push({ f, en: env.ahora + 16 }); },
    ReactDOM: { createRoot: () => ({ render: (el) => env.hechos.push([el, env.ahora]), unmount() {} }), flushSync: (f) => f() },
    setTimeout: (f, ms) => { const t = { f, en: env.ahora + ms }; env.cola.push(t); return t; },
    clearTimeout: (t) => { env.cola = env.cola.filter((x) => x !== t); },
    mcScheduleIdle: (f) => f(), Math, console,
  });
  clases.contains = clases.has;
  vm.runInContext(nucleo.slice(n, m) + src.slice(a, z), c);
  env.c = c;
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
  const desliza = ({ hace, alto, arriba, nativo = false, tipo = "tab" }) => {
    let medidas = 0;
    const pag = { clientHeight: 700, scrollTop: arriba, dataset: {}, style: {}, get scrollHeight() { medidas++; return alto; } };
    const clases = new Set();
    const c = vm.createContext({ appShellRef: { current: { classList: clases } }, trackRef: { current: { children: [pag] } }, tabRef: { current: 0 }, lastScrollAt: { current: 50000 - hace }, Date: { now: () => 50000 }, nativo, bloqueoPanel: nativo ? "tapada" : "gesture-freeze", tipo });
    vm.runInContext(src.slice(a, z) + "\n};freezeShell(true,tipo)", c);
    return [medidas > 0, pag.style.overflow === "hidden", pag.dataset.mcLockY, [...clases]];
  };
  assert.deepEqual(desliza({ hace: 5000, alto: 3000, arriba: 900 }), [false, false, undefined, ["dragging"]], "midió la página sin nada que frenar");
  assert.deepEqual(desliza({ hace: 100, alto: 3000, arriba: 900 }), [true, true, "900", ["dragging"]], "con la inercia viva tiene que frenarla");
  assert.deepEqual(desliza({ hace: 100, alto: 3000, arriba: 2300 }), [true, false, undefined, ["dragging"]], "abajo del todo no se pone el candado");
  assert.deepEqual(desliza({ hace: 100, alto: 3000, arriba: 900, nativo: true }), [false, false, undefined, ["dragging"]], "en Android nativo la raíz del carril conserva su desplazamiento");
  assert.deepEqual(desliza({ hace: 100, alto: 3000, arriba: 900, nativo: true, tipo: "profile" }), [false, false, undefined, ["dragging", "tapada", "profile-gesturing"]], "Perfil usa su tapa sin congelar el scroller nativo");
  assert.deepEqual(desliza({ hace: 100, alto: 3000, arriba: 900, nativo: false, tipo: "profile" }), [true, true, "900", ["dragging", "gesture-freeze", "profile-gesturing"]], "Perfil web conserva el candado previo");
});

/* Lo que llega de la nube recién abierta la app (`mcEnTierra`, `mcEnCalma`). El caso del vídeo del 24/12: se va la
   carga, desliza a los 0,3 s y ella se posa a los 0,47, con el dedo recién levantado. */
const respira = () => new Promise((ok) => setImmediate(ok));
async function abre() {
  const e = ensayos();
  e.sale = []; e.pide = (q, acuse) => Promise.resolve(e.c.mcEnTierra(q, acuse)).then((v) => e.sale.push([v, e.ahora]));
  e.va = async (ms) => { for (let i = 0; i < ms; i += 10) { e.pasa(10); await respira(); } };
  e.posa = () => { e.c.window.__mcVuelo = 2; e.avisa("mc-suelo"); };
  await e.va(1000); e.c.window.__mcVuelo = 1; e.avisa("mc-splash-gone");
  return e;
}

test("sin nadie tocando, lo de la nube sale al posarse la ardilla, y después sin esperar nada", async () => {
  const e = await abre();
  e.pide("cuentas"); e.pide("gastos");
  await e.va(460); assert.deepEqual(e.sale, [], "con ella en el aire no entra nada");
  e.posa(); await e.va(100);
  assert.deepEqual(e.sale.map((x) => x[0]), ["cuentas", "gastos"]);
  assert.equal(e.c.mcEnTierra("banco"), "banco", "sin nada que esperar, el valor tal cual");
  // El scroll que hace sola la app al colocarse no es él tocando.
  e.avisa("scroll"); assert.equal(e.c.mcEnTierra("banco"), "banco");
});

test("si desliza mientras ella se posa, lo de la nube espera a que pare y sale de uno en uno", async () => {
  const e = await abre();
  e.pide("cuentas"); e.pide("gastos");
  await e.va(300); e.avisa("touchstart", { touches: [1] });
  await e.va(100); e.avisa("touchend", { touches: [] });
  const suelta = e.ahora;
  await e.va(70); e.posa();
  e.pide("banco");                                     // y lo que contesta justo después
  await e.va(700); assert.deepEqual(e.sale, [], "cayó encima del gesto");
  await e.va(600);
  assert.deepEqual(e.sale.map((x) => x[0]).sort(), ["banco", "cuentas", "gastos"]);
  assert.ok(e.sale[0][1] - suelta >= 900, "salió antes de que la pantalla se quedara quieta");
  for (let i = 1; i < 3; i++) assert.ok(e.sale[i][1] - e.sale[i - 1][1] >= 50, "salieron de golpe");
});

test("el repintado de Inicio también espera a que pare, y sin nadie tocando sale al posarse ella", async () => {
  for (const toca of [false, true]) {
    const e = await abre(); let inicio = 0;
    e.c.window.addEventListener("mc-posada", () => { inicio++; });
    await e.va(300); if (toca) e.toca();
    await e.va(170); e.posa();
    assert.equal(inicio, toca ? 0 : 1);
    await e.va(1000); assert.equal(inicio, 1);
  }
});

test("el acuse de lo que se ha subido no espera a que pare: solo a la ardilla", async () => {
  const e = await abre();
  e.toca(); e.pide("acuse", true);
  await e.va(400); e.posa(); await e.va(40);
  assert.deepEqual(e.sale.map((x) => x[0]), ["acuse"]);
  e.toca(); assert.equal(e.c.mcEnTierra("otro", true), "otro");
});

test("si no para de tocar, sale igual a los ocho segundos; con una pausa corta, a los cuatro", async () => {
  for (const [cada, tope] of [[300, 8200], [600, 4700]]) {
    const e = await abre();
    e.posa(); e.toca(); e.pide("cuentas");
    const desde = e.ahora;
    for (let t = 0; t < 10000 && !e.sale.length; t += cada) { await e.va(cada); e.toca(); }
    assert.equal(e.sale.length, 1, "se quedó sin salir");
    assert.ok(e.sale[0][1] - desde >= 4000 && e.sale[0][1] - desde <= tope, `salió a los ${e.sale[0][1] - desde} ms`);
  }
});

test("lo que llega justo al vaciarse la cola tampoco sale pegado a lo anterior", async () => {
  const e = await abre(), sale = [];
  e.posa(); e.toca();
  const mete = (q) => e.c.mcEnCalma(() => sale.push([q, e.ahora]));
  mete("a"); while (!sale.length) await e.va(10);
  await e.va(20); mete("b"); mete("c"); mete("d");
  await e.va(1000);
  assert.deepEqual(sale.map((x) => x[0]), ["a", "b", "c", "d"], "una vez cada una y en su orden");
  for (let i = 1; i < 4; i++) assert.ok(sale[i][1] - sale[i - 1][1] >= 50, "salieron pegadas");
});

/* La respuesta espera y mientras tanto entra otra cuenta con el mismo banco caducado: su aviso no se toca (Chatin, 25/12/2026). */
test("volver de un banco no quita el aviso de la cuenta que entra mientras se espera", async () => {
  const app = read("src/modules/11-app-main.js"), a = app.indexOf("  const limpiaCartelReconectado=function(){"), z = app.indexOf("\n  };", a) + 5;
  assert.ok(a >= 0 && z > a, "no se encontró limpiaCartelReconectado");
  const banco = [{ aspsp: "Banco Ejemplo", kind: "expired" }];
  for (const [caso, sesion, dueno, quedan] of [["la misma", "A", "A", 0], ["otra cuenta", "B", "B", 1], ["otra cartera con la misma sesión", "A", "X", 1], ["fuera de sesión", null, undefined, 1]]) {
    const e = await abre(); e.posa(); e.toca();
    const c = e.c; c.sessionRef = { current: { user: { id: "A" } } }; c.stateRef = { current: { _historyOwner: "A", bankIssues: banco } };
    c.set = (f) => { c.stateRef.current = f(c.stateRef.current); };
    c.issuesTrasReconectar = () => []; c.cloud = { bankLinks: () => Promise.resolve([]).then((v) => c.mcEnTierra(v)) };
    vm.runInContext(app.slice(a, z) + "\nlimpiaCartelReconectado();", c);
    await e.va(100); assert.equal(c.stateRef.current.bankIssues.length, 1, "no esperó");
    c.sessionRef.current = sesion ? { user: { id: sesion } } : null; c.stateRef.current = { _historyOwner: dueno, bankIssues: banco };
    await e.va(2000); assert.equal(c.stateRef.current.bankIssues.length, quedan, caso);
  }
});

test("Ajustes no pinta los bancos pedidos con la cuenta de antes", () => {
  const src = read("src/lazy/ajustes.js");   // el cajón de Ajustes vive aparte desde la 4.26.394
  const a = src.indexOf("    let vez=0;\n    const lee=function(e){"), z = src.indexOf("  },[uid]);", a);
  assert.ok(a >= 0 && z > a, "no se encontró la lectura de bancos de Ajustes");
  const pinta = [], pide = [];
  const c = vm.createContext({ window: { addEventListener() {}, removeEventListener() {} }, set() {}, setBankLinks: (v) => pinta.push(v),
    cloud: { bankLinks: () => ({ then: (f) => { pide.push(f); return { catch() {} }; } }) } });
  const sale = vm.runInContext("(function(){" + src.slice(a, z) + "})()", c);
  pide[0](["mía"]); assert.deepEqual(pinta, [["mía"]]);
  sale(); pide[0](["de antes"]); assert.equal(pinta.length, 1);
});

test("la letra del principio aguanta un ajuste roto: siempre queda la clase de la carga", () => {
  const html = read("src/shell.html"), a = html.indexOf("<script>try{var _k="), z = html.indexOf("</script>", a);
  assert.ok(a >= 0 && z > a, "no se encontró el guion del principio");
  for (const [guardado, quiere] of [[null, "mc-cargando text"], ["{", "mc-cargando text"], ["{}", "mc-cargando text"], ['{"settings":{"bigText":true}}', "mc-cargando bigtext"],
    ['{"settings":{"textSize":"small"}}', "mc-cargando smalltext"], ['{"settings":{"textSize":"dos palabras"}}', "mc-cargando text"], ['{"settings":{"textSize":{"a":1}}}', "mc-cargando text"]]) {
    const puestas = new Set();
    // Como el navegador: con espacios lanza y no pone ninguna.
    const classList = { add: (...v) => { if (v.some((x) => /\s/.test(x) || !x)) throw new Error("InvalidCharacterError"); v.forEach((x) => puestas.add(x)); }, toggle() {}, contains: () => false };
    const c = vm.createContext({ localStorage: { getItem: (k) => (k === "micartera_v3" ? guardado : null) }, document: { documentElement: { classList, setAttribute() {} }, activeElement: null },
      innerWidth: 400, innerHeight: 800, navigator: { userAgent: "Android", platform: "", maxTouchPoints: 5 }, matchMedia: () => ({ matches: false }), addEventListener() {} });
    c.window = c; vm.runInContext(html.slice(a + 8, z), c);
    assert.equal([...puestas].join(" "), quiere, String(guardado));
  }
});

test("al esconder la app sale todo en el acto, aunque una de ellas falle", async () => {
  const e = await abre();
  e.posa(); e.avisa("touchstart", { touches: [1] });
  e.pide("cuentas"); e.c.mcEnCalma(() => { throw new Error("rota"); }); e.pide("gastos");
  await e.va(500); assert.deepEqual(e.sale, []);
  e.c.document.hidden = true;
  assert.throws(() => e.avisa("visibilitychange"), /rota/);
  await e.va(60);
  assert.deepEqual(e.sale.map((x) => x[0]), ["cuentas", "gastos"]);
});

/* El envoltorio REAL de la nube. Lo bajado (estado y gastos) mira al llegar de quién es; la lista de bancos y el acuse no
   esperan a que pare, porque quien los pide puede haberse ido o ser ya otra cuenta (Chatin, 25/12/2026). */
test("con él deslizando solo espera lo que se baja; los bancos y el acuse llegan en el acto, también si fallan", async () => {
  const nucleo = read("src/modules/00-core.js"), a = nucleo.indexOf('(function(){\n  const alVuelo='), z = nucleo.indexOf("\n})();", a) + 6;
  assert.ok(a >= 0 && z > a, "no se encontró el envoltorio de la nube");
  for (const falla of [false, true]) {
    const e = await abre(), sale = [], c = e.c; e.posa(); e.toca();
    const todas = ["pullState", "pullExpenses", "pushState", "bankLinks"];
    c.cloud = Object.fromEntries(todas.map((n) => [n, () => (falla ? Promise.reject(new Error(n)) : Promise.resolve(n))]));
    vm.runInContext(nucleo.slice(a, z), c);
    todas.forEach((n) => c.cloud[n]().then((v) => sale.push(v), (x) => sale.push(x.message)));
    await e.va(50); assert.deepEqual(sale.slice().sort(), ["bankLinks", "pushState"], falla ? "fallando" : "bien");
    await e.va(2000); assert.deepEqual(sale.slice().sort(), ["bankLinks", "pullExpenses", "pullState", "pushState"]);
  }
});

test("la puerta de Inicio y los huecos libres esperan a la calma", () => {
  const nucleo = read("src/modules/00-core.js"), carga = read("src/shell.html");
  assert.match(carga, /window\.__mcVuelo=2;\s*try\{ dispatchEvent\(new Event\("mc-suelo"\)\);/);
  assert.match(read("src/modules/03-tab-dash.js"), /window\.addEventListener\("mc-posada", on\);/);
  const idle = nucleo.slice(nucleo.indexOf("function mcScheduleIdle("), nucleo.indexOf("var _mcGastosActive="));
  assert.match(idle, /const e=mcEnTierra\(\);\s*if\(e\) e\.then/);
});
