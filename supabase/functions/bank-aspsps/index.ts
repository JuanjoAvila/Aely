// ============================================================
// Edge Function: bank-aspsps  (verify_jwt = true)
// La llama la app (usuario logueado). Lista los bancos (ASPSPs) soportados por
// Enable Banking para un país, para el SELECTOR de "conectar banco".
// Solo lectura: no escribe nada en la BD.
// ============================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.110.0";
import { ebApi, ebConfig, jsonResp, makeJWT } from "../_shared/enablebanking.ts";
import { withCors } from "../_shared/cors.ts";
import { rateLimit } from "../_shared/ratelimit.ts";
import { readInput } from "../_shared/request_body.ts";

Deno.serve(withCors(async (req: Request) => {
  try {
    const input = await readInput(req, "bank-aspsps");
    if (!input.ok) return jsonResp({ ok: false, error: input.error }, input.status);
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const supa = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
    });
    const { data: { user } } = await supa.auth.getUser();
    if (!user) return jsonResp({ ok: false, error: "sin sesión" }, 401);

    const admin = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    // El listado es barato pero cacheable en cliente: evita abrir el catálogo a ráfagas.
    const gate = await rateLimit(admin, "bank-aspsps:" + user.id, 60, 600);
    if (!gate.ok) return jsonResp({ ok: false, error: "demasiadas peticiones" }, 429);

    const body = input.body;
    const url = new URL(req.url);
    const country = String(body.country || url.searchParams.get("country") || "ES").toUpperCase();
    // El del cuerpo ya viene validado; el de la URL no.
    if (!/^[A-Z]{2}$/.test(country)) return jsonResp({ ok: false, error: "cuerpo inválido" }, 400);

    const { appId, pem } = ebConfig();
    const jwt = await makeJWT(appId, pem);
    const data = await ebApi(jwt, `/aspsps?country=${encodeURIComponent(country)}`);

    // deno-lint-ignore no-explicit-any
    const aspsps = (data.aspsps || []).map((a: any) => ({
      name: a.name,
      country: a.country || country,
      logo: a.logo || null,
      psu_types: a.psu_types || [],
      beta: !!a.beta,
    }))
      // un banco puede venir varias veces (personal/business); el cliente elige psu_type=personal
      .filter((a: { name: string }) => !!a.name);

    return jsonResp({ ok: true, country, count: aspsps.length, aspsps });
  } catch (e) {
    // P3-09: el texto de la excepción (proveedor, secretos que faltan) se queda en el servidor.
    return jsonResp({ ok: false, error: "error" }, 500);
  }
}));