// deno-lint-ignore-file no-explicit-any
import { assertEquals } from "jsr:@std/assert@1";
import { CABECERA_DATOS, cupoLecturaAuto, duenoDeIngest, estadoBorrado, uidDeDatos } from "./datos.ts";

/* Cartera compartida con dos correos (docs/ios/CARTERA-COMPARTIDA.md §5 y §8, R4-R6).
   El código REAL de _shared/datos.ts con Supabase doblado: el servidor nunca se fía de la
   cabecera, solo de lo que diga la RPC con el JWT de quien llama o la tabla de miembros. */

const TITULAR = "11111111-1111-4111-8111-111111111111";
const INVITADO = "22222222-2222-4222-8222-222222222222";
const AJENO = "33333333-3333-4333-8333-333333333333";

const req = (cabecera?: string) => new Request("https://f.invalid/x", {
  method: "POST", headers: cabecera == null ? {} : { [CABECERA_DATOS]: cabecera },
});
// Cliente con el JWT de quien llama: datos_mi_dueno() responde por auth.uid().
function supaDe(uid: string, duenos: Record<string, string>, fallo?: any) {
  const llamadas: string[] = [];
  return { llamadas, rpc: async (fn: string) => {
    llamadas.push(fn);
    if (fallo instanceof Error) throw fallo;
    if (fallo) return { data: null, error: fallo };
    if (fn !== "datos_mi_dueno") return { data: null, error: { code: "PGRST202" } };
    return { data: duenos[uid] || uid, error: null };
  } };
}
const MIEMBROS = { [INVITADO]: TITULAR };
// Admin (service role) con la tabla data_share_members doblada.
function adminCon(filas: { member_id: string; owner_id: string }[] | null, error?: any) {
  return { from(tabla: string) {
    const f: [string, unknown][] = [];
    const q: any = {
      select: () => q, eq: (k: string, v: unknown) => { f.push([k, v]); return q; }, limit: () => q,
      maybeSingle: async () => resolver(true), then: (ok: any) => resolver(false).then(ok),
    };
    async function resolver(uno: boolean) {
      if (tabla !== "data_share_members") return { data: null, error: { code: "42P01" } };
      if (error) return { data: null, error };
      const r = (filas || []).filter((x: any) => f.every(([k, v]) => x[k] === v));
      return { data: uno ? (r[0] || null) : r, error: null };
    }
    return q;
  } };
}

Deno.test("uidDeDatos: sin cabecera es el uid propio y ni pregunta (móvil viejo o sin compartir)", async () => {
  const s = supaDe(INVITADO, MIEMBROS);
  assertEquals(await uidDeDatos(s, INVITADO, req()), INVITADO);
  assertEquals(s.llamadas, []);
});

Deno.test("uidDeDatos: miembro que pide la cartera del titular la recibe", async () => {
  assertEquals(await uidDeDatos(supaDe(INVITADO, MIEMBROS), INVITADO, req(TITULAR)), TITULAR);
  assertEquals(await uidDeDatos(supaDe(INVITADO, MIEMBROS), INVITADO, req(TITULAR.toUpperCase())), TITULAR);
});

Deno.test("uidDeDatos: un ajeno con la cabecera del titular se queda en lo suyo (R1)", async () => {
  assertEquals(await uidDeDatos(supaDe(AJENO, MIEMBROS), AJENO, req(TITULAR)), AJENO);
});

Deno.test("uidDeDatos: cabecera con basura o el propio uid no cambia nada", async () => {
  assertEquals(await uidDeDatos(supaDe(INVITADO, MIEMBROS), INVITADO, req("'; drop table x")), INVITADO);
  assertEquals(await uidDeDatos(supaDe(TITULAR, MIEMBROS), TITULAR, req(TITULAR)), TITULAR);
});

Deno.test("uidDeDatos: sin la migración (RPC inexistente) todo va como hoy", async () => {
  for (const code of ["PGRST202", "42883"]) {
    assertEquals(await uidDeDatos(supaDe(INVITADO, MIEMBROS, { code }), INVITADO, req(TITULAR)), INVITADO);
  }
});

