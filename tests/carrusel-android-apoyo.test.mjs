/* El reloj impone aquí el orden de entrada y de dibujo. La posición que acaba
   presentando Chromium se comprueba por separado en carrusel-al-dedo y en el
   banco óptico. No dependemos de que la pantalla del PC funcione a 120 Hz. */
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { test } from "node:test";
import assert from "node:assert/strict";

const main = readFileSync(new URL("../src/modules/11-app-main.js", import.meta.url), "utf8");
const inicio = main.indexOf("function mcCarruselAndroid(");
assert.ok(inicio >= 0);
const fuente = main.slice(inicio, main.indexOf("\n}", inicio) + 2);
const nada = () => {};

function carril(t, { pausa = 80, barra = false, recuperacion = null, freno = 0, agrupado = false } = {}) {
  const eventos = {}, dibujos = [], paradas = [];
  let ahora = 0, vigila, destinoPendiente = null;
  const el = {
    children: Array.from({length: 4}, () => ({style: {}})),
    style: {}, classList: { add: nada, remove: nada }, scrollLeft: 360, scrollTop: 140,
    querySelector() { return this.children[1]; },
    addEventListener(tipo, f) { eventos[tipo] = f; },
    removeEventListener: nada,
    scrollTo({left, top, behavior}) {
      destinoPendiente = behavior === "smooth" ? left : null;
      if (behavior === "instant") {
        paradas.push([left, top]);
        this.scrollLeft = left;
        if (top != null) this.scrollTop = top;
      }
    }
  };
  const crea = runInNewContext("(" + fuente + ")", {
    window: { addEventListener: nada, removeEventListener: nada },
    performance: { now: () => ahora },
    ResizeObserver: class { observe() {} disconnect() {} },
    getComputedStyle: () => ({width: "360px"}),
    setTimeout(f) { vigila = f; return 1; }, clearTimeout: nada, cancelAnimationFrame: nada,
    requestAnimationFrame: f => dibujos.push(f),
    mcAnchoGesto: w => w, mcReduced: () => false, mcEsAncho: () => false
  });
  const control = crea(el, 1, nada, nada, nada, nada);
  t.after(() => control.cerrar());
  const dedo = (type, x, ms) => {
    const p = {clientX: x, clientY: 210};
    ahora = Math.max(ahora, ms);
    eventos[type]({type, timeStamp: ms, touches: type === "touchend" ? [] : [p], changedTouches: [p]});
  };
  const avanza = x => { el.scrollLeft = x; eventos.scroll(); };
  if (barra) control.ir(2, true);
  else {
    dedo("touchstart", 312, 0);
    avanza(452);
    dedo("touchmove", 205, 84);
    if (agrupado) dedo("touchmove", 193, 90 + freno);
    dedo("touchend", agrupado ? 193 : 205, 90 + freno);
  }
  if (recuperacion) {
    // No hubo otro scroll desde que se levantó el dedo. La tarea de rescate
    // se ejecuta justo antes de la siguiente pulsación.
    ahora = 187;
    vigila();
    assert.equal(destinoPendiente, 720);
    if (recuperacion === "en curso") avanza(477);
  } else avanza(510);
  const comienzo = 90 + freno + pausa;
  dedo("touchstart", 284, comienzo);
  const dibuja = (ms, retraso = 0) => {
    ahora = comienzo + ms + retraso;
    for (const f of dibujos.splice(0)) f(comienzo + ms);
  };
  dibuja(1);
  return {el, paradas, avanza, dibuja, cerrar: control.cerrar,
    pendiente: () => destinoPendiente, sigue: () => dedo("touchmove", 258, comienzo + 8)};
}

test("un movimiento pendiente entre dos turnos rápidos no se toma por un apoyo", t => {
  const c = carril(t);
  c.dibuja(9.33);
  c.sigue();
  c.dibuja(17.67);
  assert.deepEqual(c.paradas, []);
  assert.notEqual(c.el.style.overflowX, "hidden");
});

test("si se queda quieto se sujeta en la última posición, conservando la altura", t => {
  const c = carril(t);
  c.dibuja(9.33);
  c.avanza(519);
  c.dibuja(17.67);
  assert.deepEqual(c.paradas, [[519, 140]]);
  c.avanza(525); // El anclaje anterior siguió pese a pedirle que se detuviera.
  assert.deepEqual(c.paradas, [[519, 140], [525, 140]]);
});

test("la barra, la pausa antes de soltar y el toque inmediato conservan la parada en dos turnos", t => {
  for (const opciones of [{barra: true}, {freno: 112}, {pausa: 3}]) {
    const c = carril(t, opciones);
    c.dibuja(9.33);
    assert.deepEqual(c.paradas, [[510, 140]]);
  }
});

test("a 60 Hz solo se da un turno extra si el segundo llega tarde", t => {
  const c = carril(t);
  c.dibuja(17.67);
  assert.deepEqual(c.paradas, [[510, 140]]);
  const tarde = carril(t);
  tarde.dibuja(17.67, 25);
  assert.deepEqual(tarde.paradas, []);
  tarde.avanza(541);
  tarde.dibuja(51);
  assert.deepEqual(tarde.paradas, [[541, 140]]);
});

test("si se desmonta el carril con la parada pendiente, no se escribe la posición", t => {
  const c = carril(t);
  c.dibuja(9.33);
  const antes = c.paradas.length;
  c.cerrar();
  c.dibuja(17.67);
  assert.equal(c.paradas.length, antes);
});

test("si se cruza la recuperación con el nuevo dedo se cancela antes de moverlo", t => {
  const c = carril(t, {recuperacion: "pendiente", pausa: 98});
  c.sigue();
  c.dibuja(17.67);
  assert.equal(c.pendiente(), null);
  assert.equal(c.el.scrollLeft, 452);
  assert.notEqual(c.el.style.overflowX, "hidden");
});

test("si la recuperación ya se está moviendo, al tocar no se reimpone una lectura anterior", t => {
  const c = carril(t, {recuperacion: "en curso", pausa: 150});
  c.sigue();
  c.dibuja(17.67);
  assert.deepEqual(c.paradas, []);
  assert.equal(c.el.scrollLeft, 477);
});

test("la última muestra agrupada con el final no oculta una pausa del dedo", t => {
  const c = carril(t, {freno: 112, agrupado: true});
  c.dibuja(9.33);
  assert.deepEqual(c.paradas, [[510, 140]]);
});
