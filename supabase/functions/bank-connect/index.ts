// ============================================================
// Edge Function: bank-connect  (verify_jwt = true)
// La llama la app (usuario logueado). Genera el enlace de login del banco
// vía Enable Banking y guarda un enlace 'pending' con el `state` para casar
// luego el callback. NO escribe nada en expenses ni en app_state.
// ============================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.110.0";
import { ebApi, ebConfig, ebFailure,   jsonResp, makeJWT } from "../_shared/enablebanking.ts";
import { withCors } from "../_shared/cors.ts";
import { uidDeDatos } from "../_shared/datos.ts";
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

    // Guarda/actualiza el enlace 'pending' (service role salta RLS).
    const { error } = await admin.from("bank_links").upsert({
      user_id: datosUid,
      aspsp_name,
      aspsp_country,
      state,
      // Marca de emisión: bank-callback rechaza los `state` viejos. El `state` viaja en la URL
      // de vuelta del banco, así que acaba en el historial del navegador y en logs por el
      // camino; sin caducidad seguiría valiendo meses después (migración 0019).
      // Es también lo que distingue una autorización de la anterior en el acuse de bank-sync
      // (`ackLinkKey`): al renovarse aquí, los acuses de antes de reconectar dejan de valer.
      state_issued_at: new Date().toISOString(),
      status: "pending",
      valid_until: validUntil,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id,aspsp_name" });
    // P3-09: el mensaje de PostgREST describe el esquema; al cliente, un código cerrado.
    if (error) return jsonResp({ ok: false, error: "error" }, 500);

    return jsonResp({ ok: true, url: auth.url || auth.redirect_url });
  } catch (e) {
    // Único caso en que el proveedor dice que el dato malo es el banco pedido y no nuestra
    // configuración. Cualquier otro fallo sigue en 500.
    if (ebFailure(e).code === "WRONG_ASPSP_PROVIDED") return jsonResp({ ok: false, error: "banco_no_encontrado" }, 400);
    return jsonResp({ ok: false, error: "error" }, 500);
  }
}));
