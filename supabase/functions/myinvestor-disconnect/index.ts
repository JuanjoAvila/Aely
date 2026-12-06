// ============================================================
// Edge Function: myinvestor-disconnect  (verify_jwt = true)
// Borra el enlace de sesión de MyInvestor del usuario (tokens incluidos).
// ============================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.110.0";
import { jsonResp } from "../_shared/myinvestor.ts";
import { withCors } from "../_shared/cors.ts";
import { uidDeDatos } from "../_shared/datos.ts";
import { readInput } from "../_shared/request_body.ts";

Deno.serve(withCors(async (req: Request) => {
  try {
    const input = await readInput(req, "myinvestor-disconnect");
    if (!input.ok) return jsonResp({ ok: false, error: input.error }, input.status);
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const supa = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
    });
    const { data: { user } } = await supa.auth.getUser();
    if (!user) return jsonResp({ ok: false, error: "sin sesión" }, 401);
    // Uid de datos: el titular si un miembro lo pide y la BD lo confirma (_shared/datos.ts).
    const datosUid = await uidDeDatos(supa, user.id, req);
    if (!datosUid) return jsonResp({ ok: false, error: "datos_no_disponibles" }, 503);
    const admin = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    await admin.from("myinvestor_links").delete().eq("user_id", datosUid);
    return jsonResp({ ok: true });
  } catch (e) {
    // P3-09: el texto de una excepción interna no es un mensaje para el usuario.
    return jsonResp({ ok: false, error: "error" }, 500);
  }
}));
