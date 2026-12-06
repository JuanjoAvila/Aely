import { assert, assertEquals } from "jsr:@std/assert@1";

/* Contrato de las funciones con la cartera compartida (docs/ios/CARTERA-COMPARTIDA.md §5).
   Los index.ts arrancan Deno.serve y hablan con Supabase de verdad, así que se comprueba su
   FUENTE: que todas pasen por _shared/datos.ts y que ninguna se quede leyendo por la identidad
   lo que es de la cartera. La lógica de datos.ts se prueba de verdad en datos.test.ts. */

const raiz = new URL("../", import.meta.url);
const leer = (p: string) => Deno.readTextFileSync(new URL(p, raiz));

const CON_JWT = [
  "bank-sync", "bank-connect", "bank-confirm", "bank-disconnect",
  "myinvestor-sync", "myinvestor-connect", "myinvestor-disconnect",
  "broker-sync", "broker-connect", "broker-disconnect",
];

for (const f of CON_JWT) {
  Deno.test(`${f}: resuelve el uid de datos con el JWT de quien llama`, () => {
    const src = leer(`${f}/index.ts`);
    assert(src.includes(`from "../_shared/datos.ts"`), "importa _shared/datos.ts");
    // Con el cliente del JWT (supa), nunca con el service role: la RPC responde por auth.uid().
    assert(/uidDeDatos\(supa,\s*user\.id,\s*req\)/.test(src), "uidDeDatos(supa, user.id, req)");
    assert(!/uidDeDatos\(admin/.test(src), "nunca con el admin");
    // Lo que es de la cartera no se filtra por la identidad.
    assertEquals(/\.eq\("user_id",\s*user\.id\)/.test(src), false, "sin .eq(\"user_id\", user.id)");
    assertEquals(/user_id:\s*user\.id/.test(src), false, "sin user_id: user.id");
    // El cupo va por titular: dos móviles comparten tope.
    assertEquals(/rateLimit\([^)]*user\.id/.test(src), false, "rateLimit por uid de datos");
    // Falla CERRADO: si la BD no confirma (null), 503 antes de usarlo. Los brókers lo miran en
    // _shared/brokers/handlers.ts (lo prueba handlers.test.ts).
    if (!f.startsWith("broker-")) {
      assert(/const datosUid = await uidDeDatos\(supa, user\.id, req\);\s*if \(!datosUid\) return jsonResp\(\{ ok: false, error: "datos_no_disponibles" \}, 503\);/.test(src),
        "503 inmediato si el uid de datos no se pudo confirmar");
    }
  });
}

Deno.test("bank-sync: la lectura automática pasa por el cupo compartido del titular", () => {
  const src = leer("bank-sync/index.ts");
  assert(/cupoLecturaAuto\(rateLimit,\s*admin,\s*datosUid\)/.test(src));
});

Deno.test("ingest: el token del invitado apunta en la cartera del titular", () => {
  const src = leer("ingest/index.ts");
  assert(src.includes(`from "../_shared/datos.ts"`));
  const resuelve = src.indexOf(`.from("ingest_tokens")`);
  const traduce = src.search(/const dueno = await duenoDeIngest\(supabase,\s*userId\);\s*if \(!dueno\) return json\(\{ ok: false, error: "datos_no_disponibles" \}, 503\);\s*userId = dueno;/);
  const primeraEscritura = src.indexOf(`.eq("user_id", userId)`);
  assert(resuelve > 0 && traduce > resuelve, "traduce tras resolver el token");
  assert(traduce < primeraEscritura, "antes de leer o escribir nada por userId");
});

Deno.test("delete-account: titular con miembros 409 antes de tocar nada; el invitado solo borra lo suyo", () => {
  const src = leer("delete-account/index.ts");
  assert(src.includes(`from "../_shared/datos.ts"`));
  const chequeo = src.search(/estadoBorrado\(admin,\s*user\.id\)/);
  assert(chequeo > 0, "llama a estadoBorrado");
  assert(/titular_con_miembros[\s\S]{0,200}409/.test(src), "409 al titular con miembros");
  for (const marca of [`revocarSesionesGuardadas(`, `.delete()`, `deleteUser(`]) {
    const i = src.indexOf(marca);
    assert(i > chequeo, `${marca} va después del chequeo`);
  }
  // Nunca resuelve ni borra por el uid de datos: borrar la cuenta es por identidad.
  assertEquals(src.includes("uidDeDatos"), false);
  assertEquals(src.includes("duenoDeIngest"), false);
});

Deno.test("cors: el navegador puede mandar x-aely-datos", () => {
  const src = leer("_shared/cors.ts");
  const lineas = src.split("\n").filter((l) => l.includes("Access-Control-Allow-Headers"));
  assert(lineas.length > 0);
  for (const l of lineas) assert(l.includes("x-aely-datos"), l.trim());
});
