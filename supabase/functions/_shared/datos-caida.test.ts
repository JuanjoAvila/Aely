import { assertEquals } from "jsr:@std/assert@1";
import { fixture, request, VALID } from "./input_handlers.fixture.ts";

/* Cartera compartida (docs/ios/CARTERA-COMPARTIDA.md §5), con el index.ts REAL de cada función.
   Verificación 03/12: si la RPC datos_mi_dueno fallaba un momento, el invitado recibía su propio
   uid y el banco caía en su cartera de antes (la que no ve nadie) con un 200. Ahora: fallo pasajero
   = 503 sin escribir nada; solo «la RPC no existe» (0032 sin aplicar) se comporta como hoy. */

const TITULAR = "11111111-1111-4111-8111-111111111111";
const FUNCIONES = ["bank-sync", "bank-connect", "bank-disconnect", "myinvestor-sync", "myinvestor-connect", "myinvestor-disconnect"];
const conCabecera = (name: string) => request(name, JSON.stringify(VALID[name]), { headers: { "x-aely-datos": TITULAR } });

for (const name of FUNCIONES) {
  Deno.test(`${name}: fallo pasajero de la RPC → 503 y ninguna escritura`, async () => {
    for (const rpc of [() => ({ data: null, error: { code: "08006", message: "conexión" } }), () => { throw new Error("red"); }]) {
      const e = await fixture(name, { datosRpc: rpc });
      const r = await e.handler(conCabecera(name));
      assertEquals(r.status, 503);
      assertEquals((await r.json()).error, "datos_no_disponibles");
      assertEquals(e.effects, []);
      assertEquals(e.reads.includes("datos_mi_dueno"), true, "llegó a preguntar");
    }
  });

  Deno.test(`${name}: sin la migración (RPC inexistente) responde como sin cabecera`, async () => {
    const hoy = await fixture(name);
    const base = await hoy.handler(request(name, JSON.stringify(VALID[name])));
    const e = await fixture(name, { datosRpc: () => ({ data: null, error: { code: "PGRST202", message: "no existe" } }) });
    const r = await e.handler(conCabecera(name));
    assertEquals(r.status, base.status);
    // Mismo recorrido; los valores aleatorios (state, nonces) cambian de una vuelta a otra.
    const forma = (x: unknown[][]) => x.map((ef) => ef.slice(0, 2));
    assertEquals(forma(e.effects), forma(hoy.effects));
  });
}
