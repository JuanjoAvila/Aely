// ============================================================
// Edge Function: delete-account  (verify_jwt = true)
// Borrado RGPD: elimina al usuario de Auth y sus datos (CASCADE en tablas public.*).
// La contraseña NO se guarda en ningún sitio; solo se valida en este paso.
// ============================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.110.0";
import { jsonResp } from "../_shared/myinvestor.ts";
import { withCors } from "../_shared/cors.ts";
import { readInput } from "../_shared/request_body.ts";
import { rateLimit } from "../_shared/ratelimit.ts";
import { type Revocacion, revocarSesionesGuardadas } from "../_shared/eb-revocar.ts";
import { estadoBorrado } from "../_shared/datos.ts";

/* Permisos de una renovación sin confirmar (0039). Tope propio: no quitan sitio a los que funcionan.
   Empiezan cuando acaban los activos o a los 4 s, y tienen 4 s: nunca pasan de los 8 s de aquellos.
   Cada cierre se corta 200 ms antes, para que lo que falle llegue al registro. */
const PENDIENTES_MAX = 20;
const PENDIENTES_MS = 4000;

Deno.serve(withCors(async (req: Request) => {
  try {
    const input = await readInput(req, "delete-account");
    if (!input.ok) return jsonResp({ ok: false, error: input.error }, input.status);
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const authHeader = req.headers.get("Authorization") || "";
    const supa = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await supa.auth.getUser();
    if (!user || !user.email) return jsonResp({ ok: false, error: "sin sesión" }, 401);

    const body = input.body;
    const password = String(body?.password || "").trim();
    if (!password) return jsonResp({ ok: false, error: "confirma con tu contraseña" }, 400);

    const admin = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    // P3-06 (auditoría 14/11): con una sesión robada, esto era un probador de contraseñas sin
    // más freno que el de Auth por IP. Cinco intentos cada diez minutos sobran para equivocarse.
    const gate = await rateLimit(admin, "delete-account:" + user.id, 5, 600);
    if (!gate.ok) return jsonResp({ ok: false, error: "rate_limit" }, 429);

    // Re-autenticación: evita borrado accidental con sesión robada.
    const probe = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!);
    const { error: signErr } = await probe.auth.signInWithPassword({ email: user.email, password });
    if (signErr) return jsonResp({ ok: false, error: "contraseña incorrecta" }, 403);

    /* Cartera compartida (docs/ios/CARTERA-COMPARTIDA.md §5): si el titular tiene miembros, el
       CASCADE de app_state/expenses se llevaría también la cartera de la otra persona. Primero
       tiene que sacarla. Todo lo de abajo borra por `user.id` (la identidad), nunca por el uid de
       datos: el invitado se lleva lo suyo y su pertenencia, y la cartera común sigue intacta. */
    const borrado = await estadoBorrado(admin, user.id);
    if (borrado === "titular_con_miembros") return jsonResp({ ok: false, error: "titular_con_miembros" }, 409);
    if (borrado === "duda") return jsonResp({ ok: false, error: "error" }, 503);

    /* P3-06 (auditoría 14/11): borrar la fila de `bank_links` NO cierra el consentimiento PSD2.
       Seguía vivo en Enable Banking hasta caducar (hasta 90 días) de una cuenta que ya no existe.
       Se revoca antes, como hace `bank-disconnect`, en paralelo y con el mismo tope de 8 s.
       Si falla, se borra igual: el derecho a borrar la cuenta no puede depender del proveedor.
       Al registro solo van clases cerradas (sin id, JWT ni texto del proveedor), y a la consola de
       la función: `app_events` de este usuario desaparece con él en el CASCADE.
       MyInvestor no tiene aquí un cierre equivalente: no consta un endpoint de logout en su API
       no oficial y no se inventa. Al borrar la fila, el keepalive deja de renovar y los tokens
       caducan solos en su lado. */
    const { data: enlaces } = await admin.from("bank_links").select("session_id").eq("user_id", user.id);
    const sesiones = (Array.isArray(enlaces) ? enlaces : []).map((l) => l?.session_id).filter((s) => !!s).slice(0, 20);
    const activos: Promise<Revocacion[]> = sesiones.length ? revocarSesionesGuardadas(sesiones) : Promise.resolve([]);
    const anota = (que: string, total: number, hechos: Revocacion[]) => {
      const fallos = hechos.filter((r) => !r.ok).map((r) => r.ok ? null : { step: r.step, status: r.status, code: r.code });
      if (fallos.length) console.error("delete-account: " + que + " " + JSON.stringify({ total, fallos }));
    };
    /* Hasta el 23/12 iban en la misma lista de 20 y con 11 bancos dejaban un permiso activo sin
       cerrar. Se leen aparte: si esa columna no se puede leer, lo de arriba no se entera. */
    const espera = (hasta: Promise<unknown>) => {
      let reloj: ReturnType<typeof setTimeout> | undefined;
      const tope = new Promise<void>((sigue) => { reloj = setTimeout(sigue, PENDIENTES_MS); });
      return Promise.race([hasta, tope]).finally(() => clearTimeout(reloj));
    };
    await espera(activos);
    await espera((async () => {
      try {
        const { data: filas } = await admin.from("bank_links").select("renov").eq("user_id", user.id);
        const pendientes = (Array.isArray(filas) ? filas : []).map((l) => l?.renov?.session_id).filter((s) => !!s).slice(0, PENDIENTES_MAX);
        if (pendientes.length) anota("permiso pendiente sin cerrar", pendientes.length, await revocarSesionesGuardadas(pendientes, { topeMs: PENDIENTES_MS - 200 }));
      } catch (_) { /* lo mejor posible */ }
    })());
    anota("revocación no completada", sesiones.length, await activos);

    // Best-effort: desconectar integraciones antes del CASCADE.
    await admin.from("myinvestor_links").delete().eq("user_id", user.id);
    // Claves de solo lectura de brókers (0031): sin revocación posible desde aquí (es del bróker).
    await admin.from("broker_links").delete().eq("user_id", user.id);
    await admin.from("bank_links").delete().eq("user_id", user.id);
    await admin.from("ingest_tokens").delete().eq("user_id", user.id);
    // Su pertenencia también cae con el CASCADE de auth.users; se quita antes por si el borrado de Auth falla.
    await admin.from("data_share_members").delete().eq("member_id", user.id);
    // Entitlements (0036): cuelga de auth.users con CASCADE, pero se borra explícito como el resto.
    await admin.from("entitlements").delete().eq("user_id", user.id);

    const { error: delErr } = await admin.auth.admin.deleteUser(user.id);
    // P3-09: el texto de Auth/PostgREST se queda en el servidor; al cliente, un código cerrado.
    if (delErr) return jsonResp({ ok: false, error: "error" }, 500);

    /* Retención (06/12): `rate_limits` no cuelga de auth.users; guarda el uid DENTRO del texto del
       bucket (`delete-account:<uid>`, `mi-401-tras-refresco:<uid>:<versión>`...), así que el CASCADE
       no lo alcanza y quedaba hasta la purga de la 0030. Se borra después de Auth y no antes: si
       Auth falla, el freno de intentos de este mismo endpoint tiene que seguir contando. Un uuid no
       lleva `%` ni `_`, así que el patrón no casa con buckets de otro usuario. Best-effort. */
    await admin.from("rate_limits").delete().like("bucket", "%" + user.id + "%");

    return jsonResp({ ok: true, deleted: true });
  } catch (_) {
    return jsonResp({ ok: false, error: "error" }, 500);
  }
}));
