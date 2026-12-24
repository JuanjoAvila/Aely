// ============================================================
// Edge Function: bank-callback  (verify_jwt = false)
// Aquí ATERRIZA el navegador tras autorizar en el banco (con ?code=&state=).
// No hay sesión: localizamos al usuario por el `state` guardado en bank-connect,
// canjeamos el code por una sesión de Enable Banking, guardamos la cuenta
// autorizada y devolvemos al usuario a la app. NO escribe en expenses.
// ============================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.110.0";
import { ebApi, ebConfig, makeJWT } from "../_shared/enablebanking.ts";
import { encryptSessionId } from "../_shared/token_store.ts";
import { revocarSesionEB } from "../_shared/eb-revocar.ts";
import { CallbackFallo, codigoCallback, codigoNolink, CONFIRM_PREFIX, huellaConfirmacion, nuevoTokenConfirmacion, stateConConfirmacion } from "../_shared/entrada.ts";
import { keepsCursor, type LinkedAccount } from "./reconnect.ts";
import { bucketKey, callerIp, rateLimit } from "../_shared/ratelimit.ts";
import { readInput } from "../_shared/request_body.ts";

const APP_URL = Deno.env.get("APP_URL") || "https://juanjoavila.github.io/Aely/";

// Vuelta a la app o a la web según de dónde salió el usuario (bank-connect marca el state
// con ".app" cuando la petición vino de la APK). En la web basta un 302 a Pages; en la app
// el navegador del sistema no puede "volver" solo → 302 a la página PUENTE public/back.html
// (en Pages), que navega a micartera://bank (deep-link que reabre Aely).
// ANTES servíamos el HTML puente desde aquí, pero el gateway de Supabase ahora machaca el
// Content-Type a text/plain + CSP sandbox (anti-phishing) y el navegador enseñaba el código
// fuente en crudo (visto 2026-07-10) → el HTML tiene que vivir en nuestro dominio.
function backToApp(ok: boolean, msg?: string): Response {
  const qs = ok ? "?ok=1" : `?msg=${encodeURIComponent(msg || "error")}`;
  return Response.redirect(`${APP_URL}back.html${qs}`, 302);
}

