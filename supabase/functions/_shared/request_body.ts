// El límite se aplica mientras llegan bytes: req.json()/text() ya habría reservado todo
// el cuerpo. Content-Length es solo un rechazo anticipado, nunca la única protección.
export async function readBodyLimited(req: Request, max: number): Promise<
  { ok: true; text: string } | { ok: false; status: number; error: string }
> {
  const tooLarge = () => ({ ok: false as const, status: 413, error: "cuerpo demasiado grande" });
  if (Number(req.headers.get("content-length") || 0) > max) return tooLarge();
  if (!req.body) return { ok: true, text: "" };
  const reader = req.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0, text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > max) {
        // La respuesta no puede quedar esperando a un emisor que no acepte cancelar.
        void reader.cancel().catch(() => {});
        return tooLarge();
      }
      text += decoder.decode(value, { stream: true });
    }
    return { ok: true, text: text + decoder.decode() };
  } catch (_) {
    void reader.cancel().catch(() => {});
    return { ok: false, status: 400, error: "cuerpo inválido" };
  } finally { reader.releaseLock(); }
}

// Envolventes preventivas aprobadas, no máximos observados en el banco. Se conservan
// los acuses de doce bancos y las credenciales/OTP legítimas sin recortar sus campos.
export const BODY_LIMITS = {
  "bank-aspsps": 16 * 1024, "bank-connect": 16 * 1024,
  "bank-disconnect": 16 * 1024, "bank-sync": 32 * 1024,
  "bank-callback": 1024, "bank-confirm": 1024, "categorize": 8 * 1024, "delete-account": 64 * 1024,
  "myinvestor-connect": 64 * 1024, "myinvestor-sync": 1024,
  "myinvestor-disconnect": 1024, "myinvestor-keepalive": 1024,
  "broker-connect": 2048, "broker-sync": 1024, "broker-disconnect": 1024,
} as const;
export type InputName = keyof typeof BODY_LIMITS;
type ObjectBody = Record<string, unknown>;
const object = (b: unknown): b is ObjectBody => b !== null && typeof b === "object" && !Array.isArray(b);
const text = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const optional = (b: ObjectBody, k: string, rule: (v: unknown) => boolean) => !(k in b) || rule(b[k]);
// Nombre de banco: con NUL, saltos o un emoji partido, Postgres y el proveedor lo rechazan (500).
const banco = (v: unknown): v is string => text(v) && v.length <= 200 && !/[\p{Cc}\p{Cs}]/u.test(v);
// Va en una cabecera hacia MyInvestor: un salto de línea o un carácter fuera de Latin-1 hace lanzar a fetch.
const cabecera = (v: unknown): v is string => text(v) && /^[\t\x20-\x7e\x80-\xff]+$/.test(v.trim());
const country = (v: unknown) => typeof v === "string" && /^[a-z]{2}$/i.test(v);
// Brókers por API (0031): solo los dos que existen, y credenciales con forma de credencial. Una
// clave de Kraken es base64 (≤ ~90) y el Query ID de IBKR son cifras.
const brokerApi = (v: unknown) => v === "ibkr" || v === "kraken";
const cred = (v: unknown) => typeof v === "string" && /^\s*[A-Za-z0-9+/=]{6,200}\s*$/.test(v);
const date = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v))
  && new Date(v).toISOString().slice(0, 10) === v;

export function validInput(name: InputName, b: unknown): b is ObjectBody {
  if (!object(b)) return false;
  switch (name) {
    case "bank-aspsps": return optional(b, "country", country);
    case "bank-connect": return optional(b, "aspsp_name", (v) => v === "" || banco(v))
      && optional(b, "country", country) && optional(b, "platform", (v) => v === "app" || v === "web")
      && optional(b, "confirm", (v) => typeof v === "boolean");
    case "bank-confirm": return typeof b.token === "string" && /^[A-Za-z0-9_-]{43}$/.test(b.token);
    case "bank-disconnect": return banco(b.aspsp_name);
    case "bank-sync": return optional(b, "dateFrom", (v) => typeof v === "string" && date(v.slice(0, 10))
        && (v.length === 10 || /^\d{4}-\d{2}-\d{2}T/.test(v) && Number.isFinite(Date.parse(v))))
      && optional(b, "recoverGaps", (v) => typeof v === "boolean")
      && optional(b, "aspsps", (v) => Array.isArray(v) && v.every((s) => s === null || typeof s === "string"));
    case "categorize": return text(b.merchant) && optional(b, "aiOk", (v) => typeof v === "boolean");
    case "broker-connect": return brokerApi(b.broker) && cred(b.a) && cred(b.b)
      && (b.broker !== "ibkr" || /^\s*\d{1,15}\s*$/.test(String(b.b))) && Object.keys(b).length === 3;
    case "broker-sync": return brokerApi(b.broker) && optional(b, "userInitiated", (v) => typeof v === "boolean");
    case "broker-disconnect": return brokerApi(b.broker) && Object.keys(b).length === 1;
    case "delete-account": return text(b.password);
    // El cliente actual siempre puede mandar el booleano. Cerrar este objeto a{}
    // como hacía PR211 rompería la señal manual y sus contadores de la fuente OPS08.
    // El legado también manda "true" como texto: sigue siendo automático, nunca
    // manual. La comparación estricta del handler conserva ese oráculo del contador.
    case "myinvestor-sync": return true;
    case "myinvestor-connect": {
      if (!optional(b, "storeTokens", (v) => typeof v === "boolean") || !cabecera(b.deviceId) || b.deviceId.trim().length > 256) return false;
      if (b.storeTokens === true) return cabecera(b.accessToken)
        && optional(b, "refreshToken", (v) => v === null || typeof v === "string")
        && optional(b, "refreshExpiresIn", (v) => v === null || typeof v === "number" && Number.isFinite(v) && v >= 0
          && Number.isFinite(new Date(Date.now() + v * 1000).getTime()));
      if (!text(b.customerId) || !text(b.password)) return false;
      // OTP parcial/null sigue siendo login normal y los números conservan la
      // conversión que ya usa el handler; no se reinterpretan como objetos.
      return ["otpId", "signatureRequestId", "code"].every((k) => optional(b, k,
        (v) => v == null || typeof v === "string" || typeof v === "number" && Number.isFinite(v)));
    }
    default: return Object.keys(b).length === 0;
  }
}

export async function readInput(req: Request, name: InputName): Promise<
  { ok: true; body: ObjectBody } | { ok: false; status: number; error: string }
> {
  const read = await readBodyLimited(req, BODY_LIMITS[name]);
  if (!read.ok) return read;
  let body: unknown;
  try { body = read.text === "" ? {} : JSON.parse(read.text); }
  catch (_) { return { ok: false, status: 400, error: "cuerpo inválido" }; }
  if (!validInput(name, body)) return { ok: false, status: 400, error: "cuerpo inválido" };
  return { ok: true, body };
}
