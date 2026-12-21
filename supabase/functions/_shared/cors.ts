// ============================================================
// CORS con LISTA BLANCA de orígenes (2026-07-25).
//
// Hasta ahora todas las funciones respondían `Access-Control-Allow-Origin: *`. Eso significa
// que CUALQUIER página de internet puede llamarlas desde el navegador de quien la visite. Con
// `verify_jwt = true` hace falta además el token del usuario, así que no es una puerta abierta
// —el navegador no adjunta el JWT solo, va en una cabecera que pone nuestro cliente—, pero el
// `*` regala una capa gratis: si alguna vez se filtra un token (una extensión, un log, un
// copia-pega en un foro), con `*` se explota desde cualquier web y con lista blanca no.
// Y en las funciones SIN JWT (ingest) el `*` es directamente un problema.
//
// Cómo funciona: se ECHA de vuelta el Origin recibido solo si está permitido. Si no lo está,
// no se manda la cabecera y el navegador bloquea la respuesta. Lo que NO cambia: curl, el cron
// de keepalive y el lector nativo de Android no son navegadores y siguen funcionando igual —
// CORS es una protección del navegador, no un cortafuegos.
//
// El origen de producción sale de APP_URL (el mismo secreto que ya usa bank-callback), así que
// mudar la app de dominio no obliga a tocar código.
// ============================================================

const LOCAL = [
  "https://localhost",      // WebView de la APK (capacitor.config.json → androidScheme: "https")
  "capacitor://localhost",  // iOS / esquema capacitor por si algún día
  "ionic://localhost",
];

function appOrigin(): string | null {
  try { return new URL(Deno.env.get("APP_URL") || "https://juanjoavila.github.io/Aely/").origin; }
  catch { return null; }
}

/* `http://localhost:*` EN PRODUCCIÓN (P3-10, auditoría del 14/11). Sirve para el desarrollo y los
   e2e contra el proyecto de verdad, pero también deja pasar a cualquier servidor local del equipo
   de quien use la app (otra app, una extensión con página local). Hace falta además el JWT, así
   que el riesgo es bajo, y cerrarlo rompe el desarrollo local contra producción: lo decide el
   dueño (pregunta 9 del triage del 18/11). Mientras tanto queda PREPARADO y APAGADO: sin el
   secreto, como siempre; con `ALLOW_LOCAL_ORIGINS=0`, solo pasan la app publicada y la WebView de
   la APK (`https://localhost`, que no es este caso). Volver atrás = borrar el secreto. */
export function localOriginsAllowed(): boolean {
  // Sin permiso de entorno (tests con `--allow-env` acotado) cuenta como ausente: lo de siempre.
  try { return Deno.env.get("ALLOW_LOCAL_ORIGINS") !== "0"; } catch { return true; }
}

export function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  if (LOCAL.indexOf(origin) >= 0) return true;
  if (origin === appOrigin()) return true;
  // Desarrollo y e2e: `serve public -l 4173`, vite, lo que sea, en la máquina de uno.
  return localOriginsAllowed() && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

const BASE = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-ingest-token, x-aely-datos",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Max-Age": "86400",
  // Sin esto, una caché intermedia podría servirle a un origen la respuesta con el ACAO de otro.
  "Vary": "Origin",
};

export function corsFor(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin");
  if (!isAllowedOrigin(origin)) return { ...BASE };
  return { ...BASE, "Access-Control-Allow-Origin": origin as string };
}

export function jsonRespCors(req: Request, obj: unknown, status = 200): Response {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...corsFor(req), "Content-Type": "application/json" },
  });
}

export function preflight(req: Request): Response | null {
  if (req.method !== "OPTIONS") return null;
  return new Response("ok", { headers: corsFor(req) });
}

/* UNA EXCEPCIÓN NO SE ESCRIBE TAL CUAL (s19, AMENAZAS fila 9). La que nadie captura la imprime Deno
   entera en los logs de la función, y su mensaje puede citar el cuerpo («"Has gastado…" is not valid
   JSON») o una URL con token. Aquí sale lo que sirve para encontrarla: función, clase cerrada, tipo y
   fichero:línea. Nunca el mensaje. Sin imports a propósito: los arneses cargan este fichero suelto. */
export function falloCerrado(fn: string, e: unknown): string {
  const err = (e && typeof e === "object" ? e : {}) as { name?: unknown; code?: unknown; message?: unknown; stack?: unknown };
  const msg = typeof e === "string" ? e : String(typeof err.message === "string" ? err.message : "");
  const sql = [String(err.code ?? ""), msg].map((x) => x.match(/\b(23505|23503|23502|22P02|22003|42501|42703|42P01|PGRST\d{3})\b/)).find(Boolean);
  const eb = msg.match(/^EB ([1-5]\d{2})\b/);
  const code = sql ? sql[1] : eb ? "eb_" + eb[1] : /timeout|timed out|abort/i.test(msg) ? "timeout"
    : /fetch|network|connection/i.test(msg) ? "network" : "unavailable";
  const tipos = ["Error", "TypeError", "RangeError", "SyntaxError", "ReferenceError", "URIError", "AbortError", "TimeoutError", "InvalidCharacterError"];
  const tipo = tipos.includes(String(err.name)) ? String(err.name) : "otro";
  // El stack empieza repitiendo el mensaje: se quita antes de buscar la posición.
  const pila = (typeof err.stack === "string" ? err.stack : "").split(msg || "\u0000").join("");
  const sitio = pila.match(/^\s+at .*?([a-z_-]{1,40}\.ts):(\d{1,5}):(\d{1,5})\)?$/m);
  return JSON.stringify({ ev: "edge_error", fn: /^[a-z-]{1,40}$/.test(fn) ? fn : "?", code, tipo, sitio: sitio ? `${sitio[1]}:${sitio[2]}:${sitio[3]}` : null });
}

/**
 * Envuelve el handler de una función: responde el preflight y REESCRIBE la cabecera de origen
 * de la respuesta.
 *
 * Se hace envolviendo y no tocando cada `jsonResp(...)` a propósito: hay decenas de puntos de
 * retorno repartidos por diez funciones, y una lista blanca que se aplica «en casi todos» los
 * sitios no es una lista blanca. Aquí pasa TODA respuesta por el mismo sitio, incluidas las de
 * los `catch`, que son justo las que se olvidan.
 */
export function withCors(handler: (req: Request) => Response | Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    const pre = preflight(req);
    if (pre) return pre;
    let res: Response;
    try { res = await handler(req); } catch (e) {
      const fn = new URL(req.url).pathname.split("/").filter((x) => x && x !== "functions" && x !== "v1")[0] || "";
      console.error(falloCerrado(fn, e));
      res = new Response(JSON.stringify({ ok: false, error: "error" }), { status: 500, headers: { "Content-Type": "application/json" } });
    }
    const h = new Headers(res.headers);
    h.delete("Access-Control-Allow-Origin");   // fuera el "*" que puedan traer los helpers viejos
    const c = corsFor(req);
    for (const k of Object.keys(c)) h.set(k, c[k]);
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  };
}
