// ============================================================
// Cartera compartida con dos correos (docs/ios/CARTERA-COMPARTIDA.md §5).
//
// Sus padres entran cada uno con SU correo y ven las mismas cuentas: el invitado actúa sobre la
// cartera del titular («uid de datos»). Lo pide con la cabecera `x-aely-datos`, pero la cabecera
// la escribe el cliente y se puede forjar: aquí NUNCA se usa sin que lo confirme la base de datos
// con la identidad del que llama (JWT) o, en ingest, con la tabla de miembros.
//
// Sin la migración 0035 aplicada (RPC o tabla inexistente) todo responde lo de hoy: el uid propio.
// Cualquier OTRO fallo (BD lenta, corte, respuesta rara) devuelve null y la función responde 503 sin
// escribir: adivinar «el uid propio» metía el banco o el gasto del Atajo del invitado en su cartera de
// antes, que no ve nadie, con un 200 (verificación de seguridad 03/12).
//
// ORDEN DE DESPLIEGUE: estas funciones ANTES que la migración 0035. Desplegadas sin la 0035 responden
// como hoy (la RPC no existe → uid propio). Al revés, con la 0035 aplicada y funciones viejas, un
// invitado que se une vería la cartera del titular en el móvil mientras el servidor sigue leyendo y
// escribiendo bancos, brókers y Atajos en la suya.
// ============================================================

export const CABECERA_DATOS = "x-aely-datos";

// deno-lint-ignore no-explicit-any
type Any = any;
type Rate = (admin: Any, bucket: string, limit: number, windowSecs: number) => Promise<{ ok: boolean }>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// Tabla o función que aún no existe = migración sin aplicar, no una avería.
const SIN_MIGRACION = ["42P01", "42883", "PGRST202", "PGRST205"];

/** Uid sobre el que actúa la petición. `supaUsuario` es el cliente con el JWT de quien llama
 *  (nunca el service role: `datos_mi_dueno()` responde por `auth.uid()`). Cabecera ajena o que no
 *  confirma la BD → uid propio, como antes de compartir. null = no se pudo preguntar: 503 y nada. */
export async function uidDeDatos(supaUsuario: Any, userId: string, req: Request): Promise<string | null> {
  const pedido = String(req.headers.get(CABECERA_DATOS) || "").trim().toLowerCase();
  // Sin cabecera (móvil viejo o sin compartir) ni se pregunta: cero coste para quien no comparte.
  if (!pedido || pedido === String(userId).toLowerCase() || !UUID.test(pedido)) return userId;
  try {
    const { data, error } = await supaUsuario.rpc("datos_mi_dueno");
    if (error) return SIN_MIGRACION.includes(String(error.code || "")) ? userId : null;
    // La RPC devuelve siempre un uid (el propio si no es miembro): sin él, algo va mal.
    if (typeof data !== "string") return null;
    return data.toLowerCase() === pedido ? pedido : userId;
  } catch (_) {
    return null;
  }
}

/** Ingest no tiene JWT: su credencial es el token de la persona. El Atajo del invitado tiene que
 *  apuntar en la cartera común (si no, el gasto cae en sus datos de antes, que no ve nadie). */
// Esperas entre intentos de `duenoDeIngest`. Cortas: el Atajo de iPhone espera la respuesta con la
// pantalla del pago delante, y tres vueltas bastan para un corte de un instante.
const ESPERAS_INGEST_MS = [150, 400];

export async function duenoDeIngest(admin: Any, userId: string): Promise<string | null> {
  // Quien no comparte también pasa por aquí: no se sabe que no es miembro sin mirar la tabla. Por
  // eso un fallo se reintenta antes de rendirse: el 503 lo reintenta Android (TrExpenseListener),
  // pero el Atajo de iPhone NO, y para quien no comparte sería un gasto perdido por un fallo de un
  // instante (verificación 03/12, 2ª). Rendirse sigue siendo 503 y no «el uid propio»: al invitado
  // le metería el gasto en su cartera de antes, que no ve nadie.
  for (let i = 0; ; i++) {
    const r = await duenoDeIngestUnaVez(admin, userId);
    if (r || i >= ESPERAS_INGEST_MS.length) return r;
    await new Promise((ok) => setTimeout(ok, ESPERAS_INGEST_MS[i]));
  }
}

async function duenoDeIngestUnaVez(admin: Any, userId: string): Promise<string | null> {
  try {
    const { data, error } = await admin.from("data_share_members")
      .select("owner_id").eq("member_id", userId).maybeSingle();
    // Igual que uidDeDatos: solo «la tabla no existe» es lo de hoy; otro fallo, null.
    if (error) return SIN_MIGRACION.includes(String(error.code || "")) ? userId : null;
    return data?.owner_id ? String(data.owner_id) : userId;
  } catch (_) {
    return null;
  }
}

/** Si el titular con miembros borra su cuenta, el `on delete cascade` de app_state/expenses se
 *  lleva la cartera de los dos. «duda» (BD caída) no cuenta como «sin miembros» por eso mismo. */
export async function estadoBorrado(admin: Any, userId: string): Promise<"libre" | "titular_con_miembros" | "duda"> {
  try {
    const { data, error } = await admin.from("data_share_members")
      .select("member_id").eq("owner_id", userId).limit(1);
    if (error) return SIN_MIGRACION.includes(String(error.code || "")) ? "libre" : "duda";
    return Array.isArray(data) && data.length ? "titular_con_miembros" : "libre";
  } catch (_) {
    return "duda";
  }
}

/** Tope de lecturas AUTOMÁTICAS de banco por titular, en servidor. Hasta ahora vivía solo en el
 *  localStorage de cada móvil (`bankAutoToca`): con dos móviles de la misma cartera serían el
 *  doble de lecturas desatendidas y el banco caduca el permiso por «uso robótico». Mismo
 *  criterio que el cliente: una cada 6 h y 3 al día, compartidas por todos los móviles. */
export async function cupoLecturaAuto(rateLimit: Rate, admin: Any, uidDatos: string): Promise<{ ok: boolean }> {
  const seisHoras = await rateLimit(admin, "bank-sync-auto-6h:" + uidDatos, 1, 6 * 3600);
  if (!seisHoras.ok) return { ok: false };
  const dia = await rateLimit(admin, "bank-sync-auto-dia:" + uidDatos, 3, 86400);
  return { ok: dia.ok };
}
