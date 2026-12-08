// La cifra animada de useCountUp no puede bajar del valor de partida aunque el primer
// requestAnimationFrame llegue con un `now` anterior al performance.now() del efecto
// (e2e pulido-vacios B2 recibió 4315 cuando debía ser ≥4321).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = fs.readFileSync(new URL("../src/modules/02-ui-shared.js", import.meta.url), "utf8");
const m = src.match(/function useCountUp\(target, ready(?:, elRef)?\)\{[\s\S]*?\r?\n\}\r?\n/);
assert.ok(m, "no encuentro useCountUp en 02-ui-shared.js");

function simula(offsetPrimerFrame) {
  const visto = [];
  let efecto = null, cb = null;
  const refs = [];
  let refIdx = 0;
  const React = {
    useState: (v) => [v, (n) => visto.push(n)],
    useRef: (v) => (refs[refIdx] ||= { current: v }, refs[refIdx++]),
    useEffect: (f) => { efecto = f; },
  };
  const T0 = 10000;
  const fabrica = new Function("React", "mcReduced", "requestAnimationFrame", "cancelAnimationFrame", "performance",
    "const {useState,useRef,useEffect}=React;" + m[0] + "return useCountUp;");
  const useCountUp = fabrica(React, () => false, (f) => { cb = f; return 1; }, () => {}, { now: () => T0 });
  useCountUp(4000, true);
  // Segunda pasada con otro objetivo: el ref ya guarda 4000 como valor mostrado.
  refIdx = 0;
  useCountUp(4321, true);
  efecto();
  cb(T0 + offsetPrimerFrame);
  cb(T0 + 5000);
  return visto;
}

test("now anterior a t0: la cifra nunca baja del valor inicial", () => {
  const visto = simula(-16);
  assert.ok(visto.length > 0);
  for (const v of visto) assert.ok(v >= 4000 && v <= 4321, "valor fuera de rango: " + v);
  assert.equal(visto[visto.length - 1], 4321);
});

// iOS (08/12/2026): con el elemento a mano la cifra NO cuenta por rAF; llega ya hecha de una vez y
// entra con WAAPI sobre transform + opacity, que mueve la GPU. Sin elemento, cuenta como en Android.
test("iOS con elemento: sin rAF, valor final de una vez y entrada por transform + opacity", () => {
  const visto = [], anims = [];
  let efecto = null, rafs = 0;
  const refs = [];
  let refIdx = 0;
  const React = {
    useState: (v) => [v, (n) => visto.push(n)],
    useRef: (v) => (refs[refIdx] ||= { current: v }, refs[refIdx++]),
    useEffect: (f) => { efecto = f; },
  };
  const fabrica = new Function("React", "mcReduced", "requestAnimationFrame", "cancelAnimationFrame", "performance", "mcIsIOS", "mcMuelle",
    "const {useState,useRef,useEffect}=React;" + m[0] + "return useCountUp;");
  const useCountUp = fabrica(React, () => false, () => { rafs++; return 1; }, () => {}, { now: () => 0 }, () => true, () => "linear(0,1)");
  const el = { current: { animate: (kf, op) => { anims.push({ kf, op }); return { cancel() {} }; } } };
  useCountUp(4000, true, el);
  refIdx = 0;
  useCountUp(4321, true, el);
  efecto();
  assert.equal(rafs, 0, "en iOS no debe pedir frames");
  assert.deepEqual(visto, [4321]);
  assert.equal(anims.length, 1);
  assert.deepEqual(Object.keys(anims[0].kf[0]).sort(), ["opacity", "transform"]);
  assert.equal(anims[0].op.easing, "linear(0,1)");
});
