// ============================================================
// Edge Function: bank-connect  (verify_jwt = true)
// La llama la app (usuario logueado). Genera el enlace de login del banco
// vía Enable Banking y guarda un enlace 'pending' con el `state` para casar
// luego el callback. Si el enlace FUNCIONA (renovar), solo anota el `state` y su hora:
// lo demás no cambia hasta tener el permiso nuevo. NO escribe en expenses ni en app_state.
// ============================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.110.0";
import { ebApi, ebConfig, ebFailure, jsonResp, makeJWT } from "../_shared/enablebanking.ts";
import { withCors } from "../_shared/cors.ts";
import { uidDeDatos } from "../_shared/datos.ts";
import { revocarSesionGuardada } from "../_shared/eb-revocar.ts";
import { rateLimit } from "../_shared/ratelimit.ts";
import { readInput } from "../_shared/request_body.ts";

Deno.serve(withCors(async (req: Request) => {
  try {
    const input = await readInput(req, "bank-connect");
    if (!input.ok) return jsonResp({ ok: false, error: input.error }, input.status);
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    // Usuario a partir del JWT de la petición.
    const supa = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
    });
    const { data: { user } } = await supa.auth.getUser();
    if (!user) return jsonResp({ ok: false, error: "sin sesión" }, 401);
    // Uid de datos: el titular si un miembro lo pide y la BD lo confirma (_shared/datos.ts).
    const datosUid = await uidDeDatos(supa, user.id, req);
    if (!datosUid) return jsonResp({ ok: false, error: "datos_no_disponibles" }, 503);

    const body = input.body;
    const aspsp_name = body.aspsp_name || "Banco de Sabadell";
    const aspsp_country = String(body.country || "ES").toUpperCase();

    // El cupo pertenece al usuario, no al banco enviado: cambiar el nombre no debe abrir
    // otro permiso. Se frena antes de llamar al banco o sustituir un state pendiente.
    const admin = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const gate = await rateLimit(admin, "bank-connect:" + datosUid, 10, 600);
    if (!gate.ok) return jsonResp({ ok: false, error: "rate_limit" }, 429);

    const { appId, pem } = ebConfig();
    const jwt = await makeJWT(appId, pem);
    // Si la petición viene de la APP Android (body.platform), el state lleva el sufijo ".app":
    // bank-callback lo detecta y en vez de volver a la web devuelve la página puente que salta
    // a micartera://bank (deep-link de vuelta a la app). Sin tocar el esquema de bank_links.
    // P2-01: con `.c` el callback no activa el enlace; espera a que la app del MISMO usuario lo
    // confirme (`bank-confirm`, ver `bank-confirm/index.ts`). Fase 1: solo si el cliente lo
    // pide; con BANK_REQUIRE_CONFIRM=1, siempre. Va antes del `.app`, que se lee con endsWith.
    const confirm = body.confirm === true || Deno.env.get("BANK_REQUIRE_CONFIRM") === "1";
    const state = crypto.randomUUID() + (confirm ? ".c" : "") + (body.platform === "app" ? ".app" : "");
    const redirect = Deno.env.get("EB_REDIRECT_URL") || `${SUPABASE_URL}/functions/v1/bank-callback`;
    const validUntil = new Date(Date.now() + 89 * 24 * 3600 * 1000).toISOString();

    const auth = await ebApi(jwt, "/auth", {
      method: "POST",
      body: {
        access: { valid_until: validUntil },
        aspsp: { name: aspsp_name, country: aspsp_country },
        state,
        redirect_url: redirect,
        psu_type: "personal",
      },
    });

    const ahora = new Date().toISOString();
    // Enlace nuevo o que ya no funciona: queda 'pending' hasta que vuelva el permiso.
    const pendiente = {
      aspsp_country,
      state,
      // Marca de emisión: bank-callback rechaza los `state` viejos. El `state` viaja en la URL
      // de vuelta del banco, así que acaba en el historial del navegador y en logs por el
      // camino; sin caducidad seguiría valiendo meses después (migración 0019).
      // Es también lo que distingue una autorización de la anterior en el acuse de bank-sync
      // (`ackLinkKey`): al renovarse aquí, los acuses de antes de reconectar dejan de valer.
      state_issued_at: ahora,
      status: "pending",
      valid_until: validUntil,
      renov_issued_at: null,
      renov: null,
      updated_at: ahora,
    };
    /* RENOVAR NO TOCA LO QUE FUNCIONA (23/12). Antes se escribía 'pending' también sobre un enlace
       activo: si el banco fallaba, o nadie confirmaba la vuelta, se paraban saldo y movimientos de
       un permiso con semanas por delante. Con el enlace vivo solo se guardan el `state` y su hora
       en `renov_issued_at`; `state_issued_at` no cambia, así que los acuses del móvil valen igual.
       La vigencia no la decide la fecha: mientras bank-sync no lo marque caducado, se respeta.
       La escritura exige la fila tal como se leyó; si otro móvil la cambió, se vuelve a mirar. */
    let guardado = false;
    for (let intento = 0; intento < 3 && !guardado; intento++) {
      const { data: link, error: noLeido } = await admin.from("bank_links").select("*")
        .eq("user_id", datosUid).eq("aspsp_name", aspsp_name).maybeSingle();
      if (noLeido) break;
      if (!link) {
        // P3-09: el mensaje de PostgREST describe el esquema; al cliente, un código cerrado.
        const { error } = await admin.from("bank_links").upsert({ user_id: datosUid, aspsp_name, ...pendiente }, { onConflict: "user_id,aspsp_name" });
        if (error) break;
        guardado = true;
        break;
      }
      const vivo = link.status === "active" && !!link.session_id;
      let save = admin.from("bank_links")
        .update(vivo ? { state, renov_issued_at: ahora, renov: null, updated_at: ahora } : pendiente)
        .eq("id", link.id).eq("status", link.status);
      for (const c of ["state", "session_id", "state_issued_at"]) save = link[c] == null ? save.is(c, null) : save.eq(c, link[c]);
      const { data: escrito, error } = await save.select("id");
      if (error) break;
      guardado = Array.isArray(escrito) && escrito.length === 1;
      // Una renovación anterior sin confirmar ya no se puede activar: su permiso se cierra.
      if (guardado && link.renov?.session_id) await revocarSesionGuardada(link.renov.session_id);
    }
    if (!guardado) return jsonResp({ ok: false, error: "error" }, 500);

    return jsonResp({ ok: true, url: auth.url || auth.redirect_url });
  } catch (e) {
    // Único caso en que el proveedor dice que el dato malo es el banco pedido y no nuestra
    // configuración. Cualquier otro fallo sigue en 500.
    if (ebFailure(e).code === "WRONG_ASPSP_PROVIDED") return jsonResp({ ok: false, error: "banco_no_encontrado" }, 400);
    return jsonResp({ ok: false, error: "error" }, 500);
  }
}));
