/* El reloj impone aquí el orden de entrada y de dibujo. La posición que acaba
   presentando Chromium se comprueba por separado en carrusel-al-dedo y en el
   banco óptico. No dependemos de que la pantalla del PC funcione a 120 Hz. */
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { test } from "node:test";
import assert from "node:assert/strict";

const main = readFileSync(new URL("../src/modules/11-app-main.js", import.meta.url), "utf8");
const android = readFileSync(new URL("../src/lazy/carrusel-android.js", import.meta.url), "utf8");
const inicio = main.indexOf("function mcTacto(");
const filas = android.indexOf("function mcFilasAndroid(");
const carrusel = android.indexOf("function mcCarruselAndroid(");
assert.ok(inicio >= 0 && filas >= 0 && carrusel > filas);
const fuente = "(()=>{" + main.slice(inicio, main.indexOf("\n}", inicio) + 2)
  + android.slice(filas, android.indexOf("\n}", carrusel) + 2) + "\nreturn mcCarruselAndroid;})()";
const nada = () => {};

function carril(t, { pausa = 80, barra = false, recuperacion = null, freno = 0, agrupado = false, primerCuadro = 1, detenido = false, reanuda = false, retoca = true, viajando = false, atrasado = false, corto = false } = {}) {
  const eventos = {}, dibujos = [], paradas = [];
  let ahora = 0, vigila, vence, destinoPendiente = null, renovaciones = 0;
  const el = {
    children: Array.from({length: 4}, () => ({style: {}, scrollTop: 0, setAttribute: nada, removeAttribute: nada})),
    style: { set display(v) { if (v === "block") renovaciones++; } }, classList: { add: nada, remove: nada }, scrollLeft: 360, scrollTop: 140,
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
    setTimeout(f, ms) { vigila = f; vence = ahora + ms; return 1; }, clearTimeout: nada, cancelAnimationFrame: nada,
    requestAnimationFrame: f => dibujos.push(f),
    mcAnchoGesto: w => w, mcReduced: () => false, mcEsAncho: () => false
  });
  const control = crea(el, 1, nada, nada, nada, nada);
  t.after(() => control.cerrar());
  const dedo = (type, x, ms, y = 210) => {
    const p = {clientX: x, clientY: y};
    ahora = Math.max(ahora, ms);
    eventos[type]({type, timeStamp: ms, touches: type === "touchend" ? [] : [p], changedTouches: [p],
      target: {closest: () => null}});
  };
  const avanza = x => { el.scrollLeft = x; eventos.scroll(); };
  if (barra) control.ir(2, true);
  else {
    dedo("touchstart", 312, 0);
    avanza(corto ? 408 : 452);
    dedo("touchmove", corto ? 253 : 205, 84);
    // Ejecutar el temporizador si le ha dado tiempo a vencer antes de levantar.
    if (detenido && vence <= 90 + freno) {
      ahora = vence;
      vigila();
      assert.equal(el.style.scrollSnapType, "none");
    }
    if (atrasado) {
      // Se entregan juntas dos muestras. La primera se tomó ANTES de que
      // venciera el temporizador, aunque el hilo principal la recibió después.
      ahora = 90 + freno;
      dedo("touchmove", 199, 88);
      assert.equal(el.style.scrollSnapType, "none");
    }
    if (reanuda) {
      dedo("touchmove", 198, 70 + freno);
      // Esta muestra aún podría llegar agrupada con el final. El siguiente
      // movimiento confirma que el dedo ha vuelto a deslizar.
      assert.equal(el.style.scrollSnapType, "none");
      dedo("touchmove", 190, 83 + freno);
      assert.equal(el.style.scrollSnapType, "");
    }
    if (agrupado) {
      dedo("touchmove", 193, 90 + freno);
      if (detenido) assert.equal(el.style.scrollSnapType, "none");
    }
    dedo("touchend", reanuda ? 190 : agrupado ? 193 : 205, 90 + freno);
  }
  if (recuperacion) {
    // Vence el plazo sin que haya llegado otro desplazamiento al hilo de JS.
    // La última posición del compositor puede llegar antes del siguiente dibujo.
    ahora = 187;
    vigila();
    const avanzaAntes = recuperacion === "posición en cola";
    const desmonta = recuperacion === "se desmonta";
    if (avanzaAntes) avanza(543);
    if (desmonta) control.cerrar();
    for (const f of dibujos.splice(0)) f(ahora);
    assert.equal(destinoPendiente, avanzaAntes || desmonta ? null : 720);
    if (recuperacion === "en curso") avanza(477);
  } else avanza(510);
  const comienzo = 90 + freno + pausa;
  if (viajando) {
    // Dejar que arranque el ajuste de la pasada anterior antes de volver a tocar.
    for (const ms of [8, 24]) {
      ahora = 90 + freno + ms;
      for (const f of dibujos.splice(0)) f(ahora);
    }
    assert.equal(destinoPendiente, 720);
    avanza(532);
  }
  if (retoca) dedo("touchstart", 284, comienzo);
  const dibuja = (ms, retraso = 0) => {
    ahora = comienzo + ms + retraso;
    for (const f of dibujos.splice(0)) f(comienzo + ms);
  };
  if (primerCuadro != null) dibuja(primerCuadro);
  return {el, dedo, paradas, avanza, dibuja, cerrar: control.cerrar,
    renovaciones: () => renovaciones,
    pasaSinScroll(sentido, posicion) {
      dedo("touchstart", 183, 166);
      // Se actualiza la lectura del viaje anterior antes de recibir su scroll.
      el.scrollLeft = posicion;
      dedo("touchmove", 183 - 113 * sentido, 231);
      dedo("touchend", 183 - 113 * sentido, 237);
    },
    // El reloj avanza durante una tarea, pero todavía no se pueden disparar temporizadores.
    ocupadoHasta(ms) { ahora = comienzo + ms; },
    esperaHasta(ms) {
      ahora = comienzo + ms;
      if (vigila && vence <= ahora) {
        const f = vigila;
        vigila = null;
        f();
      }
    },
    invierte: (ms = 11) => dedo("touchmove", 359, comienzo + ms),
    acabaX: () => dedo("touchend", 359, comienzo + 82),
    fin: () => eventos.scrollend(),
    baja: (ms = 25) => dedo("touchmove", 280, comienzo + ms, 197),
    suelta: () => dedo("touchend", 280, comienzo + 92, 40),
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

test("al llegar otra posición antes del dibujo no se ordena recuperar una página que sigue avanzando", t => {
  const c = carril(t, {recuperacion: "posición en cola", pausa: 98});
  c.sigue();
  c.dibuja(17.67);
  assert.equal(c.pendiente(), null);
  assert.equal(c.el.scrollLeft, 543);
  assert.deepEqual(c.paradas, []);
});

test("desmontar después de vencer el plazo de recuperación cancela la última comprobación", t => {
  const c = carril(t, {recuperacion: "se desmonta", retoca: false, pausa: 101});
  c.dibuja(17.67);
  assert.equal(c.pendiente(), null);
});

function verificaAnclajeDeSalida(t, inicial, leida = 720) {
  for (const sentido of [-1, 1]) {
    const c = carril(t, {retoca: false, pausa: 0});
    c.avanza(inicial);
    c.pasaSinScroll(sentido, leida);
    const origen = c.el.children[2].style;
    assert.equal(origen.scrollSnapAlign, "");
    c.avanza(leida);
    assert.equal(origen.scrollSnapAlign, "");
    c.fin(); // El fin anterior no debe ordenar un viaje desde la X antigua.
    assert.equal(c.pendiente(), null);
    c.avanza(720 + 22 * sentido);
    assert.equal(origen.scrollSnapAlign, "none");
    const meta = 2 + sentido;
    assert.equal(c.el.children[meta].style.scrollSnapAlign, "");
    c.avanza(360 * meta);
    c.fin();
    assert.equal(c.el.scrollLeft, 360 * meta);
    assert.equal(c.el.style.overflowX, "");
  }
}

test("al llegar el segundo final antes de la primera posición se mantiene el anclaje de salida", t => {
  verificaAnclajeDeSalida(t, 720); // Ya en Plan, pendiente de scrollend.
});

test("si se llega a Plan mientras el dedo cambia de dirección se mantiene el anclaje de salida", t => {
  // A 78 px de llegar se sujeta el viaje. A 6 px ya se deja terminar.
  for (const inicial of [642, 714]) verificaAnclajeDeSalida(t, inicial);
});

test("a pocos píxeles de llegar tampoco se retira la salida sin un nuevo movimiento", t => {
  verificaAnclajeDeSalida(t, 714, 714);
});

// Con una tarea de 50 ms, el primer touchmove llegó cuando Blink leía
// 713 px de la ida. El compositor ya había llegado a 720 y volvía por
// 694 px. Retirar aquí el anclaje de Plan dibujó la siguiente imagen en
// 308 px. Repetir ambos órdenes de entrega y el caso simétrico.
for (const sentido of [-1, 1]) {
  const destino = 2 + sentido;
  for (const suelta of [false, true]) {
    test("el avance pendiente de la ida no quita el anclaje de Plan " + (suelta ? "al soltar" : "durante el gesto") + " hacia " + destino, t => {
      const c = carril(t, {retoca: false, pausa: 0});
      c.avanza(720 + 29 * sentido);
      c.dedo("touchstart", 183, 166);
      const origen = c.el.children[2].style;
      c.el.scrollLeft = 720 + 7 * sentido;
      c.ocupadoHasta(135);
      c.dedo("touchmove", 183 - 16 * sentido, 191);
      c.dedo("touchmove", 183 - 51 * sentido, 224);
      if (suelta) c.dedo("touchend", 183 - 91 * sentido, 225);
      assert.equal(origen.scrollSnapAlign, "", "el dedo se invirtió pero la página aún no");
      c.avanza(720 + 4 * sentido);
      assert.equal(origen.scrollSnapAlign, "", "sigue llegando el viaje anterior");
      c.avanza(720);
      c.fin();
      assert.equal(origen.scrollSnapAlign, "");
      assert.equal(c.pendiente(), null);
      c.avanza(720 + 26 * sentido);
      assert.equal(origen.scrollSnapAlign, "none", "se confirma la nueva dirección");
      assert.equal(c.el.children[destino].style.scrollSnapAlign, "");
      if (!suelta) c.dedo("touchend", 183 - 91 * sentido, 256);
      c.avanza(destino * 360);
      c.fin();
      assert.equal(c.el.scrollLeft, 360 * destino);
      assert.equal(c.el.style.overflowX, "");
    });
  }
}

// Se encadenaron Inicio, Gastos, Plan y Cartera sin esperar a cada centro.
// En el tercer gesto la página pasó de 542 a 625 px con el dedo puesto.
// Conservar la parada de Plan (720) durante todo el arrastre impidió llegar
// a Cartera (1080). Al invertir el dedo, la página pasó de largo hacia Gastos.
for (const sentido of [-1, 1]) {
  const destino = 2 + sentido;
  for (const agrupado of [false, true]) {
    test("al encadenar desde lejos se prepara la parada " + destino + (agrupado ? " al soltar" : " durante el arrastre"), t => {
      const c = carril(t, {retoca: false, pausa: 0});
      const falta = distancia => 720 - sentido * distancia;
      c.avanza(falta(178));
      c.dedo("touchstart", 180, 166);
      const origen = c.el.children[2].style;
      assert.equal(origen.scrollSnapAlign, "", "el apoyo no decide la página");
      if (!agrupado) {
        c.dedo("touchmove", 180 - 37 * sentido, 190);
        assert.equal(origen.scrollSnapAlign, "", "aún falta la primera posición");
        c.avanza(falta(165));
        c.dedo("touchmove", 180 - 75 * sentido, 209);
        c.avanza(falta(131));
      }
      c.el.scrollLeft = falta(95);
      if (agrupado) c.dedo("touchend", 180 - 119 * sentido, 250);
      else c.dedo("touchmove", 180 - 106 * sentido, 228);
      assert.equal(origen.scrollSnapAlign, "none", "se sigue en la misma dirección desde lejos");
      assert.equal(c.el.children[destino].style.scrollSnapAlign, "");
      if (!agrupado) c.dedo("touchend", 180 - 119 * sentido, 250);
      c.avanza(720);
      assert.equal(origen.scrollSnapAlign, "none", "pasar por Plan no cancela la nueva parada");
      c.avanza(destino * 360);
      c.fin();
      assert.equal(c.el.scrollLeft, destino * 360);
      assert.equal(c.el.style.overflowX, "");
    });
  }
}

test("la vuelta puede empezar antes de que Plan llegue al centro", t => {
  const c = carril(t, {retoca: false, pausa: 0});
  c.avanza(642);
  c.dedo("touchstart", 120, 166);
  c.el.scrollLeft = 677;
  c.dedo("touchmove", 172, 208);
  c.avanza(686);
  assert.equal(c.el.children[2].style.scrollSnapAlign, "", "todavía avanza la ida");
  c.avanza(685.5);
  assert.equal(c.el.children[2].style.scrollSnapAlign, "", "un redondeo no cuenta como avance");
  c.avanza(661);
  assert.equal(c.el.children[2].style.scrollSnapAlign, "none", "se vuelve aunque no se hayan cruzado los 642 px");
  assert.equal(c.el.children[1].style.scrollSnapAlign, "");
  c.dedo("touchend", 222, 243);
  c.avanza(360);
  c.fin();
  assert.equal(c.el.scrollLeft, 360);
  assert.equal(c.el.style.overflowX, "");
});

test("al encadenar dos idas se confirma la siguiente página al salir de Plan", t => {
  const c = carril(t, {retoca: false, pausa: 0});
  c.avanza(690);
  c.dedo("touchstart", 254, 166);
  c.el.scrollLeft = 713;
  c.dedo("touchmove", 216, 206);
  const origen = c.el.children[2].style;
  assert.equal(origen.scrollSnapAlign, "", "el avance hasta 713 px aún era de la primera pasada");
  c.avanza(720);
  assert.equal(origen.scrollSnapAlign, "");
  c.avanza(750);
  assert.equal(origen.scrollSnapAlign, "none", "se confirma el viaje a Cartera");
  assert.equal(c.el.children[3].style.scrollSnapAlign, "");
  c.dedo("touchend", 158, 252);
  c.avanza(1080);
  c.fin();
  assert.equal(c.el.scrollLeft, 1080);
  assert.equal(c.el.style.overflowX, "");
});

// Una vuelta de Gastos a Inicio se reconoció tras 58,47 ms de apoyo.
// Se repite en Plan para dejar sitio a ambos lados. En esos 58 ms llegaron
// dos avisos más de la ida, que juntos apenas movieron 8 px la página.
function apoyoAlFinalDeLaInercia(t, ultimo = 693) {
  const c = carril(t, {pausa: 337.5, retoca: false, primerCuadro: null});
  c.avanza(677);
  c.dedo("touchstart", 284, 427.5);
  c.avanza(681);
  c.dibuja(4.6);
  c.avanza(685);
  c.dibuja(21.4);
  assert.deepEqual(c.paradas, [[685, 140]]);
  c.ocupadoHasta(38.4);
  c.avanza(689);
  c.ocupadoHasta(55);
  c.avanza(ultimo);
  return c;
}

test("un avance residual pequeño deja pasar la vuelta reconocida a los 58 ms", t => {
  const c = apoyoAlFinalDeLaInercia(t);
  c.invierte(58.5);
  c.avanza(687);
  assert.equal(c.renovaciones(), 0, "rehacer la caja descarta la primera posición nueva");
  c.acabaX();
  c.avanza(360);
  c.fin();
  assert.equal(c.el.scrollLeft, 360);
  assert.equal(c.el.style.overflowX, "");
});

test("se puede bajar tras dos avisos pequeños al final de la inercia", t => {
  const c = apoyoAlFinalDeLaInercia(t);
  c.baja(58.5);
  c.dibuja(69);
  c.el.scrollTop = 90;
  c.suelta();
  assert.equal(c.renovaciones(), 0);
  assert.equal(c.el.children[1].scrollTop, 140);
  assert.equal(c.el.scrollTop, 90);
  assert.equal(c.el.scrollLeft, 720);
});

test("si se mantiene el apoyo, incluso un avance pequeño vuelve a detener la inercia", t => {
  const c = apoyoAlFinalDeLaInercia(t, 691);
  assert.equal(c.renovaciones(), 0);
  c.ocupadoHasta(73);
  c.avanza(693);
  assert.equal(c.renovaciones(), 1);
  assert.deepEqual(c.paradas, [[685, 140], [693, 140]]);
  c.suelta();
  assert.equal(c.pendiente(), 720);
});

test("el último avance de la inercia antes de sujetar no cuenta como avance del nuevo gesto", t => {
  for (const primerCuadro of [1, 21]) {
    const c = carril(t, {primerCuadro, pausa: 282});
    c.avanza(677);
    c.dibuja(primerCuadro + 16.67);
    assert.equal(c.paradas.at(-1)[0], 677);
    // El navegador ya detuvo la X. La inversión llega antes de que haya
    // un solo desplazamiento nuevo, incluso si se repite el aviso de scroll.
    c.invierte(46);
    const origen = c.el.children[2].style;
    assert.equal(origen.scrollSnapAlign, "");
    c.acabaX();
    assert.equal(origen.scrollSnapAlign, "");
    c.avanza(677);
    c.fin();
    assert.equal(origen.scrollSnapAlign, "");
    c.avanza(653);
    assert.equal(origen.scrollSnapAlign, "none");
    assert.equal(c.el.children[1].style.scrollSnapAlign, "");
    c.avanza(360);
    c.fin();
    assert.equal(c.el.style.overflowX, "");
  }
});

function vueltaEnEspera(t) {
  const c = carril(t, {primerCuadro: 1, pausa: 282});
  c.avanza(698);
  c.dibuja(18);
  c.invierte(46);
  c.acabaX();
  // La inercia anterior llega al centro incluso después de levantar.
  c.dibuja(98);
  c.avanza(720);
  c.fin();
  return c;
}

test("si se detiene en la salida tras invertir en marcha, la siguiente comprobación ya puede ayudar", t => {
  const c = vueltaEnEspera(t);
  c.esperaHasta(128);
  assert.equal(c.pendiente(), null); // Antes de entregar los eventos de ese dibujo.
  c.dibuja(133);
  assert.equal(c.pendiente(), 360);
  assert.equal(c.el.scrollLeft, 720); // Se pide un viaje, sin saltar al destino.
  // El nuevo viaje dispone de todo el margen antes de volver a intervenir.
  c.esperaHasta(170);
  c.dibuja(180);
  assert.equal(c.el.scrollLeft, 720);
  c.avanza(360);
  c.fin();
  assert.equal(c.el.style.overflowX, "");
});

test("si la primera X llega al dibujar, la inversión sigue en manos del navegador", t => {
  const c = vueltaEnEspera(t);
  c.esperaHasta(128);
  c.avanza(667);
  c.dibuja(133);
  c.esperaHasta(170);
  c.dibuja(180);
  assert.equal(c.pendiente(), null);
  assert.equal(c.el.scrollLeft, 667);
  assert.equal(c.el.children[2].style.scrollSnapAlign, "none");
});

test("la última muestra agrupada con el final no oculta una pausa del dedo", t => {
  const c = carril(t, {freno: 112, agrupado: true});
  c.dibuja(9.33);
  assert.deepEqual(c.paradas, [[510, 140]]);
});

function primeraBajada(t, primerCuadro) {
  // Se entrega con la suelta una muestra tomada 44 ms después de la anterior.
  // El siguiente dedo toca en plena inercia. Chrome reconoce la bajada entre
  // 33 y 43 ms después del contacto, cuando ya ha recibido la caja de la lista.
  const c = carril(t, {freno: 38, agrupado: true, pausa: 36, primerCuadro});
  const antes = c.renovaciones();
  c.dibuja(primerCuadro + 16.67);
  if (primerCuadro < 12) {
    // Con el primer periodo incompleto, el aviso de otro avance de la
    // inercia tampoco puede destruir la caja que ya tiene el nuevo dedo.
    c.dibuja(primerCuadro + 33.33);
    c.avanza(548);
  }
  c.baja(43);
  assert.equal(c.renovaciones(), antes);
  assert.equal(c.el.children[1].scrollTop, 140);
  c.el.scrollTop = 90;
  c.suelta();
  assert.equal(c.el.scrollLeft, 720);
  assert.equal(c.el.scrollTop, 90);
}

for (const agrupado of [true,false]) test("si sigue llegando inercia tras la suelta, el apoyo para en la última X y aún deja bajar" + (agrupado ? " al agrupar" : " con impulso"), t => {
  const freno = agrupado ? 38 : 0;
  const c = carril(t, {freno, agrupado, pausa:40, primerCuadro:null, retoca:false});
  // La inercia no terminó al entregar la última muestra. La X acaba de llegar
  // y el siguiente dedo aún no ha elegido el eje. No esperar al segundo dibujo.
  c.ocupadoHasta(-8);
  c.avanza(548);
  c.dedo("touchstart", 284, 130 + freno);
  assert.deepEqual(c.paradas, [[548, 140]]);
  assert.equal(c.renovaciones(), 1);
  assert.notEqual(c.el.style.overflowX, "hidden");
  c.dibuja(16);
  c.dibuja(33);
  assert.equal(c.paradas.length, 1);
  c.baja(57);
  assert.equal(c.el.children[1].scrollTop, 140);
  c.el.scrollTop = 90;
  c.suelta();
  assert.equal(c.el.scrollLeft, 720);
  assert.equal(c.el.scrollTop, 90);
});

test("el segundo dibujo no quita la lista al dedo que empieza a bajar", t => {
  primeraBajada(t, 15);
});

test("el último paso de la inercia tampoco quita la lista al dedo que empieza a bajar", t => {
  primeraBajada(t, 6);
});

test("dos cuadros de espera y después vertical conservan la caja que recibió el dedo", t => {
  const c = carril(t);
  c.dibuja(17.67);
  assert.deepEqual(c.paradas, [[510, 140]]);
  c.avanza(511);
  c.baja();
  assert.equal(c.renovaciones(), 0);
  assert.equal(c.el.scrollLeft, 720);
  assert.equal(c.el.children[1].scrollTop, 140);
  // El compositor ya puede empujar la lista nueva. Al soltar, ni se borra
  // lo que avanzó ni queda el carrusel bloqueado en esa pestaña.
  c.el.scrollTop = 90;
  c.suelta();
  assert.equal(c.el.scrollTop, 90);
  assert.equal(c.el.style.overflowX, "");
});

test("si el anclaje corre con el dedo quieto se detiene una sola vez en la posición más reciente", t => {
  const c = carril(t);
  c.dibuja(17.67);
  assert.equal(c.renovaciones(), 0);
  c.avanza(517);
  assert.equal(c.renovaciones(), 1);
  assert.deepEqual(c.paradas, [[510, 140], [517, 140]]);
  c.avanza(518);
  assert.equal(c.renovaciones(), 1);
});

test("al retomar nada más soltar se pide la parada sin anticipar una renovación", t => {
  for (const opciones of [{pausa: 3}, {freno: 112, pausa: 29}]) {
    const c = carril(t, opciones);
    c.dibuja(17.67);
    assert.deepEqual(c.paradas, [[510, 140]]);
    c.baja();
    assert.equal(c.renovaciones(), 0);
    c.suelta();
  }
});

test("si ya pasaron dos periodos completos, la parada del anclaje es inmediata", t => {
  const c = carril(t, {primerCuadro: 21});
  c.avanza(521);
  c.dibuja(37.67);
  assert.deepEqual(c.paradas, [[521, 140]]);
  assert.equal(c.renovaciones(), 1);
});

test("tras frenar antes de soltar, un primer turno largo detiene el anclaje sin otro avance", t => {
  for (const pausa of [3, 25, 80]) {
    const c = carril(t, {freno: 112, pausa, primerCuadro: 15});
    c.avanza(552);
    c.dibuja(31.67);
    assert.deepEqual(c.paradas, [[552, 140]]);
    assert.equal(c.renovaciones(), 1);
    c.dibuja(48.33);
    assert.equal(c.renovaciones(), 1);
  }
});

test("si se frena con el dedo puesto se cancela el viaje sin reactivar la parada anterior", t => {
  for (const agrupado of [true, false]) {
    const c = carril(t, {freno: 112, detenido: true, agrupado, pausa: 5});
    assert.equal(c.pendiente(), null);
    assert.equal(c.el.style.scrollSnapType, "none");
    c.dibuja(17.67);
    assert.equal(c.pendiente(), null);
    assert.deepEqual(c.paradas, [[510, 140]]);
    c.baja();
    assert.equal(c.renovaciones(), 0);
    c.el.scrollTop = 90;
    c.suelta();
    assert.equal(c.el.scrollTop, 90);
    assert.equal(c.el.children[1].scrollTop, 140);
  }
});

test("si vuelve a arrastrar después de la pausa conserva el impulso del navegador", t => {
  const c = carril(t, {freno: 112, detenido: true, reanuda: true});
  assert.equal(c.pendiente(), null);
  c.dibuja(9.33);
  c.sigue();
  c.dibuja(17.67);
  assert.deepEqual(c.paradas, []);
  assert.notEqual(c.el.style.overflowX, "hidden");
});

test("cuando se frenó se recibe la última posición antes de completar el viaje", t => {
  for (const cerrar of [false, true]) {
    const c = carril(t, {freno: 112, detenido: true, agrupado: true, pausa: 0, retoca: false});
    assert.equal(c.pendiente(), null);
    c.avanza(516);
    if (cerrar) c.cerrar();
    c.dibuja(17.67);
    assert.equal(c.pendiente(), cerrar ? null : 720);
    assert.equal(c.el.scrollLeft, 516);
    assert.equal(c.renovaciones(), 0);
  }
});

test("la llegada que avanzó justo al apoyar se corta en ese mismo turno y deja bajar", t => {
  const c=carril(t,{freno:112,detenido:true,viajando:true,pausa:25,primerCuadro:null});
  // El compositor acaba de entregar 532. Pedirle la misma X sin cortar su
  // animación aún dejaba pasar otro paso entre el contacto y el primer dibujo.
  assert.equal(c.pendiente(),null);
  assert.equal(c.renovaciones(),1);
  assert.deepEqual(c.paradas,[[532,140]]);
  assert.notEqual(c.el.style.overflowX,"hidden");
  c.baja(25);
  assert.equal(c.el.children[1].scrollTop,140);
  c.el.scrollTop=90;
  c.suelta();
  assert.equal(c.el.scrollLeft,720);
  assert.equal(c.el.scrollTop,90);
});

test("si se invierte un viaje tras frenar, el ajuste anterior deja de empujar durante el arrastre", t => {
  const c = carril(t, {freno: 112, detenido: true, viajando: true, pausa: 40});
  c.invierte();
  c.dibuja(17.67);
  assert.equal(c.pendiente(), null);
  assert.equal(c.el.scrollLeft, 532);
  assert.notEqual(c.el.style.overflowX, "hidden");
  c.avanza(432);
  c.acabaX();
  c.avanza(360);
  c.fin();
  assert.equal(c.el.scrollLeft, 360);
  assert.equal(c.el.scrollTop, 140);
  assert.equal(c.el.style.overflowX, "");
  assert.equal(c.renovaciones(), 0);
});

test("una muestra anterior a la pausa entregada al soltar no vuelve a armar el anclaje", t => {
  const c = carril(t, {freno: 112, detenido: true, agrupado: true, atrasado: true, pausa: 5});
  assert.equal(c.pendiente(), null);
  c.dibuja(17.67);
  assert.deepEqual(c.paradas, [[510, 140]]);
  assert.equal(c.renovaciones(), 0);
});

test("un final de hasta 60 ms conserva el impulso nativo sin ordenar otro viaje", t => {
  for (const final of [32, 44, 60]) {
    const c = carril(t, {freno: final - 6, detenido: true, retoca: false, pausa: 0});
    c.dibuja(17.67);
    assert.equal(c.pendiente(), null);
    assert.notEqual(c.el.style.scrollSnapType, "none");
  }
});

test("si se frenó por velocidad, el movimiento que se quedó en cola tampoco rearma el anclaje", t => {
  const c = carril(t, {corto: true, freno: 112, detenido: true, agrupado: true, atrasado: true, pausa: 5});
  assert.equal(c.pendiente(), null);
  c.dibuja(17.67);
  assert.deepEqual(c.paradas, [[510, 140]]);
});

test("dos avances nuevos después de una pasada corta sí recuperan el anclaje", t => {
  const c = carril(t, {corto: true, freno: 112, detenido: true, reanuda: true, retoca: false, pausa: 0});
  c.dibuja(17.67);
  assert.equal(c.pendiente(), null);
  assert.equal(c.el.style.scrollSnapType, "");
});

test("si la orden de parada no tuvo efecto después de frenar, se corta el avance bajo el dedo", t => {
  for (const viajando of [false, true]) {
    const c = carril(t, {freno: 112, detenido: true, viajando, pausa: viajando ? 64 : 5});
    c.dibuja(17.67);
    assert.equal(c.pendiente(), null);
    const x = c.el.scrollLeft;
    // Un último cuarto de píxel al redondear no justifica reconstruir la caja.
    c.avanza(x + .25);
    assert.equal(c.renovaciones(), 0);
    // El anclaje continúa aunque ya se haya pedido la parada en esa misma X.
    c.avanza(x + 24);
    assert.deepEqual(c.paradas.at(-1), [x + 24, 140]);
    assert.equal(c.renovaciones(), 1);
    c.avanza(x + 26);
    assert.equal(c.renovaciones(), 1);
    c.suelta();
    assert.equal(c.pendiente(), 720);
    assert.equal(c.el.style.overflowX, "");
  }
});

test("el aviso del ajuste anterior no para un nuevo desplazamiento vertical", t => {
  const c = carril(t, {freno: 112, detenido: true, viajando: true, pausa: 64});
  c.dibuja(17.67);
  c.baja();
  c.el.scrollTop = 90;
  c.avanza(548);
  c.suelta();
  assert.equal(c.renovaciones(), 0);
  assert.equal(c.el.scrollLeft, 720);
  assert.equal(c.el.scrollTop, 90);
  assert.equal(c.el.children[1].scrollTop, 140);
});

test("un avance rápido permite preparar el anclaje sin conceder una pasada de 24 px", t => {
  const c = carril(t, {retoca: false});
  c.avanza(720);
  c.fin();
  c.dedo("touchstart", 164, 205);
  c.dedo("touchmove", 188, 230);
  // No retirar la salida sin movimiento real de la página.
  assert.equal(c.el.children[2].style.scrollSnapAlign, "");
  c.avanza(704);
  assert.equal(c.el.children[2].style.scrollSnapAlign, "none");
  assert.equal(c.el.children[1].style.scrollSnapAlign, "");
  assert.equal(c.pendiente(), null);
  c.dedo("touchend", 188, 238);
  assert.equal(c.pendiente(), 720);
});

test("en la misma distancia, un arrastre lento mantiene la parada de salida", t => {
  const c = carril(t, {retoca: false});
  c.avanza(720);
  c.fin();
  c.dedo("touchstart", 164, 205);
  c.avanza(704);
  c.dedo("touchmove", 188, 297);
  assert.equal(c.el.children[2].style.scrollSnapAlign, "");
  c.dedo("touchend", 188, 302);
  assert.equal(c.pendiente(), 720);
});

test("si se invierte antes de cruzar el umbral, prevalece la dirección al levantar", t => {
  const c = carril(t, {retoca: false});
  c.avanza(720);
  c.fin();
  c.dedo("touchstart", 164, 205);
  c.avanza(704);
  c.dedo("touchmove", 188, 230);
  c.avanza(758);
  c.dedo("touchmove", 113, 271);
  c.dedo("touchend", 98, 282);
  assert.equal(c.el.children[3].style.scrollSnapAlign, "");
  assert.equal(c.el.children[1].style.scrollSnapAlign, "none");
  c.fin();
  c.avanza(1080);
  c.fin();
  assert.equal(c.el.scrollLeft, 1080);
  assert.equal(c.pendiente(), null);
});

test("si tras soltar el ajuste vuelve al origen, se corrige antes de saltar de página", t => {
  const c = carril(t, {retoca: false});
  // Mientras sale normalmente o redondea una fracción de px no se pide otro viaje.
  c.avanza(519);
  c.avanza(518.75);
  assert.equal(c.pendiente(), null);
  c.avanza(513);
  assert.equal(c.pendiente(), 720);
  c.avanza(661);
  c.avanza(720);
  assert.equal(c.el.style.overflowX, "");
  assert.equal(c.el.style.scrollSnapType, "");
});

test("al invertir se corrige la vuelta al origen en el otro sentido", t => {
  const c = carril(t);
  c.invierte();
  c.avanza(494);
  c.acabaX();
  c.avanza(486);
  assert.equal(c.pendiente(), null);
  c.avanza(495);
  assert.equal(c.pendiente(), 360);
});

test("el último paso del viaje anterior no se confunde con un retroceso", t => {
  const c = carril(t);
  c.invierte();
  c.acabaX();
  c.avanza(532);
  c.avanza(547);
  assert.equal(c.pendiente(), null);
});

test("al volver desde más allá del centro no se interrumpe el ajuste correcto", t => {
  const c = carril(t, {retoca: false});
  c.avanza(729);
  c.avanza(722);
  c.avanza(720);
  c.fin();
  assert.equal(c.pendiente(), null);
});

test("el dedo puede rectificar la dirección sin que se programe un viaje", t => {
  const c = carril(t);
  c.invierte();
  c.avanza(482);
  c.avanza(502);
  assert.equal(c.pendiente(), null);
});

test("un turno tardío al volver a tocar no destruye la caja de la lista", t => {
  const c = carril(t, {freno: 38, agrupado: true, pausa: 33, primerCuadro: 5});
  // El navegador reconoce la bajada a los 57 ms. Al atender el turno de
  // los 55 ms, JS va 13 ms tarde y aún no ha recibido el movimiento.
  c.dibuja(21.67);
  c.dibuja(38.33);
  c.dibuja(55, 13);
  c.baja(57);
  c.dibuja(71.67);
  assert.equal(c.renovaciones(), 0);
  c.el.scrollTop = 90;
  c.suelta();
  assert.equal(c.el.scrollLeft, 720);
  assert.equal(c.el.scrollTop, 90);
});

test("sin movimiento del dedo se para al vencer el margen de la lista", t => {
  const c = carril(t, {freno: 38, agrupado: true, pausa: 33, primerCuadro: 5});
  c.dibuja(21.67);
  c.dibuja(38.33);
  c.dibuja(55, 13);
  c.dibuja(71.67, 19);
  assert.equal(c.renovaciones(), 1);
  assert.deepEqual(c.paradas, [[510, 140]]);
});

test("el último punto cerca del origen no borra el arco mientras falta el primer scroll", t => {
  for (const final of [164, 168]) {
    const c = carril(t, {retoca: false});
    c.avanza(720);
    c.fin();
    c.dedo("touchstart", 164, 205);
    c.dedo("touchmove", 188, 229);
    c.dedo("touchmove", final, 269);
    c.dedo("touchend", final, 271);
    assert.equal(c.pendiente(), null);
    // El compositor ya cruzó la salida y todavía intenta ir al otro lado.
    c.avanza(726);
    assert.equal(c.pendiente(), 720);
    c.avanza(720);
    c.fin();
    assert.equal(c.el.style.overflowX, "");
  }
});

test("cancelar la pasada termina el impulso pendiente sin perder la altura de la lista", t => {
  const c = carril(t, {retoca: false});
  c.avanza(720);
  c.fin();
  c.el.scrollTop = 683;
  c.dedo("touchstart", 164, 205);
  c.dedo("touchmove", 140, 229);
  c.avanza(730);
  c.dedo("touchend", 140, 231);
  assert.equal(c.pendiente(), 720);
  c.avanza(724);
  c.avanza(720);
  c.fin();
  // El scroll de 24 px llegó al origen pero el compositor podía reanudar
  // el fling al abrir de nuevo el eje horizontal en la misma caja.
  assert.equal(c.renovaciones(), 1);
  assert.equal(c.el.scrollTop, 683);
  assert.equal(c.el.style.overflowX, "");
  // En una lista ya bajada el anclaje se reactiva al siguiente movimiento
  // para que no recupere también la Y de la pestaña anterior.
  assert.equal(c.el.style.scrollSnapType, "none");
  c.dedo("touchstart", 164, 382);
  c.dedo("touchmove", 146, 409);
  assert.equal(c.el.style.scrollSnapType, "");
  assert.equal(c.el.scrollTop, 683);
});

test("sin retraso artificial se conserva la bajada reconocida a los 57 ms", t => {
  const c = carril(t, {freno: 38, agrupado: true, pausa: 33, primerCuadro: 5});
  c.dibuja(21.67);
  c.dibuja(38.33);
  c.dibuja(55);
  c.baja(57);
  c.dibuja(71.67);
  assert.equal(c.renovaciones(), 0);
  assert.equal(c.el.children[1].scrollTop, 140);
  c.el.scrollTop = 90;
  c.suelta();
  assert.equal(c.el.scrollTop, 90);
});

test("un primer dibujo tardío permite detener la página en el segundo turno", t => {
  // El último movimiento se agrupó con la suelta. Al sujetar la inercia
  // el primer aviso de dibujo ya había consumido más de dos turnos cortos.
  for (const [pausa, primerCuadro, x, segundo] of [[224, 24.7, 625, 41.4], [83, 29.5, 677, 46.1]]) {
    const c = carril(t, {freno: 38, agrupado: true, pausa, primerCuadro});
    c.avanza(x);
    c.dibuja(segundo);
    assert.deepEqual(c.paradas, [[x, 140]]);
    assert.equal(c.renovaciones(), 1);
    c.baja(68);
    assert.equal(c.el.children[1].scrollTop, 140);
    c.el.scrollTop = 90;
    c.suelta();
    assert.equal(c.el.scrollTop, 90);
  }
});

test("dos avisos de dibujo casi juntos tras 48 ms de espera ya pueden parar la pasada", t => {
  const c = carril(t, {pausa: 17, primerCuadro: 48.7});
  c.avanza(517);
  c.dibuja(48.8);
  assert.deepEqual(c.paradas, [[517, 140]]);
  assert.equal(c.renovaciones(), 1);
  c.dibuja(65.4);
  assert.equal(c.renovaciones(), 1);
});

test("si al vencer la espera faltan solo 5 px, se frena sin perder la bajada en cola", t => {
  const c = carril(t, {freno: 38, agrupado: true, pausa: 85, primerCuadro: 13.5});
  // En la grabación sintética se llegó a cinco píxeles de la parada.
  // El navegador ya conocía el eje, pero el touchmove llegó cuatro ms tarde.
  c.avanza(676);
  c.dibuja(30.2);
  c.avanza(700);
  c.dibuja(46.8);
  c.avanza(715);
  c.dibuja(63.5, 8);
  assert.deepEqual(c.paradas, [[715, 140]]);
  assert.equal(c.renovaciones(), 0);
  c.baja(65.7);
  assert.equal(c.el.children[1].scrollTop, 140);
  c.el.scrollTop = 90;
  c.suelta();
  assert.equal(c.el.scrollLeft, 720);
  assert.equal(c.el.scrollTop, 90);
});

test("después de dos pausas completas el gesto anterior ya no reserva tiempo para la lista", t => {
  // El navegador puede agrupar el último movimiento con la suelta y
  // seguir anclando la página cuando la pausa de ese dedo ya es antigua.
  const c = carril(t, {freno: 38, agrupado: true, pausa: 207, primerCuadro: 23.4});
  c.avanza(626);
  c.dibuja(40);
  assert.deepEqual(c.paradas, [[626, 140]]);
  assert.equal(c.renovaciones(), 1);
  c.baja(68);
  c.el.scrollTop = 90;
  c.suelta();
  assert.equal(c.el.scrollLeft, 720);
  assert.equal(c.el.scrollTop, 90);
});

test("la vigencia del cambio por velocidad se cuenta desde la muestra aunque JS la reciba tarde", t => {
  const c = carril(t, {retoca: false, pausa: 210});
  c.avanza(720);
  c.fin();
  c.dedo("touchstart", 164, 300);
  c.dedo("touchmove", 146, 324);
  c.avanza(730);
  // A los 83 ms se entregaron los 35 px de los 48 ms. La tarea del hilo
  // principal ya consumió 35 ms de los que quedaban para decidir por velocidad.
  c.ocupadoHasta(83);
  c.dedo("touchmove", 129, 348);
  c.avanza(746);
  c.esperaHasta(92);
  assert.notEqual(c.el.style.scrollSnapType, "none");
  c.esperaHasta(95);
  assert.equal(c.el.style.scrollSnapType, "none");
  c.dedo("touchmove", 122, 438);
  c.dedo("touchend", 122, 439);
  assert.equal(c.pendiente(), 720);
  c.avanza(720);
  c.fin();
  assert.equal(c.renovaciones(), 1);
});

test("si se ejecutó el primer plazo antes de procesar el avance, la pausa sigue vigente", t => {
  const c = carril(t, {retoca: false, pausa: 210});
  c.avanza(720);
  c.fin();
  c.dedo("touchstart", 164, 300);
  c.dedo("touchmove", 146, 324);
  c.avanza(730);
  c.esperaHasta(83);
  assert.equal(c.el.style.scrollSnapType, "none");
  c.dedo("touchmove", 129, 348);
  c.avanza(746);
  c.esperaHasta(92);
  assert.equal(c.el.style.scrollSnapType, "none");
  c.dedo("touchmove", 122, 438);
  c.dedo("touchend", 122, 439);
  assert.equal(c.pendiente(), 720);
  c.avanza(720);
  c.fin();
  assert.equal(c.renovaciones(), 1);
});

test("si el movimiento venció en la cola, levantar a tiempo todavía confirma la pasada", t => {
  const c = carril(t, {retoca: false, pausa: 210});
  c.avanza(720);
  c.fin();
  c.dedo("touchstart", 164, 300);
  c.avanza(730);
  c.esperaHasta(103);
  c.dedo("touchmove", 129, 348);
  c.esperaHasta(105);
  assert.equal(c.el.style.scrollSnapType, "none");
  // Incluso si venció el temporizador, el dedo ya se había levantado.
  c.dedo("touchend", 129, 350);
  assert.equal(c.pendiente(), 1080);
  c.avanza(1080);
  c.fin();
  assert.equal(c.el.style.overflowX, "");
});

test("un primer turno parcial no bloquea la vuelta tras una suelta agrupada antigua", t => {
  for (const [primerCuadro, segundo] of [[-7.3, 9.3], [2.7, 19.3], [12.7, 29.3]]) {
    const c = carril(t, {freno: 38, agrupado: true, pausa: 304, primerCuadro});
    c.avanza(683);
    c.dibuja(segundo);
    c.dibuja(segundo + 16.67);
    assert.deepEqual(c.paradas, []);
    assert.equal(c.el.style.overflowX, "");
    c.invierte(46);
    c.dibuja(segundo + 33.33);
    c.avanza(632);
    c.acabaX();
    c.avanza(360);
    c.fin();
    assert.deepEqual(c.paradas, []);
    assert.equal(c.renovaciones(), 0);
    assert.equal(c.el.style.overflowX, "");
  }
});

test("si el primer turno es parcial también se puede mantener el dedo quieto", t => {
  const c = carril(t, {freno: 38, agrupado: true, pausa: 304, primerCuadro: 2.7});
  c.avanza(663);
  c.dibuja(19.3);
  c.dibuja(36);
  c.dibuja(52.7);
  assert.deepEqual(c.paradas, []);
  c.dibuja(69.3);
  assert.deepEqual(c.paradas, [[663, 140]]);
  assert.equal(c.el.style.overflowX, "hidden");
  c.suelta();
  assert.equal(c.pendiente(), 720);
});

test("al coger una inercia avanzada se puede frenar sin bloquear la primera entrada en X", t => {
  const c = carril(t, {pausa: 304, primerCuadro: 9.5});
  c.avanza(677);
  c.dibuja(26.2);
  assert.deepEqual(c.paradas, [[677, 140]]);
  assert.equal(c.el.style.overflowX, "");
  // El navegador reconoce la inversión antes de que termine la tarea de JS.
  c.esperaHasta(88);
  c.invierte(46);
  c.avanza(610);
  c.acabaX();
  c.avanza(360);
  c.fin();
  assert.equal(c.renovaciones(), 0);
  assert.equal(c.el.style.overflowX, "");
});

// En una vuelta Gastos → Plan → Gastos, el segundo contacto coincidió con
// los últimos 56 px de la ida. Chromium notificó otro avance de 5 px a los
// 43 ms. El movimiento de los 46 ms no llegó a la aplicación hasta los 52.
function vueltaConInercia(t) {
  const c = carril(t, {pausa: 304, retoca: false, primerCuadro: null});
  c.avanza(664);
  c.dedo("touchstart", 284, 394);
  c.avanza(670);
  c.dibuja(8.9, 1.3);
  c.avanza(675);
  c.dibuja(25.5, 1.7);
  assert.deepEqual(c.paradas, [[675, 140]]);
  c.ocupadoHasta(43.47);
  c.avanza(680);
  return c;
}

test("un avance de la inercia antes de la inversión no reconstruye la lista", t => {
  const c = vueltaConInercia(t);
  c.ocupadoHasta(51.82);
  c.invierte(46);
  c.avanza(662);
  c.dibuja(59);
  c.avanza(627);
  c.acabaX();
  assert.equal(c.renovaciones(), 0);
  assert.deepEqual(c.paradas, [[675, 140]]);
  assert.equal(c.el.style.overflowX, "");
  c.avanza(360);
  c.fin();
  assert.equal(c.el.scrollLeft, 360);
  assert.equal(c.el.scrollTop, 140);
});

test("si se empieza a bajar tras la última muestra de la ida se conserva la lista", t => {
  const c = vueltaConInercia(t);
  c.ocupadoHasta(51.82);
  c.baja(46);
  c.dibuja(59);
  c.el.scrollTop = 90;
  c.suelta();
  assert.equal(c.renovaciones(), 0);
  assert.equal(c.el.children[1].scrollTop, 140);
  assert.equal(c.el.scrollLeft, 720);
  assert.equal(c.el.scrollTop, 90);
});

test("dos avances con el nuevo dedo quieto sí detienen una inercia que no cedió", t => {
  const c = vueltaConInercia(t);
  assert.equal(c.renovaciones(), 0);
  c.ocupadoHasta(60.2);
  c.avanza(684);
  assert.equal(c.renovaciones(), 1);
  assert.deepEqual(c.paradas, [[675, 140], [684, 140]]);
  c.suelta();
  assert.equal(c.pendiente(), 720);
});

// Al invertir antes del último avance de la inercia se recibieron dos
// posiciones en 33 ms. La segunda llegó justo antes del movimiento que el
// navegador reconoció a los 41,74 ms y entregó a la aplicación a los 46,59.
function vueltaConPrimerAvisoAnterior(t) {
  const c = carril(t, {pausa: 286, retoca: false, primerCuadro: null});
  c.avanza(622);
  c.dedo("touchstart", 284, 376);
  c.avanza(631);
  c.dibuja(-9.3, 13.7);
  c.avanza(654);
  c.dibuja(7.4, 1.2);
  assert.deepEqual(c.paradas, [[654, 140]]);
  c.ocupadoHasta(26.1);
  c.avanza(660);
  c.ocupadoHasta(41.8);
  c.avanza(666);
  return c;
}

test("dos avisos tempranos de la ida dejan entrar la vuelta que ya empezó", t => {
  const c = vueltaConPrimerAvisoAnterior(t);
  c.ocupadoHasta(46.59);
  c.invierte(41.9);
  c.avanza(652);
  assert.equal(c.renovaciones(), 0);
  assert.deepEqual(c.paradas, [[654, 140]]);
  c.acabaX();
  c.avanza(360);
  c.fin();
  assert.equal(c.el.scrollLeft, 360);
  assert.equal(c.el.scrollTop, 140);
});

test("la primera bajada se conserva tras dos avisos tempranos de la ida", t => {
  const c = vueltaConPrimerAvisoAnterior(t);
  c.ocupadoHasta(46.59);
  c.baja(41.9);
  c.dibuja(58.5);
  c.el.scrollTop = 90;
  c.suelta();
  assert.equal(c.renovaciones(), 0);
  assert.equal(c.el.children[1].scrollTop, 140);
  assert.equal(c.el.scrollTop, 90);
  assert.equal(c.el.scrollLeft, 720);
});

test("si se sigue sujetando la página, el avance posterior sí detiene la inercia", t => {
  const c = vueltaConPrimerAvisoAnterior(t);
  c.ocupadoHasta(58.5);
  c.avanza(671);
  assert.equal(c.renovaciones(), 1);
  assert.deepEqual(c.paradas, [[654, 140], [671, 140]]);
  c.suelta();
  assert.equal(c.pendiente(), 720);
});

test("la vuelta conserva la X tras un intervalo completo de una inercia avanzada", t => {
  const c = carril(t, {pausa: 353.7, retoca: false, primerCuadro: null});
  c.avanza(676);
  c.dedo("touchstart", 284, 443.7);
  c.avanza(681);
  c.dibuja(17.8, 1.8);
  c.avanza(692);
  c.dibuja(34.4, .8);
  assert.deepEqual(c.paradas, [[692, 140]]);
  assert.equal(c.el.style.overflowX, "");
  c.ocupadoHasta(42.53);
  c.invierte(41.9);
  c.avanza(673);
  c.acabaX();
  c.avanza(360);
  c.fin();
  assert.equal(c.renovaciones(), 0);
  assert.equal(c.el.scrollLeft, 360);
  assert.equal(c.el.scrollTop, 140);
});

test("en una inercia reciente dos turnos completos siguen sujetando la página", t => {
  for (const pausa of [24,80,144]) {
    const c = carril(t, {pausa, primerCuadro: 17.8});
    c.avanza(526);
    c.dibuja(34.4, .8);
    assert.deepEqual(c.paradas, [[526, 140]]);
    assert.equal(c.renovaciones(), 1);
    assert.equal(c.el.style.overflowX, "hidden");
  }
});

test("con dos avances se detiene justo a los cuatro turnos cortos si el dedo sigue quieto", t => {
  const c = vueltaConPrimerAvisoAnterior(t);
  c.ocupadoHasta(47.99);
  c.avanza(668);
  assert.equal(c.renovaciones(), 0);
  c.ocupadoHasta(48);
  c.avanza(670);
  assert.equal(c.renovaciones(), 1);
  assert.deepEqual(c.paradas, [[654, 140], [670, 140]]);
});

test("una lectura de la inercia que lleva una tarea de retraso no hace volver la imagen", t => {
  const c = carril(t, {pausa: 370, retoca: false, primerCuadro: null});
  c.avanza(675);
  c.dedo("touchstart", 284, 460);
  c.avanza(681);
  c.dibuja(4.4, 3.7);
  c.avanza(692);
  c.dibuja(21.2, 2.1);
  c.ocupadoHasta(40.5);
  c.avanza(695);
  c.ocupadoHasta(99.9);
  c.avanza(698);
  // El compositor ya va por 706. Llegan los avisos de antes del bloqueo.
  assert.equal(c.renovaciones(), 0);
  assert.deepEqual(c.paradas, [[692, 140]]);
  c.ocupadoHasta(101);
  c.avanza(706);
  assert.equal(c.renovaciones(), 1);
  assert.deepEqual(c.paradas, [[692, 140], [706, 140]]);
});

test("incluso con avisos espaciados tras sujetar, el margen de la medida tardía solo vale una vez", t => {
  const c = vueltaConPrimerAvisoAnterior(t);
  c.ocupadoHasta(90);
  c.avanza(673);
  assert.equal(c.renovaciones(), 0);
  c.ocupadoHasta(140);
  c.avanza(686);
  assert.equal(c.renovaciones(), 1);
  assert.deepEqual(c.paradas, [[654, 140], [686, 140]]);
});

// El primer aviso llegó a los 24,2 ms. A los 42 aún no se había
// entregado el movimiento de los 41,8 ms. En la pantalla sí se veía.
function apoyoConPrimerTurnoLargo(t, primero, segundo, entrega) {
  const c = carril(t, {pausa: 254.88, retoca: false, primerCuadro: null});
  c.avanza(639);
  c.dedo("touchstart", 284, 344.88);
  c.avanza(648);
  c.dibuja(primero, 1.5);
  c.avanza(660);
  c.dibuja(segundo, entrega);
  return c;
}

test("un primer turno de más de 24 ms aún puede adelantarse a la vuelta", t => {
  const c = apoyoConPrimerTurnoLargo(t, 24.2, 40.9, .95);
  assert.equal(c.renovaciones(), 0);
  assert.equal(c.el.style.overflowX, "");
  c.ocupadoHasta(47.57);
  c.invierte(41.8);
  c.avanza(642);
  c.acabaX();
  c.avanza(360);
  c.fin();
  assert.equal(c.el.scrollLeft, 360);
  assert.equal(c.el.scrollTop, 140);
});

// El dedo toca durante una tarea. De los 50,8 ms que marca el segundo
// dibujo, la página pasó los primeros 36,1 ms sin recibir el contacto.
// Siguen llegando avances de la ida, pero el siguiente dedo ya se mueve.
function apoyoRecibidoConRetraso(t, demora = 36.1, segundo = 50.8) {
  const c = carril(t, {pausa: 337.2, retoca: false, primerCuadro: null});
  c.avanza(678);
  c.ocupadoHasta(demora);
  c.dedo("touchstart", 284, 427.2);
  c.avanza(682);
  c.dibuja(34.1, demora - 34.1 + .6);
  c.avanza(694);
  c.dibuja(segundo, 1.2);
  return c;
}

test("un apoyo entregado 36 ms tarde admite la vuelta antes del siguiente dibujo", t => {
  const c = apoyoRecibidoConRetraso(t);
  assert.deepEqual(c.paradas, [[694, 140]]);
  assert.equal(c.renovaciones(), 0, "la vuelta ya está en camino");
  assert.equal(c.el.style.overflowX, "");
  c.invierte(58.5);
  c.avanza(673);
  c.acabaX();
  c.avanza(360);
  c.fin();
  assert.equal(c.el.scrollLeft, 360);
  assert.equal(c.el.scrollTop, 140);
});

test("se puede bajar si el toque llega después de empezar a mover el dedo", t => {
  const c = apoyoRecibidoConRetraso(t, 41.4, 55.9);
  c.baja(58.5);
  c.dibuja(72.5);
  c.el.scrollTop = 218;
  c.suelta();
  assert.equal(c.renovaciones(), 0);
  assert.equal(c.el.children[1].scrollTop, 140);
  assert.equal(c.el.scrollLeft, 720);
  assert.equal(c.el.scrollTop, 218);
});

test("el apoyo entregado tarde también detiene el viaje si el dedo sigue quieto", t => {
  const c = apoyoRecibidoConRetraso(t);
  c.ocupadoHasta(67.5);
  c.avanza(698);
  c.ocupadoHasta(84.2);
  c.avanza(702);
  assert.equal(c.renovaciones(), 1);
  assert.deepEqual(c.paradas, [[694, 140], [702, 140]]);
  c.suelta();
  assert.equal(c.pendiente(), 720);
});

test("el margen de un apoyo tardío se agota tras 48 ms de atención al dedo", t => {
  for (const ms of [83.99, 84]) {
    const c = apoyoRecibidoConRetraso(t, 36, ms);
    assert.equal(c.renovaciones(), ms < 84 ? 0 : 1);
    assert.equal(c.el.style.overflowX, ms < 84 ? "" : "hidden");
  }
});

test("si se empieza a detener tarde también se detiene el segundo contacto quieto", t => {
  const c = apoyoConPrimerTurnoLargo(t, 38.76, 55.4, 1.68);
  assert.equal(c.renovaciones(), 1);
  assert.equal(c.el.style.overflowX, "hidden");
  assert.deepEqual(c.paradas, [[660, 140]]);
  c.suelta();
  assert.equal(c.pendiente(), 720);
});

test("tras un primer turno largo se deja entrar la vuelta antes de los 48 ms", t => {
  for (const ms of [47.99, 48]) {
    const c = apoyoConPrimerTurnoLargo(t, 24.1, ms, .1);
    assert.equal(c.renovaciones(), ms < 48 ? 0 : 1);
    assert.equal(c.el.style.overflowX, ms < 48 ? "" : "hidden");
  }
});

// Se agotó el plazo de la animación del navegador. La aplicación ya había
// pedido terminar el recorrido y llevaba unos 68 ms en marcha al volver a
// tocar. Si se trataba como una inercia de más de 144 ms avanzaba otros 17 px.
function apoyoEnRecuperacion(t) {
  const c = carril(t, {recuperacion: "en curso", pausa: 165, retoca: false, primerCuadro: null});
  c.avanza(629);
  c.dedo("touchstart", 284, 255);
  return c;
}

test("un apoyo sobre la vuelta reanudada detiene la página antes de bajar la lista", t => {
  const c = apoyoEnRecuperacion(t);
  c.avanza(631);
  c.dibuja(25.6, 1.9);
  c.avanza(635);
  c.dibuja(42.2, .7);
  assert.equal(c.renovaciones(), 1);
  assert.equal(c.el.style.overflowX, "hidden");
  assert.deepEqual(c.paradas, [[635, 140]]);
  c.baja(124);
  c.el.scrollTop = 218;
  c.dedo("touchend", 280, 400, 40);
  assert.equal(c.el.scrollLeft, 720);
  assert.equal(c.el.scrollTop, 218);
});

test("en una recuperación con dos avisos rápidos no se espera al impulso ya vencido", t => {
  const c = apoyoEnRecuperacion(t);
  c.dibuja(1);
  c.avanza(632);
  c.dibuja(9.3);
  assert.equal(c.el.style.overflowX, "hidden");
  assert.deepEqual(c.paradas, [[632, 140]]);
  c.baja(12);
  c.el.scrollTop = 217;
  c.suelta();
  assert.equal(c.el.scrollLeft, 720);
  assert.equal(c.el.scrollTop, 217);
});

test("si se invierte antes de detener la recuperación se conserva la vuelta", t => {
  const c = apoyoEnRecuperacion(t);
  c.dibuja(1);
  c.invierte(7);
  c.dibuja(9.3);
  c.avanza(590);
  assert.equal(c.renovaciones(), 0);
  assert.deepEqual(c.paradas, []);
  c.acabaX();
  c.avanza(360);
  c.fin();
  assert.equal(c.el.scrollLeft, 360);
  assert.equal(c.el.scrollTop, 140);
});

test("no se renueva la caja si la dirección ya está confirmada en el siguiente aviso", t => {
  const c = carril(t, {pausa: 304, primerCuadro: 3.2});
  c.avanza(676);
  c.dibuja(19.9);
  c.ocupadoHasta(36.5);
  c.avanza(680);
  c.ocupadoHasta(53.3);
  c.invierte(46);
  c.avanza(657);
  assert.equal(c.renovaciones(), 0);
  c.acabaX();
  c.avanza(360);
  c.fin();
  assert.equal(c.el.scrollTop, 140);
});

test("al bajar mientras aún llega la página, la inercia horizontal no reinicia la altura", t => {
  const c = carril(t, {freno: 38, agrupado: true, pausa: 41, primerCuadro: 14.3});
  c.avanza(548);
  c.dibuja(31);
  c.baja(34);
  // El navegador ya avanzó de 548 a 588 y todavía no lo ha comunicado.
  // Sumar ahora los 172 px hasta el centro la llevaría a 760.
  assert.equal(c.el.scrollLeft, 548);
  assert.equal(c.el.style.overflowX, "hidden");
  assert.equal(c.el.children[1].scrollTop, 140);
  c.el.scrollTop = 19;
  c.avanza(588);
  c.dibuja(47.6);
  c.dibuja(64.3);
  assert.equal(c.el.scrollLeft, 720);
  assert.equal(c.el.scrollTop, 19);
  c.el.scrollTop = 201;
  assert.equal(c.renovaciones(), 0);
  c.suelta();
  assert.equal(c.el.scrollLeft, 720);
  assert.equal(c.el.scrollTop, 201);
  assert.equal(c.el.style.overflowX, "");
  c.dedo("touchstart", 120, 310);
  c.dedo("touchmove", 158, 340);
  assert.equal(c.el.style.scrollSnapType, "");
  c.avanza(693);
  c.dedo("touchend", 158, 342);
  c.avanza(360);
  c.fin();
  assert.equal(c.el.scrollTop, 140);
  assert.equal(c.el.children[2].scrollTop, 201);
});

test("si se empieza a bajar en el borde, se centra sin esperar un scroll vertical", t => {
  const c = carril(t, {freno: 38, agrupado: true, pausa: 41, primerCuadro: 14.3});
  c.avanza(548);
  c.dibuja(31);
  c.baja(34);
  c.avanza(588);
  c.dibuja(47.6);
  assert.equal(c.el.scrollLeft, 588);
  c.dibuja(64.3);
  assert.equal(c.el.scrollLeft, 720);
  assert.equal(c.el.scrollTop, 0);
  c.suelta();
  assert.equal(c.renovaciones(), 0);
  assert.equal(c.el.style.overflowX, "");
});

test("el aviso del borde no devuelve al centro una nueva pasada ni toca la caja cerrada", t => {
  for (const cerrar of [false, true]) {
    const c = carril(t, {freno: 38, agrupado: true, pausa: 41, primerCuadro: 14.3});
    c.avanza(548);
    c.dibuja(31);
    c.baja(34);
    c.dibuja(47.6);
    if (cerrar) c.cerrar();
    else {
      c.suelta();
      c.dedo("touchstart", 120, 276);
      c.dedo("touchmove", 158, 304);
    }
    c.el.scrollLeft = 669;
    c.dibuja(139);
    assert.equal(c.el.scrollLeft, 669);
    assert.equal(c.renovaciones(), 0);
  }
});

test("un avance tomado tras vencer la velocidad espera la posición del navegador", t => {
  const c = carril(t, {pausa: 304, retoca: false, primerCuadro: null});
  c.avanza(720);
  c.fin();
  c.dedo("touchstart", 164, 394);
  c.avanza(725);
  c.dedo("touchmove", 153, 410.5);
  c.esperaHasta(41);
  assert.equal(c.el.style.scrollSnapType, "none");
  // El hilo principal estuvo ocupado 50 ms. La muestra y la suelta se
  // tomaron mientras tanto. En pantalla ya pasó la última X que leía JS.
  c.ocupadoHasta(91);
  c.dedo("touchmove", 102, 444);
  c.dedo("touchend", 102, 446.4);
  assert.equal(c.pendiente(), null);
  c.avanza(805);
  c.dibuja(93);
  assert.equal(c.pendiente(), null);
  c.avanza(828);
  c.dibuja(109);
  assert.equal(c.pendiente(), 1080);
  c.avanza(1080);
  c.fin();
  assert.equal(c.el.style.overflowX, "");
});

test("se puede invertir en los últimos ocho píxeles de un ajuste sin rearmar el anclaje", t => {
  for (const x of [712, 714, 717, 719]) {
    const c = carril(t, {freno: 112, detenido: true, viajando: true,
      pausa: 222, retoca: false, primerCuadro: null});
    c.ocupadoHasta(-3);
    c.avanza(x);
    c.dedo("touchstart", 96, 424);
    assert.equal(c.pendiente(), null);
    assert.equal(c.el.style.scrollSnapType, "none");
    assert.equal(c.el.style.overflowX, "");
    // La última lectura del viaje anterior vino con el primer movimiento.
    c.avanza(Math.min(x + 3, 720));
    c.dedo("touchmove", 107, 440.6);
    assert.equal(c.el.style.scrollSnapType, "none");
    c.avanza(673);
    c.dedo("touchmove", 158, 474.2);
    c.dedo("touchend", 158, 476.4);
    c.dibuja(60);
    c.avanza(647);
    c.dibuja(76);
    assert.equal(c.pendiente(), 360);
    c.avanza(360);
    c.fin();
    assert.equal(c.el.scrollTop, 140);
    assert.equal(c.el.style.overflowX, "");
    assert.equal(c.renovaciones(), 0);
  }
});

function listaCentrada(t) {
  const c = carril(t, {retoca: false});
  c.avanza(720);
  c.fin();
  c.el.scrollTop = 524;
  return c;
}

test("una bajada casi recta suspende el anclaje horizontal de la WebView", t => {
  const c = listaCentrada(t);
  c.dedo("touchstart", 180, 400, 460);
  c.dedo("touchmove", 179, 448, 449);
  assert.equal(c.el.style.scrollSnapType, "none");
  c.el.scrollTop = 601;
  c.avanza(720);
  c.dedo("touchmove", 185, 497, 336);
  c.dedo("touchend", 185, 513, 336);
  // En Android la primera X incorrecta se presentó después de levantar.
  // El navegador no debe recibir anclajes para ese impulso de la lista.
  assert.equal(c.el.style.scrollSnapType, "none");
  c.el.scrollTop = 1418;
  c.avanza(720);
  c.fin();
  assert.equal(c.el.scrollLeft, 720);
  assert.equal(c.el.scrollTop, 1418);
  assert.equal(c.renovaciones(), 0);
});

test("subir al principio de la lista y volver a bajar conserva la misma pestaña", t => {
  const c = listaCentrada(t);
  for (const [ms, signo] of [[400, -1], [630, 1], [900, -1]]) {
    c.dedo("touchstart", 180, ms, 400);
    c.dedo("touchmove", 180 + signo * 3, ms + 28, 400 + signo * 7);
    c.dedo("touchmove", 180 + signo * 4, ms + 36, 400 + signo * 14);
    c.el.scrollTop = signo < 0 ? 1120 : 0;
    c.avanza(720);
    c.dedo("touchend", 180 + signo * 14, ms + 103, 400 + signo * 188);
    c.fin();
    assert.equal(c.el.style.scrollSnapType, "none");
    assert.equal(c.el.scrollLeft, 720);
    assert.notEqual(c.el.style.overflowX, "hidden");
  }
});

test("al acabar la bajada un aviso horizontal tardío no inicia un viaje", t => {
  const c = listaCentrada(t);
  c.dedo("touchstart", 162, 400, 380);
  c.dedo("touchmove", 165, 422, 362);
  c.dedo("touchmove", 173, 449, 270);
  c.dedo("touchend", 173, 465, 270);
  c.el.scrollTop = 799;
  c.avanza(681);
  assert.equal(c.el.scrollLeft, 720);
  assert.equal(c.el.scrollTop, 799);
  assert.equal(c.pendiente(), null);
  c.fin();
  assert.equal(c.el.scrollLeft, 720);
});

test("después de una bajada pura se puede cambiar de pestaña con el siguiente dedo", t => {
  const c = listaCentrada(t);
  c.dedo("touchstart", 109, 400, 500);
  c.dedo("touchmove", 108, 442, 480);
  c.dedo("touchend", 105, 499, 360);
  assert.equal(c.el.style.scrollSnapType, "none");
  c.el.scrollTop = 829;
  c.dedo("touchstart", 109, 548, 413);
  c.dedo("touchmove", 127, 585, 410);
  assert.equal(c.el.style.scrollSnapType, "");
  c.avanza(697);
  c.dedo("touchmove", 200, 637, 408);
  c.avanza(630);
  c.dedo("touchend", 200, 642, 408);
  c.avanza(360);
  c.fin();
  assert.equal(c.el.scrollLeft, 360);
  assert.equal(c.el.scrollTop, 140);
  assert.equal(c.el.children[2].scrollTop, 829);
  assert.equal(c.renovaciones(), 0);
});

test("la orden de una suelta antigua se para con la posición que trae el siguiente dibujo", t => {
  // Se pidió ir a Plan, pero al volver a tocar la última X que conoce JS
  // lleva más de 50 ms sin actualizarse. Aún no se puede imponer esa X.
  const c = carril(t, {freno: 112, detenido: true, viajando: true, pausa: 92});
  assert.deepEqual(c.paradas, []);
  c.avanza(618);
  c.dibuja(17.67);
  assert.deepEqual(c.paradas, [[618, 140]]);
  assert.equal(c.pendiente(), null);
  c.invierte(46);
  c.avanza(574);
  c.acabaX();
  c.avanza(360);
  c.fin();
  assert.equal(c.renovaciones(), 0);
  assert.equal(c.el.style.overflowX, "");
});

test("si el aviso de avance se queda en cola, se confirma la X antes de rehacer la caja", t => {
  const c = carril(t, {pausa: 17, primerCuadro: 1});
  c.avanza(562);
  c.dibuja(7.9);
  assert.deepEqual(c.paradas, [[562, 140]]);
  c.esperaHasta(58.7);
  c.avanza(578);
  assert.equal(c.renovaciones(), 0);
  c.esperaHasta(65);
  c.avanza(696);
  assert.equal(c.renovaciones(), 1);
  assert.deepEqual(c.paradas.at(-1), [696, 140]);
  c.suelta();
  assert.equal(c.pendiente(), 720);
});

test("un avance antiguo no corta la lista si el dedo ya está bajando", t => {
  const c = carril(t, {pausa: 17, primerCuadro: 1});
  c.avanza(562);
  c.dibuja(7.9);
  c.esperaHasta(58.7);
  c.avanza(578);
  c.baja(46);
  c.el.scrollTop = 90;
  c.avanza(696);
  c.suelta();
  assert.equal(c.renovaciones(), 0);
  assert.equal(c.el.scrollLeft, 720);
  assert.equal(c.el.scrollTop, 90);
});

test("al invertir un ajuste se espera la última X antes de volver a pedir el destino", t => {
  const c = carril(t, {freno: 112, detenido: true, viajando: true, pausa: 92});
  c.avanza(618);
  c.dibuja(17.67);
  assert.equal(c.pendiente(), null);
  c.invierte(46);
  c.avanza(544);
  c.acabaX();
  assert.equal(c.pendiente(), null);
  c.dibuja(98);
  c.avanza(496);
  assert.equal(c.pendiente(), null);
  c.dibuja(114);
  assert.equal(c.pendiente(), 360);
  c.avanza(360);
  c.fin();
  assert.equal(c.el.scrollLeft, 360);
  assert.equal(c.el.scrollTop, 140);
  assert.equal(c.el.style.overflowX, "");
});

test("el ajuste de vuelta pendiente no mueve la página bajo un tercer dedo", t => {
  const c = carril(t, {freno: 112, detenido: true, viajando: true, pausa: 92});
  c.avanza(618);
  c.dibuja(17.67);
  c.invierte(46);
  c.avanza(544);
  c.acabaX();
  c.dibuja(98);
  c.avanza(496);
  c.dedo("touchstart", 164, 398);
  c.dibuja(114);
  assert.equal(c.pendiente(), null);
  assert.equal(c.el.scrollLeft, 496);
  c.dedo("touchmove", 162, 421, 177);
  c.el.scrollTop = 90;
  c.dedo("touchend", 160, 489, 72);
  assert.equal(c.el.scrollTop, 90);
  assert.equal(c.el.scrollLeft, 360);
  assert.equal(c.el.style.overflowX, "");
});

test("el movimiento en cola corta un viaje antiguo sin arrastrar la X que ya pasó", t => {
  const c = carril(t, {freno: 112, detenido: true, viajando: true, pausa: 92, primerCuadro: null});
  assert.deepEqual(c.paradas, []);
  // El toque y el movimiento llegan juntos antes del primer aviso de dibujo.
  c.esperaHasta(50);
  c.invierte(9);
  c.avanza(568);
  c.dibuja(38, 13);
  c.avanza(670);
  c.dibuja(54.7);
  assert.equal(c.pendiente(), null);
  assert.equal(c.paradas.length, 1);
  assert.equal(c.paradas[0][0], 670);
  assert.equal(c.el.scrollTop, 140);
  c.avanza(648);
  c.acabaX();
  assert.equal(c.pendiente(), null);
  assert.equal(c.el.style.overflowX, "hidden");
  c.dibuja(99);
  c.avanza(628);
  c.dibuja(116);
  assert.equal(c.pendiente(), 360);
  c.avanza(360);
  c.fin();
  assert.equal(c.el.style.overflowX, "");
  assert.equal(c.renovaciones(), 0);
});

test("cancelar una parada antigua no escribe en una lista que baja o ya se cerró", t => {
  for (const cierra of [false, true]) {
    const c = carril(t, {freno: 112, detenido: true, viajando: true, pausa: 92});
    if (cierra) {
      c.invierte(9);
      c.cerrar();
    } else {
      c.baja(9);
      c.el.scrollTop = 90;
    }
    const x = c.el.scrollLeft;
    c.dibuja(17.67);
    assert.deepEqual(c.paradas, []);
    assert.equal(c.el.scrollLeft, x);
    assert.equal(c.el.scrollTop, cierra ? 140 : 90);
  }
});

// El WebView agrupa el último movimiento con la suelta y puede entregar la
// posición del compositor entre aquella y el dibujo. Las horas son del dedo.
function pantalla(t, { hz=120, reducida=false, filtro=false, ancho=360, zoom=1, inicial=1, temporizadores=false }={}) {
  const eventos={}, cuadros=new Map(), marca=[], fin=[], ordenes=[], alarmas=new Map();
  let pausas=0;
  let ahora=0, sec=0, w=ancho, giro;
  const el={
    children:Array.from({length:4},()=>({style:{},scrollTop:0,setAttribute:nada,removeAttribute:nada})),
    style:{}, classList:{add:nada,remove:nada},scrollLeft:inicial*w,scrollTop:93,
    querySelector(){return this.children[inicial];},
    getBoundingClientRect(){return {width:w*zoom};},
    addEventListener(tipo,f){eventos[tipo]=f;}, removeEventListener:nada,
    scrollTo({left,behavior}){
      ordenes.push([ahora,left,behavior]);
      if(behavior==="instant") this.scrollLeft=left;
    }
  };
  const crea=runInNewContext("("+fuente+")",{
    window:{addEventListener(k,f){if(k==="resize")giro=f;},removeEventListener:nada},
    performance:{now:()=>ahora}, ResizeObserver:class {observe(){} disconnect(){}},
    getComputedStyle:nodo=>({width:w+"px",get display(){return nodo.style.display;},
      get overflow(){return nodo.style.overflow;}}),
    // Por defecto se prueba solo rAF, sin simular el plazo de rescate si
    // el navegador no entrega nada después de recibir una orden smooth.
    setTimeout(fn,ms){if(temporizadores)alarmas.set(++sec,[ahora+Math.max(0,ms),fn]);else sec++;return sec;},
    clearTimeout:i=>alarmas.delete(i),
    cancelAnimationFrame:i=>cuadros.delete(i),
    requestAnimationFrame:f=>{cuadros.set(++sec,f);return sec;},
    mcAnchoGesto:x=>x, mcReduced:()=>reducida, mcEsAncho:()=>false
  });
  const control=crea(el,inicial,nada,(i,ligera)=>marca.push([i,!!ligera]),i=>fin.push(i),nada);
  t.after(()=>control.cerrar());
  function pasa(ms){
    const hasta=ahora+ms;
    for(const [id,[hora,fn]] of [...alarmas]){
      if(hora<=hasta&&alarmas.delete(id)){ ahora=hora; pausas++; fn(); }
    }
    ahora=hasta;
  }
  function cuadro(ms=1000/hz,retraso=0){
    const sello=ahora+ms;
    pasa(ms+retraso);
    for(const [i,f] of [...cuadros]) if(cuadros.delete(i)) f(sello);
  }
  function dedo(tipo,x,y=200,edad=0){
    const p={clientX:x,clientY:y};
    eventos[tipo]({type:tipo,timeStamp:ahora-edad,touches:/end|cancel/.test(tipo)?[]:[p],
      changedTouches:[p],target:{closest:()=>filtro?{}:null}});
  }
  function avanza(x){el.scrollLeft=x;eventos.scroll();}
  function traza(signo=1,{tardia=false,cancela=false}={}){
    const inicio=el.scrollLeft;
    const px=x=>180-signo*x;
    dedo("touchstart",px(0));
    for(let i=0;i<Math.round(hz*.05);i++)cuadro();
    dedo("touchmove",px(14));
    cuadro();dedo("touchmove",px(25));
    if(!tardia)avanza(inicio+signo*22/zoom);
    for(let i=0;i<Math.round(hz*.05);i++)cuadro();
    if(!tardia)avanza(inicio+signo*51/zoom);
    // El último intervalo de 16 ms corresponde a un único punto repetido.
    dedo("touchmove",px(84),200,16);
    dedo(cancela?"touchcancel":"touchend",px(84));
  }
  return {el,control,cuadro,pasa,dedo,avanza,traza,ordenes,marca,fin,eventos,pausas:()=>pausas,
    gira(x){w=x;giro();},ahora:()=>ahora,completa(){for(let i=0;i<55;i++){cuadro();eventos.scroll();eventos.scrollend();}}};
}

// Al volver a tocar una fila, llevarla a la vista puede ajustar los dos
// ejes antes de entregar touchstart. Aún no hay un viaje lateral que agarrar.
function tocaTrasBajar(t,inicial,hz){
  const c=pantalla(t,{inicial,ancho:393,hz});
  c.dedo("touchstart",168,490);
  c.cuadro();
  c.dedo("touchmove",170,450);
  c.el.scrollTop=45;
  c.dedo("touchend",170,450);
  c.eventos.scrollend();
  c.cuadro();
  c.dedo("touchstart",197,614);
  c.dedo("touchend",197,614);
  assert.equal(c.el.style.scrollSnapType,"none");
  return c;
}
for(const [i,signo] of [[3,-1],[1,1]]){
  test("enfocar una fila tras bajar no roba el toque en la página "+i,t=>{
    const c=tocaTrasBajar(t,i,120), centro=i*393;
    c.el.scrollTop=135;
    c.avanza(centro+18*signo);
    c.eventos.scrollend();
    c.dedo("touchstart",197,659);
    c.dedo("touchend",197,659);
    c.eventos.click({detail:1,stopPropagation:()=>assert.fail("se tragó el toque"),preventDefault:nada});
    assert.equal(c.el.scrollLeft,centro);
    assert.equal(c.el.scrollTop,135);
    assert.deepEqual(c.marca,[]);
    assert.deepEqual(c.ordenes,[]);
    c.traza(signo);
    c.completa();
    assert.deepEqual(c.fin,[i+signo]);
  });
  test("tras bajar y tocar sigue valiendo la primera X que llega después de la suelta desde "+i,t=>{
    const c=tocaTrasBajar(t,i,60);
    c.traza(signo,{tardia:true});
    const x=i*393+18*signo;
    c.avanza(x);
    assert.equal(c.el.scrollLeft,x);
    c.avanza((i+signo)*393);
    c.eventos.scrollend();
    assert.deepEqual(c.fin,[i+signo]);
  });
}

// El navegador puede agrupar todos los movimientos del gesto y pasar de
// touchstart a touchend. Aun así se conocen los dos extremos y la duración.
function todoAlLevantar(c,signo,tiempo=5,tipo="touchend",y=200){
  const x=signo>0?300:60;
  c.dedo("touchstart",x);
  c.pasa(tiempo);
  c.dedo(tipo,x-signo*183,y);
}
for(const signo of [-1,1]){
  test("al agarrar una llegada vale el gesto completo que llega al levantar "+signo,t=>{
    const inicio=signo>0?0:3, c=pantalla(t,{inicial:inicio,hz:60,temporizadores:true});
    c.traza(signo);
    c.avanza((inicio+signo)*360-signo*97);
    assert.deepEqual(c.marca,[[inicio+signo,false]]);
    todoAlLevantar(c,signo);
    assert.deepEqual(c.marca,[[inicio+signo,false],[inicio+signo*2,false]]);
    c.avanza((inicio+signo*2)*360);
    c.eventos.scrollend();
    c.completa();
    assert.equal(c.el.scrollLeft,(inicio+signo*2)*360);
    assert.deepEqual(c.fin,[inicio+signo*2]);
    assert.equal(c.el.style.overflowX,"");
    todoAlLevantar(c,signo,77);
    c.avanza((inicio+signo*3)*360);
    c.eventos.scrollend();
    c.completa();
    assert.deepEqual(c.marca.map(m=>m[0]),[inicio+signo,inicio+signo*2,inicio+signo*3]);
    assert.equal(c.el.scrollLeft,(inicio+signo*3)*360);
  });
  test("sin movimiento intermedio y sin inercia se llega a una sola vecina "+signo,t=>{
    const c=pantalla(t,{inicial:1,hz:60,temporizadores:true});
    todoAlLevantar(c,signo,77);
    // El navegador no devuelve ningún desplazamiento. No enviar tampoco
    // eventos de scroll ficticios al reloj mientras se espera la recuperación.
    for(let i=0;i<20;i++) c.cuadro();
    c.completa();
    assert.equal(c.el.scrollLeft,(1+signo)*360);
    assert.deepEqual(c.fin,[1+signo]);
    assert.deepEqual(c.marca.map(m=>m[0]),[1+signo]);
  });
}

for(const caso of ["chip","cancelado","vertical","breve","dos dedos"]){
  test("sin movimiento intermedio no fuerza una pasada en "+caso,t=>{
    const c=pantalla(t,{inicial:1,hz:60,temporizadores:true,filtro:caso==="chip"});
    c.dedo("touchstart",300);
    if(caso==="dos dedos"){
      c.eventos.touchstart({touches:[{clientX:300,clientY:200},{clientX:117,clientY:200}]});
      c.eventos.touchend({touches:[{clientX:117,clientY:200}]});
    }
    c.pasa(5);
    c.dedo(caso==="cancelado"?"touchcancel":"touchend",caso==="breve"?270:117,caso==="vertical"?414:200);
    c.completa();
    assert.equal(c.el.scrollLeft,360);
    assert.deepEqual(c.marca,[]);
    assert.deepEqual(c.fin,[]);
  });
}

test("si se midió un reloj rápido, se aprovecha aunque falte el movimiento intermedio",t=>{
  const c=pantalla(t);
  c.dedo("touchstart",300);
  for(let i=0;i<9;i++) c.cuadro();
  c.dedo("touchend",117);
  assert.deepEqual(c.marca,[[2,true]]);
  c.completa();
  assert.ok(c.ordenes.length>1);
  assert.ok(c.ordenes.every(r=>r[2]==="instant"));
  assert.equal(c.el.scrollLeft,720);
  assert.deepEqual(c.fin,[2]);
});

test("sin movimiento intermedio y con movimiento reducido va directamente a la vecina",t=>{
  const c=pantalla(t,{reducida:true});
  todoAlLevantar(c,1);
  assert.equal(c.el.scrollLeft,720);
  assert.deepEqual(c.fin,[2]);
  assert.deepEqual(c.marca,[[2,false]]);
  assert.ok(c.ordenes.every(r=>r[2]==="instant"));
});

for(const signo of [-1,1]) test("al soltar a 120 Hz conserva la velocidad y llega sin reanudar el viaje anterior "+signo,t=>{
  const c=pantalla(t);
  c.traza(signo);
  assert.deepEqual(c.marca,[[1+signo,true]],"solo la barra en el tramo rápido");
  const x=360+signo*87;
  c.avanza(x); // aún faltaba el último avance del navegador
  c.cuadro();
  const primerPaso=signo*(c.el.scrollLeft-x);
  assert.ok(primerPaso>10 && primerPaso<18,"reanuda desde la X entregada por el navegador");
  c.completa();
  assert.ok(c.ordenes.length>16 && c.ordenes.length<=39);
  assert.ok(c.ordenes.every((p,i,r)=>p[2]==="instant"&&(!i||signo*(p[1]-r[i-1][1])>=0)));
  const meta=360*(1+signo);
  assert.equal(c.el.scrollLeft,meta);
  assert.deepEqual(c.fin,[1+signo]);
  assert.equal(c.el.style.overflowX,"");
  c.avanza(meta-signo*43); // final atrasado del fling, ya estaba en el centro
  assert.equal(c.el.scrollLeft,meta);
  assert.deepEqual(c.fin,[1+signo]);
});
test("la suelta breve puede adelantarse a la primera posición del navegador",t=>{
  const c=pantalla(t);
  c.traza(-1,{tardia:true});
  c.avanza(273);
  c.cuadro();
  assert.ok(c.el.scrollLeft<273&&c.el.scrollLeft>250);
  c.completa();
  assert.deepEqual(c.fin,[0]);
});
test("con letra pequeña no duplica el paso al perder un dibujo aislado",t=>{
  const c=pantalla(t,{ancho:360/.92,zoom:.92});
  c.traza(1);
  c.cuadro(); c.cuadro();
  const x0=c.el.scrollLeft;
  c.cuadro();
  const x=c.el.scrollLeft;
  c.cuadro(1000/60);
  assert.ok(x>x0&&Math.abs((c.el.scrollLeft-x)-(x-x0))<1.6);
  c.completa();
  assert.ok(Math.abs(c.el.scrollLeft-720/.92)<.001);
  assert.deepEqual(c.fin,[2]);
});
test("el destino de la racha se adelanta si el dedo vuelve cada 250 ms",t=>{
  const c=pantalla(t,{inicial:0});
  c.traza(1);
  for(let i=0;i<17;i++)c.cuadro();
  c.traza(1);
  c.cuadro();
  const suelta=c.ahora();
  c.completa();
  assert.deepEqual(c.fin,[2]);
  assert.ok(c.ordenes.at(-1)[0]-suelta<195);
  assert.equal(c.el.scrollLeft,720);
});
test("si se bloquea el hilo durante la frenada devuelve el resto al motor nativo",t=>{
  const c=pantalla(t);
  c.traza(-1);
  c.cuadro();c.cuadro();c.cuadro(50);
  assert.deepEqual(c.ordenes.at(-1),[c.ahora(),0,"smooth"]);
  c.avanza(0);
  c.completa();
  assert.deepEqual(c.fin,[0]);
});
test("sin margen, a 60 Hz, con movimiento reducido y en filtros no impone el reloj rápido",t=>{
  for(const opt of [{hz:60},{reducida:true},{filtro:true},{cancela:true}]){
    const c=pantalla(t,opt);
    c.traza(1,{tardia:!!opt.filtro,cancela:!!opt.cancela});
    c.cuadro();
    assert.ok(!c.marca.some(([,ligera])=>ligera));
    if(opt.filtro)assert.equal(c.el.scrollLeft,360);
    if(opt.reducida)assert.equal(c.el.scrollLeft,720);
    assert.ok(c.ordenes.length<=1);
  }
});
test("el origen de Ajustes es el que se veía al tocar y se conserva durante todo el gesto",t=>{
  const c=pantalla(t);
  c.dedo("touchstart",90);
  c.dedo("touchmove",200);
  c.avanza(4);
  assert.equal(c.control.desdeInicio(),false);
  c.dedo("touchend",240);
  c.dedo("touchstart",94);
  assert.equal(c.control.desdeInicio(),true);
});
test("no se abre Ajustes si todavía predomina Gastos al comenzar el segundo gesto",t=>{
  const c=pantalla(t);
  c.traza(-1);
  c.cuadro();
  c.dedo("touchstart",81);
  assert.equal(c.control.desdeInicio(),false);
  c.avanza(0);
  assert.equal(c.control.desdeInicio(),false);
});
test("la barra, el giro, el cierre y un nuevo dedo cortan la frenada corta",t=>{
  for(const op of ["barra","giro","cierre","dedo"]){
    const c=pantalla(t);
    c.traza(1);
    c.cuadro(); c.cuadro();
    assert.ok(c.el.scrollLeft>411);
    if(op==="barra") c.control.ir(0,true);
    if(op==="giro") c.gira(280);
    if(op==="cierre") c.control.cerrar();
    if(op==="dedo") c.dedo("touchstart",219);
    const x=c.el.scrollLeft;
    if(op==="barra")assert.deepEqual(c.ordenes.at(-1),[c.ahora(),0,"smooth"]);
    if(op==="giro")assert.equal(x,560);
    for(let i=0;i<42;i++)c.cuadro();
    assert.equal(c.el.scrollLeft,x);
  }
});

test("con temporizadores la barra rescata su orden si el navegador pierde el aviso final",t=>{
  const c=pantalla(t,{temporizadores:true});
  c.traza(1);
  c.cuadro(); c.cuadro();
  c.control.ir(0,true);
  assert.deepEqual(c.ordenes.at(-1),[c.ahora(),0,"smooth"]);
  for(let i=0;i<42;i++)c.cuadro();
  assert.equal(c.el.scrollLeft,0);
  assert.deepEqual(c.fin,[0]);
});

// Un temporizador vence entre la primera y la última entrega de Chromium.
// Se ensayan los intervalos observados con un reloj y distancias ficticias.
function vueltaAgrupada(c,signo,pausa=0) {
  const pos=x=>180-signo*x;
  const x=c.el.scrollLeft;
  c.dedo("touchstart",pos(0));
  for(let i=0;i<5;i++)c.cuadro(8);
  c.dedo("touchmove",pos(14),200,12);
  c.cuadro(8);
  c.dedo("touchmove",pos(24),200,16);
  c.avanza(x+signo*17);
  for(let i=0;i<8;i++){
    c.cuadro(8);
    c.avanza(x+signo*(32+11*i));
  }
  assert.equal(c.pausas(),1);
  if(pausa)for(let i=0;i<pausa;i++)c.cuadro(8);
  c.dedo("touchmove",pos(123),200,8);
  c.dedo("touchend",pos(123));
  return x;
}

for(const signo of [-1,1]) test("un aviso de pausa no anula el impulso de la última muestra agrupada "+signo,t=>{
  const c=pantalla(t,{temporizadores:true});
  const x=vueltaAgrupada(c,signo);
  assert.deepEqual(c.marca,[[1+signo,true]]);
  c.avanza(x+signo*134);
  c.cuadro();
  assert.ok((c.el.scrollLeft-x)*signo>142);
  c.completa();
  assert.deepEqual(c.fin,[1+signo]);
  assert.ok(c.ordenes.every(p=>p[2]==="instant"));
});

test("la última muestra agrupada tras una pausa real conserva la frenada del navegador",t=>{
  const c=pantalla(t,{temporizadores:true});
  vueltaAgrupada(c,-1,12);
  c.cuadro();
  assert.ok(!c.marca.some(([,ligera])=>ligera));
});

test("al encadenar desde Inicio solo se cede al cajón el recorrido que queda al centrar",t=>{
  const c=pantalla(t);
  c.traza(-1);
  c.cuadro();
  c.avanza(92);
  c.dedo("touchstart",80);
  assert.equal(c.control.desdeInicio(),false);
  c.dedo("touchmove",119);
  c.avanza(53);
  assert.equal(c.control.desdeInicio(),false);
  c.dedo("touchmove",195);
  c.avanza(0);
  assert.equal(c.control.desdeInicio(),true);
});

test("una segunda pasada que nace a mitad de la vuelta termina en Inicio sin abrir el cajón",t=>{
  const c=pantalla(t);
  c.traza(-1);
  c.cuadro();
  c.avanza(173);
  c.dedo("touchstart",110);
  assert.equal(c.control.desdeInicio(),false);
  for(let i=0;i<6;i++)c.cuadro();
  c.dedo("touchmove",150);
  c.avanza(123);
  for(let i=0;i<4;i++)c.cuadro();
  c.dedo("touchmove",213);
  c.dedo("touchend",213);
  c.cuadro();
  assert.ok(c.el.scrollLeft<123);
  c.completa();
  assert.deepEqual(c.fin,[0]);
  assert.equal(c.el.scrollLeft,0);
  c.dedo("touchstart",110);
  assert.equal(c.control.desdeInicio(),true);
});

// En el móvil el compositor pudo reanudar su anclaje al reabrir el eje,
// 20 ms después del centro. Modelamos la inercia vinculada a la caja como
// en las pruebas de apoyo. La imagen real solo se comprueba en el teléfono.
function alReabrir(c,meta,signo){
  let pendiente=true, oculta="", imagen, recorta=false, bloque=false;
  Object.defineProperties(c.el.style,{
    // Aplicar el corte al consultar el estilo, no al escribirlo y
    // restaurarlo dentro de la misma tarea sin recalcular la caja.
    overflow:{set(v){recorta=v==="clip";},get(){if(recorta) pendiente=false;}},
    display:{set(v){bloque=v==="block";},get(){if(bloque) pendiente=false;}},
    overflowX:{get(){return oculta;},set(v){
      if(oculta==="hidden"&&!v) imagen=pendiente?meta-signo*43:c.el.scrollLeft;
      oculta=v;
    }}
  });
  return ()=>imagen;
}
for(const signo of [-1,1]) for(const baja of [false,true])
test("al llegar a 120 Hz no se reactiva la inercia de la caja anterior "+signo+(baja?" tras bajar":""),t=>{
  const c=pantalla(t,{ancho:360/.92,zoom:.92});
  const w=360/.92, meta=(1+signo)*w;
  c.el.scrollTop=baja?1375:0;
  if(baja){
    c.dedo("touchstart",173,570);
    c.cuadro();
    c.dedo("touchmove",176,482);
    c.dedo("touchend",176,446);
    c.cuadro();
  }
  const imagen=alReabrir(c,meta,signo);
  c.traza(signo);
  c.avanza(w+signo*117);
  c.completa();
  assert.deepEqual(c.fin,[1+signo]);
  assert.equal(c.el.children[1].scrollTop,baja?1375:0);
  assert.equal(imagen(),meta,"primera imagen con la X libre");
  c.dedo("touchstart",163);
  c.cuadro();
  c.cuadro();
  assert.equal(c.el.scrollLeft,meta);
  c.dedo("touchmove",163+signo*34);
  c.avanza(meta-signo*23);
  assert.equal(c.el.scrollLeft,meta-signo*23,"se puede invertir en el siguiente apoyo");
});

// El nuevo apoyo abre la X ANTES de que se alcance el centro. En dos
// gestos reales quedaban entre 3 y 4 px. También se puede agarrar a mitad.
for(const signo of [-1,1]) for(const resto of [5,11,30,122])
test("al retomar una frenada antes del centro se conserva la imagen "+signo+" a "+resto+" px",t=>{
  const w=360/.92, meta=(1+signo)*w;
  const c=pantalla(t,{ancho:w,zoom:.92});
  c.el.scrollTop=1375;
  const imagen=alReabrir(c,meta,signo);
  c.traza(signo);
  c.avanza(w+signo*117);
  for(let n=0;n<40&&Math.abs(meta-c.el.scrollLeft)>resto;n++) c.cuadro();
  const x=c.el.scrollLeft;
  assert.ok(Math.abs(meta-x)>1&&Math.abs(meta-x)<=resto,"se toca en movimiento");
  assert.deepEqual(c.fin,[]);
  c.dedo("touchstart",173);
  assert.equal(imagen(),x,"el anclaje descartado no desplaza la página al tocar");
  c.cuadro();
  assert.equal(c.el.scrollLeft,x);
  assert.equal(c.el.scrollTop,1375);
  c.dedo("touchmove",173+signo*25);
  c.avanza(x-signo*17);
  assert.equal(c.el.scrollLeft,x-signo*17,"se puede invertir en el siguiente apoyo");
});

test("al confirmar el gesto a 120 Hz no se deja arrancar otro impulso hasta el primer dibujo",t=>{
  const c=pantalla(t);
  c.traza(1);
  assert.equal(c.el.style.scrollSnapType,"none");
  assert.equal(c.el.style.overflowX,"hidden");
  assert.deepEqual(c.ordenes,[],"no se reescribe la posición anterior al soltar");
  c.avanza(360+87);
  c.dedo("touchstart",173);
  assert.equal(c.el.style.overflowX,"");
  assert.equal(c.el.scrollLeft,447);
  c.cuadro();
  assert.equal(c.el.scrollLeft,447);
});

// Un destino asignado por el navegador antes de que asomara el panel
// no autoriza a interpretar la falta de X como un desplazamiento en cola.
for(const panel of ["settings-open","profile-open"])
test("al tocar detrás de "+panel+" el carril no cambia de página",t=>{
  const c=pantalla(t,{inicial:0});
  c.el.closest=selector=>selector.includes("."+panel)?c.el:null;
  c.traza(1,{tardia:true});
  c.completa();
  assert.equal(c.el.scrollLeft,0);
  assert.deepEqual(c.marca,[]);
  assert.deepEqual(c.ordenes,[]);
  c.el.closest=()=>null;
  c.traza(1);
  c.completa();
  assert.deepEqual(c.fin,[1]);
});

// Esta consulta se hace mientras se arrastra. No escribe una posición y caduca
// al levantar. El bit 1 es la página anterior y el 2 la página siguiente.
for(const [inicial,mascara] of [[0,2],[1,3],[2,3],[3,1]])
test("al pasar desde "+inicial+" la WebView solo puede cortar hacia la página contigua",t=>{
  const c=pantalla(t,{inicial});
  const lee=()=>c.el.mcImpulso?.()||0;
  assert.equal(lee(),0);
  c.dedo("touchstart",173);
  assert.equal(lee(),0,"todavía se desconoce la frecuencia");
  for(let i=0;i<6;i++) c.cuadro();
  assert.equal(lee(),mascara,"se puede consultar antes del primer touchmove agrupado");
  assert.deepEqual(c.ordenes,[]);
  const x=inicial===3?205:140;
  c.dedo("touchmove",x);
  assert.equal(lee(),mascara);
  c.dedo("touchend",x);
  assert.equal(lee(),0);
  c.control.cerrar();
  assert.equal(c.el.mcImpulso,undefined);
});

for(const [caso,op] of [["filtros",{filtro:true}],["reducido",{reducida:true}],["60 Hz",{hz:60}],
                       ["vertical",{}],["panel abierto",{}],["cancelado",{}],["reloj parado",{}]])
test("con "+caso+" el gesto no ofrece el corte de inercia a Android",t=>{
  const c=pantalla(t,op);
  c.dedo("touchstart",175);
  for(let i=0;i<7;i++) c.cuadro();
  if(caso==="vertical") c.dedo("touchmove",176,154);
  if(caso==="panel abierto") c.el.closest=selector=>selector.includes("settings-open")?{}:null;
  if(caso==="cancelado") c.dedo("touchcancel",154);
  if(caso==="reloj parado") c.cuadro(250);
  assert.equal(c.el.mcImpulso?.()||0,0);
  assert.deepEqual(c.ordenes,[]);
});

for(const sentido of [-1,1]) {
  test("el arrastre conserva la caja mientras empieza la frenada "+sentido,t=>{
    const c=pantalla(t,{ancho:360/.92,zoom:.92});
    const w=360/.92;
    let recortes=0,estilo="";
    Object.defineProperty(c.el.style,"overflow",{
      set(v){estilo=v;},get(){if(estilo==="clip") recortes++;return estilo;}
    });
    c.traza(sentido);
    c.avanza(w+sentido*113.86);
    c.cuadro();
    assert.equal(recortes,0,"el primer paso no empieza en una caja recién creada");
    assert.equal(c.el.style.overflowX,"hidden");
    c.completa();
    assert.equal(recortes,1,"al devolver la X descarta la inercia que aún pudiera reanudarse");
    assert.deepEqual(c.fin,[1+sentido]);
  });

  test("una lectura 114 px atrasada no sirve de salida para el segundo dibujo "+sentido,t=>{
    const ensayo=()=>{
      const c=pantalla(t,{ancho:360/.92,zoom:.92});
      c.traza(sentido);
      c.avanza(360/.92+sentido*113.86);
      c.cuadro();
      return c;
    };
    const c=ensayo(), control=ensayo(), x=c.el.scrollLeft;
    // En el teléfono se leyó solo el incremento, unos 14 px, tras pedir
    // 128. En el giro opuesto el mismo error se sumaría a la X solicitada.
    c.avanza(x-sentido*113.86);
    c.cuadro(); control.cuadro();
    assert.ok(sentido*(c.el.scrollLeft-x)>0,"el avance no vuelve al origen");
    assert.ok(Math.abs(c.el.scrollLeft-control.el.scrollLeft)<.5);
    c.completa();
    assert.deepEqual(c.fin,[1+sentido]);
  });

  test("si el compositor va por delante no vuelve a la trayectoria antigua "+sentido,t=>{
    const c=pantalla(t);
    c.traza(sentido);
    c.cuadro();
    const x=c.el.scrollLeft+sentido*55;
    c.avanza(x);
    c.cuadro();
    assert.ok((c.el.scrollLeft-x)*sentido>0);
    c.completa();
    assert.deepEqual(c.fin,[1+sentido]);
  });
}

test("un ciclo de 25 ms aislado a mitad de camino no reinicia la frenada desde cero",t=>{
  for(const ms of [25,1000/30]){
    const c=pantalla(t);
    c.traza(1);
    for(let i=0;i<14;i++) c.cuadro();
    const x=c.el.scrollLeft;
    c.cuadro();
    const y=c.el.scrollLeft;
    c.cuadro(ms);
    assert.equal(c.ordenes.at(-1)[2],"instant");
    assert.ok(Math.abs(c.el.scrollLeft-y-(y-x))<2);
    c.completa();
    assert.deepEqual(c.fin,[2]);
  }
});

// A 60 Hz se verificaba aquí un reinicio que costó hasta 556 ms en el
// teléfono. Ahora se le exige continuar (abajo), y ceder si baja a 30.
test("si el ritmo se mantiene en 30 Hz cede la frenada al navegador",t=>{
  const c=pantalla(t);
  c.traza(1);
  c.cuadro();
  for(let i=0;i<3;i++) c.cuadro(1000/30);
  assert.deepEqual(c.ordenes.at(-1),[c.ahora(),720,"smooth"]);
  c.avanza(720);c.completa();
  assert.deepEqual(c.fin,[2]);
});

// El primer apoyo del OnePlus autorizó al nativo a detener el impulso.
// Después llegaron 10,6 → 37,5 → 55,4 → 70,1 → 69 px. Si entre dos
// avisos se pierde el reloj ya medido, ese último píxel de vuelta lanza
// un recorrido smooth desde reposo. El hueco se inyecta antes de soltar.
for(const signo of [-1,1]) for(const hueco of [25,1000/30,1000/24,50]){
  test("intervalo de "+Math.round(hueco)+" ms tras autorizar el corte y antes de soltar "+signo,t=>{
    const c=pantalla(t,{ancho:391,zoom:.92});
    const x=d=>180-signo*d;
    c.dedo("touchstart",x(0));
    for(let i=0;i<8;i++) c.cuadro();
    c.dedo("touchmove",x(11));
    c.cuadro(); c.dedo("touchmove",x(18)); c.avanza(391+signo*10.6);
    assert.equal(c.el.mcImpulso(),3);
    c.cuadro(hueco); c.avanza(391+signo*37.5);
    c.cuadro(1000/60); c.avanza(391+signo*55.4);
    c.dedo("touchmove",x(73),200,16);
    c.dedo("touchend",x(73));
    c.avanza(391+signo*70.1);
    c.cuadro(); c.avanza(391+signo*69); c.cuadro();
    if(hueco===50){
      assert.ok(!c.marca.some(([,ligera])=>ligera));
      return;
    }
    assert.ok(c.ordenes.length>=2);
    assert.ok(c.ordenes.every(([,,tipo])=>tipo==="instant"));
    assert.ok(signo*(c.ordenes[0][1]-391)>70);
    assert.ok(signo*(c.ordenes[1][1]-c.ordenes[0][1])>1);
    c.completa();
    assert.deepEqual(c.fin,[1+signo]);
  });
}

test("tres ciclos a 60 Hz antes de levantar anulan la autorización rápida anterior",t=>{
  const c=pantalla(t);
  c.dedo("touchstart",230);
  for(let i=0;i<7;i++) c.cuadro();
  c.dedo("touchmove",205); c.avanza(376);
  assert.equal(c.el.mcImpulso(),3);
  for(let i=0;i<3;i++) c.cuadro(1000/60);
  c.dedo("touchmove",141); c.avanza(425);
  assert.equal(c.el.mcImpulso(),0);
  c.dedo("touchend",141);
  c.cuadro();
  assert.ok(!c.marca.some(([,ligera])=>ligera));
});

// Segundo cambio de página del OnePlus. Después de catorce avances el
// compositor tardó cinco refrescos en volver a dar turno al carril.
// El hueco no debe convertirse en una salida lenta ni en un paso quíntuple.
for(const signo of [-1,1]) for(const hueco of [41.5,1000/24]){
  test("una pausa de "+hueco.toFixed(2)+" ms a media llegada conserva el siguiente paso "+signo,t=>{
    const ref=pantalla(t,{ancho:391,zoom:.92}), c=pantalla(t,{ancho:391,zoom:.92});
    for(const p of [ref,c]){
      p.traza(signo);
      for(let i=0;i<14;i++) p.cuadro();
    }
    const antes=c.el.scrollLeft;
    ref.cuadro();
    c.cuadro(hueco);
    assert.equal(c.ordenes.at(-1)[2],"instant");
    assert.ok(signo*(c.el.scrollLeft-antes)>6);
    assert.ok(Math.abs(c.el.scrollLeft-ref.el.scrollLeft)<.01);
    c.completa(); ref.completa();
    assert.equal(c.ordenes.length,ref.ordenes.length);
    c.ordenes.forEach(([,x,tipo],i)=>{
      assert.equal(tipo,"instant");
      assert.ok(Math.abs(x-ref.ordenes[i][1])<1e-8);
    });
    assert.deepEqual(c.fin,[1+signo]);
    assert.equal(c.el.scrollLeft,(1+signo)*391);
  });
}

for(const ms of [1000/24,50]) test("un primer turno de "+ms.toFixed(2)+" ms tras soltar respeta el límite de tarea larga",t=>{
  const c=pantalla(t);
  c.traza(1);
  c.cuadro(ms);
  assert.equal(c.ordenes[0][2],ms===50?"smooth":"instant");
  if(ms===50)c.avanza(720);
  c.completa();
  assert.deepEqual(c.fin,[2]);
});

// Tras dos órdenes aceptadas, la primera pasada en frío del teléfono
// sumó a la frenada una serie de incrementos que seguían llegando de la X
// nativa. Aquí el segundo movimiento solo sigue vivo mientras nadie lo corte.
for(const signo of [-1,1]){
  test("el impulso que sigue empujando en frío no atraviesa la parada "+signo,t=>{
    const w=360/.92, c=pantalla(t,{ancho:w,zoom:.92});
    let recortes=0,estilo="";
    Object.defineProperty(c.el.style,"overflow",{
      set(v){estilo=v;},get(){if(estilo==="clip") recortes++;return estilo;}
    });
    c.el.scrollTop=1375;
    c.traza(signo);
    c.avanza(w+signo*73.64);
    c.cuadro();
    c.avanza(c.el.scrollLeft+signo*.13);
    c.cuadro();
    assert.equal(recortes,0,"ni el primer dibujo ni el redondeo justifican cortar la caja");
    const observado=c.el.scrollLeft+signo*36.9;
    for(const suma of [36.9,32.75,40.42,45.01,45.32,40.65,0,57.14,57.61]){
      if(!recortes) c.avanza(c.el.scrollLeft+signo*suma);
      assert.ok(signo*(c.el.scrollLeft-w)<=w+.55,"la inercia se sumó hasta rebasar el centro");
      c.cuadro();
    }
    assert.ok(signo*(c.ordenes[2][1]-observado)>0,"continúa desde la posición recibida");
    assert.equal(recortes,1);
    c.completa();
    assert.equal(recortes,1,"al devolver el arrastre no hace falta volver a cortar");
    assert.deepEqual(c.fin,[1+signo]);
    assert.ok(Math.abs(c.el.scrollLeft-(1+signo)*w)<.01);
    assert.equal(c.el.children[1].scrollTop,1375);
  });
}

// El OnePlus seguía a 120 en la ventana. Al volver a una lista larga la
// web recibió tres avisos seguidos cada dos refrescos. Volver a arrancar
// desde cero con smooth costaba más que terminar el recorrido pendiente.
for(const signo of [-1,1]) for(const previos of [3,7,16]){
  test("al volver a la lista completa la llegada tras "+previos+" pasos y tres turnos dobles "+signo,t=>{
    const w=360/.92, c=pantalla(t,{ancho:w,zoom:.92});
    const destino=1+signo;
    c.el.children[destino].scrollTop=3331;
    c.traza(signo);
    const suelta=c.ahora();
    for(let i=0;i<previos;i++) c.cuadro();
    for(const dt of [16.5,16.5,17.4]) c.cuadro(dt);
    assert.ok(c.ordenes.every(x=>x[2]==="instant"),"no arranca otra vez desde reposo");
    c.completa();
    assert.deepEqual(c.fin,[destino]);
    assert.ok(c.ordenes.at(-1)[0]-suelta<330);
    assert.equal(c.el.scrollLeft,destino*w);
    assert.equal(c.el.scrollTop,3331);
    for(let i=1;i<c.ordenes.length;i++){
      const delta=signo*(c.ordenes[i][1]-c.ordenes[i-1][1]);
      assert.ok(delta>=0&&delta<28,"sin pasos dobles ni retrocesos");
    }
  });
}

// El paso cambia solo si se repite el ritmo. No se debe comprimir en
// un solo dibujo el avance que habría tocado en los cuadros perdidos.
for(const signo of [-1,1]){
  test("si la pantalla pasa de 120 a 60 con el viaje en curso se adapta al periodo "+signo,t=>{
    const c=pantalla(t);
    c.traza(signo);
    const suelta=c.ahora();
    c.cuadro();
    for(let i=0;i<32;i++) c.cuadro(1000/60);
    assert.deepEqual(c.fin,[1+signo]);
    assert.ok(c.ordenes.every(x=>x[2]==="instant"));
    const dur=c.ordenes.at(-1)[0]-suelta;
    assert.ok(dur<335&&dur>175,"sin duplicar la duración ni saltar directamente al centro");
    const pasos=c.ordenes.slice(1).map((x,i)=>signo*(x[1]-c.ordenes[i][1]));
    assert.ok(pasos[0]<16&&Math.max(...pasos)<32);
    assert.ok(pasos.every(x=>x>=0));
    assert.ok(pasos.at(-1)<6);
  });
  test("una pausa aislada de siete refrescos en una llegada estable no la reinicia "+signo,t=>{
    const c=pantalla(t), ref=pantalla(t);
    for(const p of [c,ref]){
      p.traza(signo);
      for(let i=0;i<17;i++) p.cuadro();
    }
    c.cuadro(58.1);ref.cuadro();
    assert.equal(c.ordenes.at(-1)[2],"instant");
    assert.ok(Math.abs(c.el.scrollLeft-ref.el.scrollLeft)<.01);
    c.completa();ref.completa();
    assert.deepEqual(c.fin,[1+signo]);
    assert.equal(c.ordenes.length,ref.ordenes.length);
  });
}

test("un segundo bloqueo o perder la respuesta de la página devuelve el resto al motor nativo",t=>{
  for(const ms of [[58.1,50],[88]]){
    const c=pantalla(t);
    c.traza(1);
    for(let i=0;i<12;i++)c.cuadro();
    for(const dt of ms)c.cuadro(dt);
    assert.deepEqual(c.ordenes.at(-1),[c.ahora(),720,"smooth"]);
    c.avanza(720);c.completa();
    assert.deepEqual(c.fin,[2]);
  }
});

// El sello de rAF puede ser anterior a la entrega. En el teléfono la
// devolución llegó 12,7 y 12,9 ms después. Distinguir esa espera de un
// reloj parado o de un touchend que se queda en la cola del hilo.
function sueltaConDesfase(t,signo,edad,retraso,cola=3.1){
  const w=360/.92, corta=edad<26, inicio=corta&&signo>0?0:1;
  const c=pantalla(t,{ancho:w,zoom:.92,inicial:inicio,temporizadores:true});
  const x=d=>180-signo*d;
  c.dedo("touchstart",x(0));
  for(let i=0;i<6;i++) c.cuadro(8.3);
  c.dedo("touchmove",x(17.15),200,8);
  c.cuadro(8.3);
  c.dedo("touchmove",x(corta?30.34:33.01),200,8);
  c.avanza(inicio*w+signo*(corta?24.46:27.18));
  assert.ok(c.el.mcImpulso()&(signo>0?2:1));
  c.cuadro(8.3,retraso);
  c.pasa(edad-retraso+cola);
  assert.equal(c.el.mcImpulso(),0,"el permiso previo de Android sigue caducando a los 24 ms");
  const fin=x(corta?68.76:90.76);
  c.dedo("touchmove",fin,200,cola+(corta?7.9:15.8));
  c.dedo("touchend",fin,200,cola);
  c.avanza(inicio*w+signo*(corta?67.39:118.75));
  return {c,w,inicio};
}

for(const signo of [-1,1]){
  // A ambos lados de los 24 ms que dio la lectura redondeada.
  for(const [edad,retraso] of [[23.99,12.7],[24.01,12.7],[31.8,12.9]]){
    test("frena al siguiente dibujo con un aviso entregado tarde, edad "+edad+" ms y sentido "+signo,t=>{
      const {c,w,inicio}=sueltaConDesfase(t,signo,edad,retraso);
      const antes=c.el.scrollLeft, alarmas=c.pausas();
      c.cuadro();
      assert.equal(c.ordenes[0]?.[2],"instant");
      assert.ok(signo*(c.el.scrollLeft-antes)>1);
      c.completa();
      assert.equal(c.pausas(),alarmas,"no agota la espera de rescate tras soltar");
      assert.ok(c.ordenes.every(([,x,tipo],i,l)=>tipo==="instant"&&(!i||signo*(x-l[i-1][1])>=0)));
      assert.deepEqual(c.fin,[inicio+signo]);
      assert.equal(c.el.scrollLeft,w*(inicio+signo));
    });
  }
}
test("el margen solo cubre la entrega del reloj, como mucho un periodo y sin retrasar la suelta",t=>{
  for(const args of [[24.2,0],[31.8,2],[33,12.9],[31.8,12.9,25]]){
    const {c}=sueltaConDesfase(t,1,...args);
    c.cuadro();
    assert.ok(!c.marca.some(([,ligera])=>ligera),args.join("/"));
  }
});

// El primer avance que cruza el umbral (23 px) llega agrupado. El plazo
// de velocidad vence 1,7 ms antes de soltar. Tras un segundo turno de
// dibujo bloqueado durante 50 ms, el hilo leía 611 cuando la imagen ya
// había llegado a 491. La orden de ajuste salía de una posición vieja.
function sueltaConPlazoVencido(t,signo) {
  const inicial=signo<0?2:1, origen=inicial*360;
  const c=pantalla(t,{inicial,hz:60,temporizadores:true});
  const punto=x=>180-signo*x;
  c.pasa(50.9);
  c.dedo("touchstart",punto(0),200,50.9);
  c.pasa(.47);
  c.dedo("touchmove",punto(23),200,7.86);
  c.pasa(16.88);
  assert.equal(c.pausas(),1);
  c.dedo("touchmove",punto(67),200,6.82);
  c.avanza(origen+signo*60);
  c.pasa(1.33);
  c.dedo("touchmove",punto(77),200,1);
  c.pasa(.65);
  c.dedo("touchend",punto(77),200,1.42);
  assert.deepEqual(c.marca,[[inicial+signo,false]]);
  assert.deepEqual(c.ordenes,[]);
  return {c,origen,inicial};
}

for(const signo of [-1,1]){
  test("si el dibujo de la corrección llega tarde se confirma la posición antes de ajustar "+signo,t=>{
    const {c,origen,inicial}=sueltaConPlazoVencido(t,signo);
    const meta=inicial+signo;
    c.avanza(origen+signo*71);
    c.cuadro(14.78);
    assert.deepEqual(c.ordenes,[]);
    assert.equal(c.el.style.scrollSnapType,"none");
    c.avanza(origen+signo*109);
    c.cuadro(16.67,52);
    assert.deepEqual(c.ordenes,[],"la posición de antes del bloqueo ya no es válida");
    c.avanza(origen+signo*229);
    c.cuadro();
    assert.deepEqual(c.ordenes.map(o=>o.slice(1)),[[meta*360,"smooth"]]);
    c.avanza(meta*360);
    c.eventos.scrollend();
    assert.deepEqual(c.fin,[meta]);
    assert.equal(c.el.style.overflowX,"");
  });
  test("la corrección puntual no espera otro dibujo "+signo,t=>{
    const {c,origen,inicial}=sueltaConPlazoVencido(t,signo);
    c.avanza(origen+signo*71);
    c.cuadro(14.78);
    c.avanza(origen+signo*109);
    c.cuadro(16.67);
    assert.deepEqual(c.ordenes.map(o=>o.slice(1)),[[(inicial+signo)*360,"smooth"]]);
  });
  test("otro dedo puede invertir durante la confirmación de la orden tardía "+signo,t=>{
    const {c,origen,inicial}=sueltaConPlazoVencido(t,signo);
    c.avanza(origen+signo*71);
    c.cuadro(14.78);
    c.avanza(origen+signo*109);
    c.cuadro(16.67,52);
    c.avanza(origen+signo*229);
    c.dedo("touchstart",180);
    c.cuadro(2);
    c.dedo("touchmove",180+signo*48);
    assert.equal(c.el.style.overflowX,"");
    c.avanza(origen+signo*181);
    c.cuadro(16.67,52);
    c.dedo("touchmove",180+signo*91);
    c.dedo("touchend",180+signo*91);
    c.cuadro();
    c.cuadro();
    assert.deepEqual(c.ordenes.filter(o=>o[2]==="smooth").map(o=>o[1]),[origen]);
    c.avanza(origen);
    c.eventos.scrollend();
    assert.deepEqual(c.fin,[inicial]);
    assert.equal(c.el.style.overflowX,"");
  });
}


for(const signo of [-1,1]){
  test("cuando vence el plazo antes de la primera X la inercia no cruza la vecina "+signo,t=>{
    const inicial=2, meta=inicial+signo;
    const c=pantalla(t,{inicial,hz:60,temporizadores:true});
    const punto=x=>180-signo*x;
    c.dedo("touchstart",punto(0));
    c.pasa(44.34);
    c.dedo("touchmove",punto(22),200,1);
    c.pasa(23.64);
    assert.equal(c.pausas(),1);
    // El primer scroll llega después de la suelta. Chromium puede enviar
    // con ella un último avance distinto del aviso anterior.
    c.dedo("touchmove",punto(67),200,.6);
    c.pasa(.18);
    c.dedo("touchend",punto(77),200,.4);
    assert.deepEqual(c.ordenes,[]);
    c.avanza(720+signo*60);
    c.cuadro(6.43);
    c.avanza(720+signo*72);
    c.cuadro();
    assert.deepEqual(c.marca,[[meta,false]]);
    assert.ok(c.el.style.scrollSnapType!=="none"||c.ordenes.some(([,x])=>x===meta*360),
      "sin anclajes ni corrección el impulso sigue hasta el extremo");
    c.avanza(meta*360);
    c.eventos.scrollend();
    assert.deepEqual(c.fin,[meta]);
    assert.equal(c.el.style.overflowX,"");
  });
}

// Tras otra pulsación casi inmediata, la posición de la aplicación iba
// dos avisos por detrás de la imagen. Se vio volver la página de 705
// a 597 px al renovar la caja con la primera lectura tras una tarea.
function apoyoConDosLecturasTardias(t){
  const c=carril(t,{pausa:5,primerCuadro:null});
  c.avanza(461);
  c.dibuja(2.08,8);
  c.avanza(479);
  c.dibuja(18.58,2.49);
  assert.deepEqual(c.paradas,[[479,140]]);
  c.ocupadoHasta(53.58);
  c.avanza(551);
  assert.equal(c.renovaciones(),0);
  c.ocupadoHasta(120.23);
  c.avanza(597);
  assert.equal(c.renovaciones(),0);
  return c;
}

test("un segundo aviso atrasado tras apoyar no devuelve la página a la lectura anterior",t=>{
  const c=apoyoConDosLecturasTardias(t);
  c.ocupadoHasta(121.9);
  c.avanza(705);
  assert.deepEqual(c.paradas,[[479,140],[705,140]]);
  assert.equal(c.renovaciones(),1);
  c.dedo("touchend",284,95+230);
  assert.equal(c.pendiente(),720);
});

test("la espera de dos avisos tardíos con el eje cerrado también tiene límite",t=>{
  const c=apoyoConDosLecturasTardias(t);
  c.ocupadoHasta(167);
  c.avanza(706);
  assert.equal(c.renovaciones(),1);
  assert.deepEqual(c.paradas,[[479,140],[706,140]]);
  c.dedo("touchend",284,95+230);
  assert.equal(c.pendiente(),720);
});

test("si ya pasaron dos turnos al apoyar la parada no usa la primera lectura parcial",t=>{
  for(const ms of [23.9,24,27.58]){
    const c=carril(t,{pausa:5,primerCuadro:null});
    c.avanza(461);
    c.dibuja(11.08,4);
    c.avanza(479);
    c.dibuja(ms,2.49);
    assert.deepEqual(c.paradas,[[479,140]]);
    assert.equal(c.renovaciones(),ms<24?0:1);
    c.dedo("touchend",284,95+230);
    assert.equal(c.pendiente(),720);
  }
});

// Si antes de decidir el eje se vio avanzar la página, un aviso
// retrasado puede traer la posición que tenía antes de un bloqueo.
// Con la banda a 684 px la aplicación aún leía 669.
function pausaConPosicionEnCola(t) {
  const c=carril(t,{pausa:206,freno:38,agrupado:true,primerCuadro:null});
  c.avanza(652);
  c.dibuja(12);
  c.avanza(658);
  c.dibuja(28.6);
  c.avanza(664);
  c.dibuja(45.3);
  assert.deepEqual(c.paradas,[]);
  c.avanza(669);
  return c;
}

test("un dibujo bloqueado al terminar el margen de la lista espera la X que ya avanzó",t=>{
  const c=pausaConPosicionEnCola(t);
  c.dibuja(61.9,51.9);
  assert.deepEqual(c.paradas,[]);
  c.avanza(684);
  c.dibuja(114,27);
  assert.equal(c.renovaciones(),1);
  assert.deepEqual(c.paradas,[[684,140]]);
  c.dedo("touchend",284,334+230);
  assert.equal(c.pendiente(),720);
});

test("sin retraso la parada no espera otro dibujo al terminar el margen de la lista",t=>{
  const c=pausaConPosicionEnCola(t);
  c.dibuja(61.9,8);
  assert.deepEqual(c.paradas,[[669,140]]);
  c.dedo("touchend",284,334+230);
});

test("si se empieza a bajar durante la confirmación no se rehace la lista",t=>{
  const c=pausaConPosicionEnCola(t);
  c.dibuja(61.9,51.9);
  c.baja(115);
  c.el.scrollTop=92;
  c.dibuja(130);
  assert.equal(c.renovaciones(),0);
  c.dedo("touchend",280,334+230,40);
  assert.equal(c.el.scrollLeft,720);
  assert.equal(c.el.scrollTop,92);
});

/* Con el ajuste anterior todavía en marcha, la primera X del gesto nuevo
   llegó a JS después de levantar. La página ya llevaba dos dibujos más
   en el compositor. Pedir el ajuste desde la primera X la hizo retroceder
   50 px. El instante de la orden se comprueba aquí sin tiempos de pared. */
for (const signo of [-1, 1]) for (const desfase of [0, 36])
test("al interrumpir una orden sin recibir aún X se espera la posición del dedo "+signo+" con demora "+desfase,t=>{
  const c=carril(t,{freno:112, detenido:true, viajando:true,
    pausa:122, retoca:false, primerCuadro:null});
  c.avanza(637);
  c.dedo("touchstart",173,324);
  c.dibuja(2);
  c.dibuja(18);
  assert.equal(c.pendiente(),null);
  c.dedo("touchmove",173-signo*11,365.6);
  c.ocupadoHasta(106);
  c.dedo("touchmove",173-signo*94,424);
  c.dedo("touchend",173-signo*104,426);
  assert.equal(c.pendiente(),null,"la primera posición sigue en cola");
  assert.equal(c.el.style.overflowX,"hidden");
  c.avanza(637+18*signo);
  c.dibuja(109);
  assert.equal(c.pendiente(),null);
  if(!desfase) c.avanza(637+68*signo);
  c.dibuja(125,desfase);
  if(desfase){
    assert.equal(c.pendiente(),null,"el aviso era anterior a la tarea");
    c.avanza(637+68*signo);
    c.dibuja(175);
  }
  const meta=720+signo*360;
  assert.equal(c.pendiente(),meta);
  assert.equal(c.el.scrollTop,140,"el ajuste horizontal conserva la altura");
  c.avanza(meta);
  c.fin();
  assert.equal(c.el.scrollTop,signo<0?140:0,"al llegar se recupera la altura de la pestaña");
  if(signo>0) assert.equal(c.el.children[1].scrollTop,140);
  assert.equal(c.el.style.overflowX,"");
});

/* El movimiento y la suelta se entregaron juntos. La primera X llegó aún
   más tarde. Al sujetar esta inercia el navegador avisó de la vuelta a
   los 46 ms, unos 7 ms después del segundo turno de dibujo. */
function inerciaConEntradaAgrupada(t,primero,segundo){
  const c=carril(t,{retoca:false,pausa:467,primerCuadro:null});
  c.avanza(720); c.fin();
  c.dedo("touchstart",173,300);
  c.ocupadoHasta(-178);
  c.dedo("touchmove",186,333.2);
  c.dedo("touchmove",228,366.3);
  c.dedo("touchend",238,368.5);
  c.avanza(621);
  c.avanza(484);
  c.dedo("touchstart",173,557);
  c.dibuja(primero);
  c.avanza(445);
  c.dibuja(segundo);
  return c;
}

for(const [primero,segundo] of [[22.7,39.35],[24.8,41.6]])
test("una inversión aún puede entrar tras dos turnos y una suelta agrupada sin X a los "+segundo+" ms",t=>{
  const c=inerciaConEntradaAgrupada(t,primero,segundo);
  assert.equal(c.renovaciones(),0);
  assert.equal(c.el.style.overflowX,"");
  assert.deepEqual(c.paradas.at(-1),[445,0]);
  c.dedo("touchmove",165,603.1);
  c.avanza(466);
  c.dedo("touchmove",100,641);
  c.dedo("touchend",92,650.7);
  c.avanza(720); c.fin();
  assert.equal(c.el.scrollLeft,720);
  assert.equal(c.el.style.overflowX,"");
  assert.equal(c.renovaciones(),0);
});

test("se sigue parando la inercia si el dedo queda quieto tras una suelta agrupada sin X",t=>{
  const c=inerciaConEntradaAgrupada(t,24.8,41.6);
  assert.deepEqual(c.paradas.at(-1),[445,0]);
  c.ocupadoHasta(44);
  c.avanza(440);
  c.ocupadoHasta(61);
  c.avanza(433);
  assert.equal(c.renovaciones(),1);
  assert.deepEqual(c.paradas.at(-1),[433,0]);
});

test("la parada al invertir un ajuste no cierra el paso al primer movimiento",t=>{
  const c=carril(t,{freno:112, detenido:true, viajando:true,
    pausa:122, retoca:false, primerCuadro:null});
  c.avanza(637);
  c.dedo("touchstart",173,324);
  c.dibuja(2);
  c.dibuja(18.5);
  assert.deepEqual(c.paradas.at(-1),[637,140]);
  assert.equal(c.el.style.overflowX,"");
  assert.equal(c.el.style.scrollSnapType,"none");
  c.avanza(623);
  c.dedo("touchmove",188,350);
  c.avanza(578);
  c.dedo("touchmove",272,401);
  c.dedo("touchend",272,403);
  c.dibuja(84); c.dibuja(101);
  assert.equal(c.pendiente(),360);
  c.avanza(360); c.fin();
  assert.equal(c.el.style.overflowX,"");
  assert.equal(c.el.scrollTop,140);
});

/* Al levantar justo antes de una tarea, el primer aviso de desplazamiento
   podía ir dos dibujos por detrás de la imagen. Solo se ensaya el gesto
   que debe volver a su página, sin una orden anterior en curso. */
for(const signo of [-1,1]) for(const distancia of [24,31])
test("al anular "+distancia+" px sin recibir aún X se espera la última posición en sentido "+signo,t=>{
  const c=carril(t,{retoca:false,primerCuadro:null});
  c.avanza(720); c.fin();
  c.dedo("touchstart",173,170);
  c.dedo("touchmove",173-signo*18,194);
  c.ocupadoHasta(84);
  c.dedo("touchend",173-signo*distancia,204);
  c.avanza(720+signo*19);
  assert.equal(c.pendiente(),null,"la primera lectura aún va dos dibujos por detrás");
  assert.equal(c.el.style.overflowX,"hidden");
  c.dibuja(86);
  c.avanza(720+signo*99);
  c.dibuja(103);
  assert.equal(c.pendiente(),720);
  c.avanza(720); c.fin();
  assert.equal(c.el.style.overflowX,"");
  assert.equal(c.el.scrollLeft,720);
  assert.equal(c.el.children[1].scrollTop,140);
});

test("si se vuelve a tocar durante una cancelación ya no se manda la corrección antigua",t=>{
  const c=carril(t,{retoca:false,primerCuadro:null});
  c.avanza(720); c.fin();
  c.dedo("touchstart",173,170);
  c.dedo("touchmove",155,194);
  c.ocupadoHasta(84);
  c.dedo("touchend",142,204);
  c.avanza(739); c.dibuja(86);
  c.avanza(810);
  c.dedo("touchstart",173,266);
  c.dibuja(103);
  assert.equal(c.pendiente(),null);
  c.dedo("touchmove",105,292);
  c.avanza(858);
  c.dedo("touchmove",45,331);
  c.dedo("touchend",45,337);
  c.dibuja(173); c.dibuja(190);
  assert.equal(c.pendiente(),1080);
  c.avanza(1080); c.fin();
  assert.equal(c.el.style.overflowX,"");
});

test("si la suelta se entrega a tiempo no se retrasa el regreso de una pasada corta",t=>{
  const c=carril(t,{retoca:false,primerCuadro:null});
  c.avanza(720); c.fin();
  c.dedo("touchstart",173,170);
  c.dedo("touchmove",155,194);
  c.dedo("touchend",142,204);
  c.avanza(739);
  assert.equal(c.pendiente(),720);
  c.avanza(720); c.fin();
  assert.equal(c.el.style.overflowX,"");
});

for(const signo of [-1,1]) test("al anular con retraso también se deja llegar la X si ya avanzó 10 px en sentido "+signo,t=>{
  const c=carril(t,{retoca:false,primerCuadro:null});
  c.avanza(720); c.fin();
  c.dedo("touchstart",173,170);
  c.dedo("touchmove",173-signo*18,194);
  c.avanza(720+signo*10);
  c.ocupadoHasta(84);
  c.dedo("touchend",173-signo*31,204);
  assert.equal(c.pendiente(),null);
  c.avanza(720+signo*19);
  c.dibuja(86);
  assert.equal(c.pendiente(),null);
  c.avanza(720+signo*99);
  c.dibuja(103);
  assert.equal(c.pendiente(),720);
  c.avanza(720); c.fin();
  assert.equal(c.el.style.overflowX,"");
});