// Verificación 03/12: con la RPC caída un rato, el invitado recibía SU uid y el banco y el gasto se
// guardaban en su cartera de antes, que no ve nadie, con un 200. Cualquier fallo que no sea «la RPC
// no existe» es null: la función responde 503 y no escribe.
Deno.test("uidDeDatos: fallo pasajero de la RPC = null, nunca el uid propio", async () => {
  for (const fallo of [{ code: "08006" }, { code: "PGRST301" }, { message: "timeout" }, new Error("red")]) {
    assertEquals(await uidDeDatos(supaDe(INVITADO, MIEMBROS, fallo), INVITADO, req(TITULAR)), null, JSON.stringify(fallo));
  }
  const raro = { rpc: async () => ({ data: null, error: null }) };
  assertEquals(await uidDeDatos(raro, INVITADO, req(TITULAR)), null);
});

Deno.test("duenoDeIngest: el Atajo de un miembro apunta en la cartera del titular (R4)", async () => {
  const admin = adminCon([{ member_id: INVITADO, owner_id: TITULAR }]);
  assertEquals(await duenoDeIngest(admin, INVITADO), TITULAR);
  assertEquals(await duenoDeIngest(admin, AJENO), AJENO);
  assertEquals(await duenoDeIngest(admin, TITULAR), TITULAR);
});

Deno.test("duenoDeIngest: sin la migración (tabla inexistente) apunta donde hoy", async () => {
  assertEquals(await duenoDeIngest(adminCon(null, { code: "42P01" }), INVITADO), INVITADO);
  assertEquals(await duenoDeIngest(adminCon(null, { code: "PGRST205" }), INVITADO), INVITADO);
});

Deno.test("duenoDeIngest: con la BD caída no se adivina el dueño (null, el Atajo reintenta)", async () => {
  assertEquals(await duenoDeIngest(adminCon(null, { code: "57014" }), INVITADO), null);
  const rompe = { from() { throw new Error("red"); } };
  assertEquals(await duenoDeIngest(rompe, INVITADO), null);
});

Deno.test("estadoBorrado: titular con miembros no puede borrar; miembro y suelto sí (R6)", async () => {
  const admin = adminCon([{ member_id: INVITADO, owner_id: TITULAR }]);
  assertEquals(await estadoBorrado(admin, TITULAR), "titular_con_miembros");
  assertEquals(await estadoBorrado(admin, INVITADO), "libre");
  assertEquals(await estadoBorrado(admin, AJENO), "libre");
});

Deno.test("estadoBorrado: sin la migración se borra como hoy; con la BD caída, se espera", async () => {
  assertEquals(await estadoBorrado(adminCon(null, { code: "42P01" }), TITULAR), "libre");
  assertEquals(await estadoBorrado(adminCon(null, { code: "PGRST205" }), TITULAR), "libre");
  // Un fallo cualquiera NO cuenta como «sin miembros»: el CASCADE se llevaría la cartera del otro.
  assertEquals(await estadoBorrado(adminCon(null, { code: "57014" }), TITULAR), "duda");
});

Deno.test("cupoLecturaAuto: dos móviles del mismo titular comparten tope (R5)", async () => {
  const cuenta: Record<string, number> = {};
  const rl = async (_a: unknown, bucket: string, limit: number) => {
    cuenta[bucket] = (cuenta[bucket] || 0) + 1;
    return { ok: cuenta[bucket] <= limit, checked: true };
  };
  // Titular lee solo; el invitado (mismo uid de datos) ya no puede justo después.
  assertEquals((await cupoLecturaAuto(rl, {}, TITULAR)).ok, true);
  assertEquals((await cupoLecturaAuto(rl, {}, TITULAR)).ok, false);
  // Otra cartera no se ve afectada.
  assertEquals((await cupoLecturaAuto(rl, {}, AJENO)).ok, true);
  for (const b of Object.keys(cuenta)) assertEquals(b.includes(INVITADO), false);
});

Deno.test("cupoLecturaAuto: como mucho 3 al día aunque pasen las 6 h", async () => {
  const cuenta: Record<string, number> = {};
  const rl = async (_a: unknown, bucket: string, limit: number, ventana: number) => {
    // La ventana de 6 h se da por vencida en cada llamada: solo frena el diario.
    if (ventana < 86400) return { ok: true, checked: true };
    cuenta[bucket] = (cuenta[bucket] || 0) + 1;
    return { ok: cuenta[bucket] <= limit, checked: true };
  };
  const r = [];
  for (let i = 0; i < 4; i++) r.push((await cupoLecturaAuto(rl, {}, TITULAR)).ok);
  assertEquals(r, [true, true, true, false]);
});
