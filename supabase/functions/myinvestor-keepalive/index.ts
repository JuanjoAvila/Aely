// ============================================================
// Edge Function: myinvestor-keepalive  (verify_jwt = false — la llama pg_cron, no un usuario)
//
// Refresca el token de sesión de TODOS los enlaces de MyInvestor activos para que la
// sesión no caduque entre usos (feedback 2026-07-13: «caduca la sesión»). Sin esto, el
// refresh solo ocurría al sincronizar y el refresh token moría solo.
//
// Protección: cabecera x-cron-key == public.cron_secrets['myinvestor-keepalive'].
// El secreto se genera en la BD (migración 0011), nunca pisa el repo (que es público);
// solo service role puede leerlo, así que solo el cron de la BD conoce la clave.
// ============================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.110.0";
import { CORS, jsonResp, MI_BASE, miHeaders, miRefreshOutcome } from "../_shared/myinvestor.ts";
import { miTokensFromRow, miTokensToRow } from "../_shared/token_store.ts";
import { recifrarPendientes } from "../_shared/recifrar.ts";
import { timingSafeEqual } from "../_shared/entrada.ts";
import { miSaveRefresh } from "../_shared/myinvestor-refresh-save.ts";
import { readInput } from "../_shared/request_body.ts";

type KeepaliveCode = "ok" | "rejected" | "http_403" | "http_other" | "no_access_token"
  | "network" | "decrypt" | "encrypt" | "no_creds" | "connection_unavailable" | "save_error" | "raced";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const input = await readInput(req, "myinvestor-keepalive");
    if (!input.ok) return jsonResp({ ok: false, error: input.error }, input.status);
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const key = req.headers.get("x-cron-key") || "";
    const { data: sec } = await admin.from("cron_secrets").select("secret").eq("name", "myinvestor-keepalive").maybeSingle();
    // Tiempo constante (SEC-01, 14/9): `!==` cortaba en el primer byte distinto.
    if (!sec || !key || !timingSafeEqual(key, String(sec.secret))) return jsonResp({ ok: false, error: "clave incorrecta" }, 401);

    // Antes de leer los enlaces: el bucle parte ya de lo recifrado y su guardado condicionado casa.
    const rotacion = await recifrarPendientes(admin);
    const { data: links } = await admin.from("myinvestor_links").select("*").eq("status", "active");
    let refreshed = 0, expired = 0, skipped = 0;
    for (const link of links || []) {
      let http: number | null = null, hasRefreshExpiresIn = false, hasRefreshToken = false, guarded = false;
      let eventOutcome: "ok" | "rejected" | "skipped" = "skipped";
      let code: KeepaliveCode = "decrypt";
      try {
        const tokens = await miTokensFromRow(link);
        if (!tokens.refresh || !tokens.deviceId) { code = "no_creds"; skipped++; continue; }
        if (!link.connection_version) { code = "connection_unavailable"; skipped++; continue; }
        code = "network";
        // Acotar también el cuerpo: recibir cabeceras no impide que el banco se cuelgue.
        // Cancelar libera la petición; limpiar el reloj evita abortos tardíos tras el éxito.
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        let t: string;
        try {
          const r = await fetch(MI_BASE + "/login/api/v1/auth/token/refresh", {
            method: "POST",
            headers: miHeaders(tokens.deviceId),
            body: JSON.stringify({ refreshToken: tokens.refresh }),
            signal: controller.signal,
          });
          http = r.status;
          t = await r.text();
        } finally { clearTimeout(timeout); }
        // deno-lint-ignore no-explicit-any
        let j: any = null; try { j = JSON.parse(t); } catch { /* deja null */ }
        const d = (j && j.payload && j.payload.data) || {};
        hasRefreshExpiresIn = Object.prototype.hasOwnProperty.call(d, "refreshExpiresIn");
        hasRefreshToken = Boolean(d.refreshToken);
        // La misma regla que usa el sync al refrescar: ver `miRefreshOutcome`.
        const outcome = miRefreshOutcome(http, d);
        if (outcome === "ok") {
          code = "encrypt";
          const refreshSecs = Number(d.refreshExpiresIn || 0);
          const enc = await miTokensToRow(d.accessToken, d.refreshToken || tokens.refresh);
          // Una reconexión puede completar mientras esperamos al banco: el éxito viejo
          // tampoco debe sobrescribir los tokens ni la expiración de la sesión nueva.
          const patch = {
            access_token: enc.access_token,
            refresh_token: enc.refresh_token,
            refresh_expires_at: refreshSecs > 0 ? new Date(Date.now() + refreshSecs * 1000).toISOString() : link.refresh_expires_at,
            status: "active", updated_at: new Date().toISOString(),
          };
          code = "save_error";
          const saved = await miSaveRefresh(admin, link, patch, !d.refreshToken || d.refreshToken === tokens.refresh);
          if (saved === "saved") { code = "ok"; eventOutcome = "ok"; }
          else if (saved === "raced") { guarded = true; code = "raced"; }
          if (eventOutcome === "ok") refreshed++;
          else skipped++;
        } else if (outcome === "rejected") {
          // Solo 400/401 = refresh muerto de verdad. Un 403 (bot/rate-limit) NO caduca el enlace:
          // antes pedía captcha/OTP al abrir la app (feedback 2026-07-17).
          // Solo si la fila sigue teniendo el refresco que se acaba de usar: una sincronización
          // puede haberlo rotado entretanto, y entonces el rechazo es del token viejo y el
          // enlace está vivo. Sin la condición, este `expired` pisaba los tokens recién
          // guardados y pedía la contraseña por una carrera (revisión del 13/10).
          code = "save_error";
          const { data: saved, error } = await admin.from("myinvestor_links").update({ status: "expired", updated_at: new Date().toISOString() })
            .eq("user_id", link.user_id).eq("connection_version", link.connection_version)
            .eq("refresh_token", link.refresh_token).select("user_id");
          if (error) { skipped++; }
          else if (!saved?.length) { guarded = true; code = "raced"; skipped++; }
          else { code = "rejected"; eventOutcome = "rejected"; expired++; }
        } else {
          code = http === 403 ? "http_403" : (http >= 200 && http < 300 ? "no_access_token" : "http_other");
          skipped++;   // 403/5xx/raro: no tocamos nada y se reintenta al próximo tick
        }
      } catch { skipped++; /* conservar la etapa, nunca el texto libre del error */ }
      finally {
        // Solo user_id estructural (FK obligatoria). Nunca copiar tokens, dispositivo,
        // datos del enlace ni texto libre del banco, del cifrado o de PostgREST.
        try {
          const detail = JSON.stringify({ outcome: eventOutcome, code, http, hasRefreshExpiresIn, hasRefreshToken, guarded });
          let log = true;
          if (eventOutcome === "ok" || (http === 403 && code === "http_403")) {
            // Comparar el último evento conserva recuperaciones y cambios de presencia
            // de campos, aunque ya haya un éxito en la hora. Los 403 conservan su tope.
            // Si falla esta lectura, se omite el diagnóstico; el enlace ya está resuelto.
            let query = admin.from("app_events").select("detail")
              .eq("user_id", link.user_id).eq("kind", "mi_keepalive")
              .gte("created_at", new Date(Date.now() - 60 * 60 * 1000).toISOString());
            query = eventOutcome === "ok"
              ? query.order("created_at", { ascending: false }).order("id", { ascending: false })
              : query.like("detail", '%"code":"http_403",%');
            const { data: recent, error } = await query.limit(1);
            log = !error && Array.isArray(recent)
              && (recent.length === 0 || (eventOutcome === "ok" && recent[0].detail !== detail));
          }
          if (log) await admin.from("app_events").insert({
            user_id: link.user_id, email: null, kind: "mi_keepalive",
            message: "MyInvestor keepalive", detail, app_version: "edge", platform: "server",
          });
        } catch { /* telemetría best-effort: no cambia el resultado ni frena otros enlaces */ }
      }
    }
    return jsonResp({ ok: true, refreshed, expired, skipped, ...(rotacion ? { rotacion } : {}) });
  } catch (e) {
    // P3-09: código cerrado también hacia el cron (la respuesta queda en net._http_response).
    return jsonResp({ ok: false, error: "error" }, 500);
  }
});
