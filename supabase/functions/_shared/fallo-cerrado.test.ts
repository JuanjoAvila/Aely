// s19 (13/12/2026, AMENAZAS fila 9): lo que se escribe de una excepción sirve para encontrarla y no la cita.
import assert from "node:assert/strict";
import * as C from "./cors.ts";

const DATOS = ["ES00 INVENTADO", "ana@example.invalid", "37,41", "token-sintetico"];
const limpio = (s: string) => { for (const d of DATOS) assert.ok(!s.includes(d), "sale " + d + " en " + s); };

Deno.test("falloCerrado: función, clase, tipo y sitio; nunca el mensaje", () => {
  const l = C.falloCerrado("prices", new TypeError("EB 503 " + DATOS.join(" ")));
  limpio(l);
  const o = JSON.parse(l);
  assert.deepEqual([o.ev, o.fn, o.code, o.tipo], ["edge_error", "prices", "eb_503", "TypeError"]);
  assert.match(o.sitio, /^fallo-cerrado\.test\.ts:\d+:\d+$/);
});

Deno.test("falloCerrado: ni nombre, ni código, ni pila, ni función inventados se cuelan", () => {
  const e = Object.assign(new Error("x\n    at 37,41 ana.ts:99999:1"), { name: DATOS[0], code: DATOS[3] });
  const l = C.falloCerrado("Ana Ejemplo", e);
  limpio(l);
  assert.ok(!/ana\.ts|Ejemplo/.test(l), l);
  assert.deepEqual([JSON.parse(l).fn, JSON.parse(l).tipo], ["?", "otro"]);
  for (const raro of [null, undefined, 5, DATOS[0], { message: DATOS[1] }, { code: "23505", message: DATOS[2] }]) limpio(C.falloCerrado("ingest", raro));
  assert.equal(JSON.parse(C.falloCerrado("ingest", { code: "23505", message: DATOS[2] })).code, "23505");
});

Deno.test("withCors: lo que nadie capturó es un 500 cerrado, con CORS y con una línea en el log", async () => {
  const lineas: string[] = [], antes = console.error;
  console.error = (...a: unknown[]) => { lineas.push(a.join(" ")); };
  try {
    const r = await C.withCors(() => { throw new Error(DATOS.join(" ")); })(new Request("https://x.invalid/functions/v1/prices?q=1", { method: "POST", headers: { Origin: "https://localhost" } }));
    assert.deepEqual([r.status, await r.text(), r.headers.get("Access-Control-Allow-Origin")], [500, '{"ok":false,"error":"error"}', "https://localhost"]);
  } finally { console.error = antes; }
  assert.equal(lineas.length, 1);
  limpio(lineas[0]);
  assert.equal(JSON.parse(lineas[0]).fn, "prices");
});