// Conserva el puente web/APK y su código cerrado: un freno no debe convertirse en
// un error nuevo de OAuth ni llevar la query bancaria al navegador o al registro.
function callbackRateLimited(fromApp: boolean): Response {
  const msg = "error";
  return fromApp ? backToApp(false, msg)
    : Response.redirect(`${APP_URL}?bank=error&msg=${encodeURIComponent(msg)}`, 302);
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const fromApp = !!state && state.endsWith(".app");
  const ebError = url.searchParams.get("error");
  const hasErrorDescription = url.searchParams.has("error_description");
  /* SEC-01 (14/9): a la URL de vuelta SOLO sale un código de `_shared/entrada.ts`. Antes salía el
     texto del error con la query dentro, y quien fabricara el enlace ponía su mensaje en Aely. El
     diagnóstico se limita también aquí a códigos cerrados y presencia de code/state. */
  // deno-lint-ignore no-explicit-any
  let admin: any = null;
  let userId: string | null = null;
  /* SESIÓN HUÉRFANA (SEC-02, reserva de la PR314). El canje crea una sesión en Enable Banking. Si
     después NO se llega a guardar —el callback tardío pierde la carrera con una reconexión, el GET
     de cuentas no responde, el cifrado falla— nadie tiene su id y el consentimiento quedaba vivo en
     el proveedor hasta caducar. Se revoca en el `catch`, pero SOLO cuando consta que no se guardó:
     si el UPDATE final pudo escribirla (error o acuse ambiguo), revocarla dejaría muerto un enlace
     que quizá sí está activo. Ante la duda, como antes: no se toca. */
  let jwt: string | null = null;
  let sesionNueva: string | null = null;
  let sesionPuedeEstarGuardada = false;
  try {
    if (ebError || hasErrorDescription) throw new CallbackFallo("eb_error");
    if (!code || !state) throw new CallbackFallo("sin_code");
    // `confirm:<huella>` es la fila esperando a `bank-confirm`, nunca un state del banco: su dueño
    // la lee por RLS y no debe poder volver aquí con ella (P2-01, ver `_shared/entrada.ts`).
    if (state.startsWith(CONFIRM_PREFIX)) throw new CallbackFallo("state", "huella de confirmación como state");
    const confirmar = stateConConfirmacion(state) || Deno.env.get("BANK_REQUIRE_CONFIRM") === "1";
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    admin = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // La IP solo agrupa abuso antes del lookup; no autentica. El hash reutiliza el
    // contrato de ingest y nunca guarda code/state ni la dirección en claro.
    const ipBucket = await bucketKey("bank-callback-ip", callerIp(req));
    const ipGate = await rateLimit(admin, ipBucket, 60, 60);
    if (!ipGate.ok) return callbackRateLimited(fromApp);

    // La cuota IP frena abuso público; un cuerpo inválido no debe consultar ni
    // consumir state, cuota del usuario o autorización del proveedor. La vuelta
    // web/APK conserva su error cerrado, sin enseñar JSON en el navegador.
    const input = await readInput(req, "bank-callback");
    if (!input.ok) return callbackRateLimited(fromApp);

    const { data: link } = await admin.from("bank_links").select("*").eq("state", state).maybeSingle();
    if (!link) throw new CallbackFallo("state", "state desconocido");
    userId = link.user_id || null;

    /* EL `state` CADUCA Y SE GASTA (2026-07-25).
       Este `state` es lo ÚNICO que ata la vuelta del banco con un usuario, y viaja en la URL:
       queda en el historial del navegador, en el Referer y en los logs de quien haya por el
       camino. Antes valía para siempre y se podía reutilizar. Con eso, quien lo consiguiera
       podía volver aquí con SU código de autorización y dejar SU cuenta bancaria colgando del
       usuario del `state` — o al revés, según el banco. Es rebuscado, pero el arreglo son diez
       líneas: caduca a los 30 minutos (una autorización PSD2 se hace de una sentada) y se borra
       al usarlo, así que solo sirve una vez. Los enlaces de antes de la migración 0019 no tienen
       marca de emisión: se les da por buenos para no romper una reconexión a medias. */
    /* RENOVACIÓN de un enlace que funciona: bank-connect dejó la hora de ESTE state en
       `renov_issued_at` y no tocó nada más. Aquí tampoco, hasta tener el permiso nuevo guardado.
       Si la marca es anterior a `state_issued_at`, es de otra autorización y no cuenta. */
    const renueva = link.renov_issued_at != null
      && !(link.state_issued_at && Date.parse(link.state_issued_at) >= Date.parse(link.renov_issued_at));
    const emitido = renueva ? link.renov_issued_at : link.state_issued_at;
    const issued = emitido ? Date.parse(emitido) : NaN;
    if (!isNaN(issued) && Date.now() - issued > 30 * 60 * 1000) {
      throw new CallbackFallo("caducado", "state emitido hace más de 30 min");
    }
    // Un intento limitado conserva el state válido para poder terminar después.
    const userGate = await rateLimit(admin, "bank-callback:" + link.user_id, 10, 600);
    if (!userGate.ok) return callbackRateLimited(fromApp);
    // Se gasta ANTES de canjear el code: si el canje falla a mitad, el state ya no vale igual.
    // Solo quien consume esta autorización puede canjear el código. El SELECT anterior
    // no reserva la fila: otro callback o bank-connect puede haberla cambiado después.
    let consume = admin.from("bank_links").update({ state: null })
      .eq("id", link.id).eq("state", state);
    consume = link.state_issued_at == null
      ? consume.is("state_issued_at", null)
      : consume.eq("state_issued_at", link.state_issued_at);
    if (renueva) consume = consume.eq("renov_issued_at", link.renov_issued_at);
    const consumed = await consume.select("id");
    if (consumed?.error || !Array.isArray(consumed?.data)
      || consumed.data.length !== 1 || consumed.data[0]?.id !== link.id) {
      // Un commit sin respuesta verificable también cierra el canje: leer state=null
      // después no acredita quién ganó. No restaurar ni reintentar; hay que reconectar.
      throw new CallbackFallo("error", "consumo de state no confirmado");
    }

    const { appId, pem } = ebConfig();
    jwt = await makeJWT(appId, pem);
    const session = await ebApi(jwt, "/sessions", { method: "POST", body: { code } });
    const sessionId = session.session_id || session.id || null;
    sesionNueva = typeof sessionId === "string" && sessionId ? sessionId : null;

    // --- Extracción robusta de la cuenta autorizada ---
    // Enable Banking devuelve las cuentas en formas DISTINTAS según banco/endpoint:
    //   · POST /sessions      → `accounts`: objetos {uid, account_id:{iban}}   (Sabadell: OK)
    //   · otros bancos        → `accounts` vacío y los uids en `accounts_data` [{uid, identification_hash}]
    //   · GET /sessions/{id}  → `accounts`: uids (strings) + `accounts_data`: objetos
    // (MyInvestor/Revolut/Caixa daban `recibidas: 0` porque solo mirábamos `accounts` como objetos).
    // Leemos las DOS listas y, si el POST viene vacío, preguntamos con GET /sessions/{id}.
    // deno-lint-ignore no-explicit-any
    const uidOf = (a: any): string | null =>
      (typeof a === "string" ? a : (a?.uid || a?.account_id?.uid || a?.id || null)) || null;
    // deno-lint-ignore no-explicit-any
    const ibanOf = (a: any): string | null =>
      (typeof a === "string" ? null : (a?.account_id?.iban || a?.iban || null)) || null;
    // deno-lint-ignore no-explicit-any
    const nameOf = (a: any): string | null =>
      (typeof a === "string" ? null : (a?.name || a?.product || a?.details || a?.cash_account_type || null)) || null;
    // deno-lint-ignore no-explicit-any
    const currOf = (a: any): string | null =>
      (typeof a === "string" ? null : (a?.currency || a?.account_id?.currency || null)) || null;
    // deno-lint-ignore no-explicit-any
    const collect = (o: any): any[] => {
      const a = Array.isArray(o?.accounts) ? o.accounts : [];
      const d = Array.isArray(o?.accounts_data) ? o.accounts_data : [];
      return a.concat(d);
    };
    // El hash identifica la cuenta entre autorizaciones (el `uid` cambia en cada sesión): es
    // con lo que `keepsCursor` reconoce, al reconectar, un banco que no entrega IBAN.
    // deno-lint-ignore no-explicit-any
    const hashOf = (a: any): string | null =>
      (typeof a === "string" ? null : (typeof a?.identification_hash === "string" ? a.identification_hash : null)) || null;
    // MULTI-CUENTA: junta TODAS las cuentas con uid (no solo la primera), deduplicadas por uid.
    // La misma cuenta puede venir dos veces, en `accounts` con el IBAN y en `accounts_data`
    // con el hash: la segunda aparición solo rellena lo que a la primera le faltaba.
    // deno-lint-ignore no-explicit-any
    const buildAccts = (list: any[]): LinkedAccount[] => {
      const seen: Record<string, LinkedAccount> = {};
      const out: LinkedAccount[] = [];
      for (const a of list) {
        const u = uidOf(a);
        if (!u) continue;
        const got = { uid: u, iban: ibanOf(a), name: nameOf(a), currency: currOf(a), hash: hashOf(a) };
        const first = seen[u];
        if (!first) { seen[u] = got; out.push(got); continue; }
        first.iban = first.iban || got.iban;
        first.name = first.name || got.name;
        first.currency = first.currency || got.currency;
        first.hash = first.hash || got.hash;
      }
      return out;
    };

    let accts = buildAccts(collect(session));
    // Fallback: el POST no trajo cuentas usables pero sí hay session_id → pídelas con GET.
    // Algunos bancos (p.ej. Revolut) rellenan las cuentas con un pequeño retardo tras autorizar,
    // así que reintentamos el GET un par de veces con espera.
    let getFailed = false;
    if (!accts.length && sessionId) {
      const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
      for (let attempt = 0; attempt < 3 && !accts.length; attempt++) {
        if (attempt > 0) await sleep(1200);
        try {
          const full = await ebApi(jwt!, `/sessions/${sessionId}`);
          accts = buildAccts(collect(full));
        } catch (_) {
          getFailed = true;
          break;   // un error (404/permiso) no se va a arreglar reintentando
        }
      }
    }
    /* «SIN CUENTAS» SOLO VALE CONFIRMADO (revisión del 12/10). Si el GET no llegó a responder
       (red, 5xx, 404 pasajero) no se sabe qué cuentas autorizó: escribir el enlace con cero
       cuentas y sin cursor destruía lo que había por un fallo que se arregla reintentando, y
       la reconexión siguiente ya no tenía con qué comparar para conservar el cursor.
       Se sale ANTES de tocar la fila: el enlace se queda como lo dejó `bank-connect`
       (pendiente, con sus cuentas y su `last_sync`) y la app recibe el código genérico. Es lo
       que pasaba hasta ahora, pero por accidente: el `catch` de arriba asignaba a una
       variable sin declarar y en Deno, que es modo estricto, eso lanzaba. */
    if (!accts.length && getFailed) throw new CallbackFallo("error", "GET /sessions sin respuesta");
    // Renovar sin cuenta legible no quita la que había: se cierra el permiso nuevo y se avisa igual.
    if (renueva && !accts.length && sesionNueva) {
      try { await revocarSesionEB(sesionNueva, { jwt }); } catch (_) { /* lo mejor posible */ }
      const nolink = codigoNolink(link.aspsp_name || "");
      if (fromApp) return backToApp(false, nolink);
      return Response.redirect(`${APP_URL}?bank=error&msg=${encodeURIComponent(nolink)}`, 302);
    }
    if (renueva && !accts.length) throw new CallbackFallo("sin_cuenta");
    const uid = accts.length ? accts[0].uid : null;   // primera cuenta = "primaria" (retrocompat)
    const iban = accts.length ? accts[0].iban : null;

    /* RECONECTAR CONSERVA EL CURSOR (11/10). Antes `last_sync` volvía siempre a null y el
       enlace arrancaba como nuevo: lo que el banco apuntó entre la última sincronización y la
       reconexión, si caía antes de la ventana de siempre, no se pedía nunca. Con las MISMAS
       cuentas no se toca: la lectura siguiente ve el hueco y lo recupera por trozos como
       cualquier otro. Si las cuentas cambian, o es la primera vez, null como siempre (el
       cursor es del enlace y una cuenta nueva no puede heredarlo: ver `reconnect.ts`).
       Los acuses que tuviera un móvil de antes de reconectar dejan de valer solos: van
       ligados a `state_issued_at`, que `bank-connect` renovó al empezar (`ackLinkKey`); al
       renovar un enlace vivo cambia más tarde, cuando el permiso nuevo entra en vigor. */
    const keep = !!uid && keepsCursor(link, accts);
    /* MODO CONFIRMACIÓN (P2-01). Con cuenta legible, el enlace se queda en `pending` con la huella
       de un token de un solo uso en `state`; `bank-sync` solo lee enlaces `active`, así que nada
       se descarga hasta que la app del mismo usuario lo confirme. Sin cuenta legible no hay nada
       que proteger y sigue como siempre (`error` + `nolink`).
       Al renovar, el permiso nuevo espera APARTE en `renov` y el enlace sigue con el suyo: si nadie
       confirma (la vuelta cayó en otro navegador), no se ha cortado nada. */
    const token = confirmar && uid ? nuevoTokenConfirmacion() : null;
    const huella = token ? await huellaConfirmacion(token) : null;
    const guardadaCifrada = await encryptSessionId(sessionId);
    const ahora = new Date().toISOString();
    const nuevo = { session_id: guardadaCifrada, account_uid: uid, iban, accounts: accts };
    const entra = {
      ...nuevo,
      ...(keep ? {} : { last_sync: null }),
      updated_at: ahora,
    };
    // deno-lint-ignore no-explicit-any
    let patch: any;
    if (renueva) {
      const dado = Date.parse(session?.access?.valid_until || "");
      const valid_until = new Date(isNaN(dado) ? issued + 89 * 24 * 3600 * 1000 : dado).toISOString();
      patch = token
        ? { state: huella, renov: { ...nuevo, valid_until, conserva: keep, para: huella, emitido }, updated_at: ahora }
        : { ...entra, valid_until, status: "active", state_issued_at: ahora, renov_issued_at: null, renov: null };
    } else {
      patch = { ...entra, status: uid ? (token ? "pending" : "active") : "error", ...(token ? { state: huella } : {}) };
    }
    // El canje puede tardar: bank-connect reutiliza esta misma fila para otra
    // autorización. Solo la generación que consumimos sigue siendo nuestra;
    // state=null por sí solo tampoco basta si el callback nuevo ya lo gastó.
    let save = admin.from("bank_links").update(patch).eq("id", link.id).eq("user_id", link.user_id).is("state", null);
    save = link.state_issued_at == null
      ? save.is("state_issued_at", null)
      : save.eq("state_issued_at", link.state_issued_at);
    if (renueva) save = save.eq("renov_issued_at", link.renov_issued_at);
    sesionPuedeEstarGuardada = true;
    const saved = await save.select("id");
    // Cero filas y sin error = el filtro no casó (otra generación ganó): consta que NO se escribió.
    if (!saved?.error && Array.isArray(saved?.data) && saved.data.length === 0) sesionPuedeEstarGuardada = false;
    // También puede desaparecer la fila después del consumo: cero filas sin error
    // no confirma que la sesión se haya guardado. No anunciar éxito ni reintentar.
    if (saved?.error || !Array.isArray(saved?.data)
      || saved.data.length !== 1 || saved.data[0]?.id !== link.id) {
      throw new CallbackFallo("error", "enlace no guardado");
    }

    // Si autorizó pero no obtuvimos una cuenta legible, no mentimos con "bank=ok".
    if (!uid) {
      // CAUSA REAL (confirmada por la FAQ de Enable Banking): en MODO RESTRINGIDO la API compara las
      // cuentas autorizadas contra las que tienes ENLAZADAS (whitelisted) en el panel y descarta el resto.
      // Una sesión autorizada que vuelve con 0 cuentas ⇒ esta cuenta NO está dada de alta en la app.
      // No es un bug de código: hay que enlazarla en el control panel. Devolvemos un código corto
      // (`nolink:<banco>`) que la app traduce a un mensaje accionable en el idioma del usuario.
      if (sessionId) {
        const nolink = codigoNolink(link.aspsp_name || "");
        if (fromApp) return backToApp(false, nolink);
        return Response.redirect(`${APP_URL}?bank=error&msg=${encodeURIComponent(nolink)}`, 302);
      }
      throw new CallbackFallo("sin_cuenta");
    }

    // El token solo viaja a quien vuelve del banco. En la APK, `back.html` lo reenvía dentro de
    // `msg` (`micartera://bank?msg=confirm:<token>`), que es lo único que la APK 64 pasa a la web.
    if (token) {
      return Response.redirect(fromApp ? `${APP_URL}back.html?confirm=${token}` : `${APP_URL}?bank=confirm&t=${token}`, 302);
    }
    if (fromApp) return backToApp(true);
    return Response.redirect(`${APP_URL}?bank=ok`, 302);
  } catch (e) {
    const msg = codigoCallback(e);
    let revocada: boolean | null = null;
    if (sesionNueva && !sesionPuedeEstarGuardada) {
      try { revocada = (await revocarSesionEB(sesionNueva, { jwt })).ok; } catch (_) { revocada = false; }
    }
    // Ni la query OAuth ni el mensaje de BD/proveedor son necesarios para distinguir la ruta.
    const detalle = JSON.stringify({ code: msg, codePresent: !!code, statePresent: !!state, bankError: !!(ebError || hasErrorDescription), ...(revocada === null ? {} : { huerfanaRevocada: revocada }) });
    console.error("bank-callback " + msg + ": " + detalle);
    if (admin && userId) {
      try {
        await admin.from("app_events").insert({
          user_id: userId, email: null, kind: "error",
          message: "BANK-CALLBACK: " + msg,
          detail: detalle,
          app_version: "edge", platform: fromApp ? "android" : "web",
        });
      } catch (_) { /* diagnóstico opcional */ }
    }
    if (fromApp) return backToApp(false, msg);
    return Response.redirect(`${APP_URL}?bank=error&msg=${encodeURIComponent(msg)}`, 302);
  }
});
