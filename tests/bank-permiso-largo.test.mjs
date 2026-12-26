// Cuánto dura el permiso que se pide al banco (26/12/2026). Se pedían 89 días fijos y la mayoría de
// bancos deja 180. Handler REAL de bank-connect con respuestas inventadas de Enable Banking: se pide
// el tope del banco menos un día, y los 89 de siempre en cuanto el dato falte, sea raro o tarde. Sin red.
import assert from "node:assert/strict";
import { E, CONNECT, baseDatos, FakeDate, reloj, MS, DAY } from "./helpers/banco-sintetico.mjs";

const D = 86400; // `maximum_consent_validity` viene en segundos
const BANCO = "Banco Inventado";
const ENV = { SUPABASE_URL: "https://sb.invalid" };
const ficha = (extra) => ({ name: BANCO, country: "ES", ...extra });
const con = (v) => ({ aspsps: [{ name: "Otro Banco", country: "ES", maximum_consent_validity: 30 * D }, ficha({ maximum_consent_validity: v })] });
const eb = (m) => { throw new Error(m); };

/** `lista` responde a /aspsps; `auth(dias, n)` puede rechazar el intento n con esos días. */
async function conecta({ lista, auth = () => {}, rows = [] }) {
  const pedidos = [], listas = [], plazos = [], registro = [];
  let h, vivos = 0;
  const api = async (_jwt, path, init = {}) => {
    if (path.startsWith("/aspsps")) { listas.push(path); return lista(init.signal); }
    assert.equal(path, "/auth");
    const { access, ...resto } = init.body;
    const dias = (Date.parse(access.valid_until) - MS) / DAY;
    pedidos.push({ dias, resto: JSON.stringify(resto) });
    auth(dias, pedidos.length);
    return { url: "https://bank.invalid/login" };
  };
  // El plazo se adelanta para no esperar de verdad, pero se apunta cuánto pedía.
  const pon = (f, ms) => { plazos.push(ms); vivos++; return setTimeout(f, 20); };
  const quita = (id) => { vivos--; clearTimeout(id); };
  new Function("Deno", "createClient", "ebApi", "ebConfig", "ebFailure", "jsonResp", "makeJWT", "withCors", "Date", "revocarSesionGuardada", "setTimeout", "clearTimeout", "console", CONNECT)(
    { serve: (f) => { h = f; }, env: { get: (k) => ENV[k] } }, () => baseDatos(rows, { user: "titular" }), api, () => ({}), E.ebFailure, E.jsonResp,
    async () => "jwt", (f) => f, FakeDate, async () => ({ ok: true }), pon, quita, { error: (...a) => registro.push(a.join(" ")) });
  const res = await h(new Request("https://sb.invalid/functions/v1/bank-connect", { method: "POST", body: JSON.stringify({ aspsp_name: BANCO, country: "ES" }) }));
  assert.equal(vivos, 0, "ningún temporizador queda suelto");
  return { status: res.status, body: await res.json(), dias: pedidos.map((p) => p.dias), pedidos, listas, plazos, registro, rows };
}
const guardado = (r) => (Date.parse(r.rows[0].valid_until) - MS) / DAY;

let pass = 0, mal = 0;
async function t(name, fn) {
  reloj.ms = MS;
  try { await fn(); pass++; console.log("  ok " + name); } catch (e) { mal++; console.error("  MAL " + name + ": " + e.message.split("\n").slice(0, 6).join(" ")); }
}
// Conecta a la primera, con esos días, y lo guardado es lo que se pidió.
async function pideDias(lista, dias, registro = []) {
  const r = await conecta({ lista });
  assert.equal(r.status, 200);
  assert.equal(r.body.url, "https://bank.invalid/login");
  assert.deepEqual(r.dias, [dias]);
  assert.equal(guardado(r), dias);
  // Solo se apunta que la lista falló o tardó: texto cerrado, sin banco, usuario ni error del proveedor.
  assert.deepEqual(r.registro, registro);
  return r;
}

await t("un banco que deja 180 días: se piden 179", async () => {
  const r = await pideDias(() => con(180 * D), 179);
  assert.deepEqual(r.listas, ["/aspsps?country=ES&psu_type=personal"], "una sola consulta, solo de su país");
});
await t("un banco que deja 90 días: se piden 89, como hasta ahora", () => pideDias(() => con(90 * D), 89));
await t("un banco que deja menos de 89 días: se respeta su tope", () => pideDias(() => con(30 * D), 29));
for (const [que, v] of [["0", 0], ["negativo", -180 * D], ["texto", String(180 * D)], ["nulo", null], ["sin campo", undefined],
  ["en días en vez de segundos", 180], ["en milisegundos", 180 * DAY], ["un día justo", D]]) {
  await t("tope raro (" + que + "): 89 días", () => pideDias(() => con(v), 89));
}
await t("el banco no está en la lista: 89 días", () => pideDias(() => ({ aspsps: [ficha({ name: "Otro Banco", maximum_consent_validity: 180 * D })] }), 89));
await t("mismo nombre en otro país: no se toma su tope", () => pideDias(() => ({ aspsps: [ficha({ country: "PT", maximum_consent_validity: 180 * D })] }), 89));
await t("banco repetido: manda el tope menor, y uno raro lo deja en 89", async () => {
  await pideDias(() => ({ aspsps: [ficha({ maximum_consent_validity: 180 * D }), ficha({ maximum_consent_validity: 120 * D })] }), 119);
  await pideDias(() => ({ aspsps: [ficha({ maximum_consent_validity: 180 * D }), ficha({})] }), 89);
});
for (const [que, v, apunta] of [["vacía", {}], ["nula", null], ["texto", "<html>"], ["aspsps que no es lista", { aspsps: "x" }, "falló"], ["con huecos", { aspsps: [null] }]]) {
  await t("lista " + que + ": 89 días", () => pideDias(() => v, 89, apunta ? ["bank-connect permiso de 89 días: la lista de bancos " + apunta] : []));
}
await t("la lista tarda demasiado: se corta y se piden 89", async () => {
  let cortada = false;
  const r = await pideDias((signal) => new Promise((_, no) => {
    const salva = setTimeout(() => no(new Error("nadie cortó la espera")), 2000);
    signal?.addEventListener("abort", () => { cortada = true; clearTimeout(salva); no(new Error("abortada")); });
  }), 89, ["bank-connect permiso de 89 días: la lista de bancos tardó"]);
  assert.ok(cortada, "la petición se aborta, no se deja colgando");
  assert.equal(r.plazos.length, 1);
  assert.ok(r.plazos[0] <= 3000, "plazo corto: " + r.plazos[0]);
});
await t("la lista da error 500: 89 días", () => pideDias(() => eb("EB 500 ASPSP_ERROR"), 89, ["bank-connect permiso de 89 días: la lista de bancos falló"]));

for (const fallo of ["EB 422 WRONG_REQUEST_PARAMETERS", "EB 422 WRONG_DATE_INTERVAL", "EB 422 CODIGO_INVENTADO", "EB 422", "EB 400"]) await t("rechaza la fecha larga (" + fallo + "): un solo reintento con 89, y se guarda la que valió", async () => {
  const r = await conecta({ lista: () => con(180 * D), auth: (dias) => { if (dias > 89) eb(fallo); } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.dias, [179, 89]);
  assert.equal(r.pedidos[0].resto, r.pedidos[1].resto, "solo cambia la fecha: mismo state");
  assert.equal(guardado(r), 89);
  assert.equal(r.listas.length, 1);
});
await t("también rechaza la de 89: no hay tercer intento ni se guarda nada", async () => {
  const r = await conecta({ lista: () => con(180 * D), auth: () => eb("EB 422 WRONG_REQUEST_PARAMETERS") });
  assert.equal(r.status, 500);
  assert.deepEqual(r.dias, [179, 89]);
  assert.equal(r.rows.length, 0);
});
await t("un banco que no existe sigue siendo un 400, tras el reintento", async () => {
  const r = await conecta({ lista: () => con(180 * D), auth: () => eb("EB 422 WRONG_ASPSP_PROVIDED") });
  assert.equal(r.status, 400);
  assert.deepEqual(r.dias, [179, 89]);
});
await t("si ya se pedían 89, el rechazo no se repite", async () => {
  const r = await conecta({ lista: () => con(90 * D), auth: () => eb("EB 422 WRONG_REQUEST_PARAMETERS") });
  assert.equal(r.status, 500);
  assert.deepEqual(r.dias, [89]);
});
for (const [fallo, status] of [["EB 401 UNAUTHORIZED_ACCESS", 500], ["EB 403 ACCESS_DENIED", 500], ["EB 429 ASPSP_RATE_LIMIT_EXCEEDED", 500], ["EB 500 WRONG_REQUEST_PARAMETERS", 500], ["EB 503", 500], ["sin red", 500]]) {
  await t("otro fallo (" + fallo + ") no se reintenta", async () => {
    const r = await conecta({ lista: () => con(180 * D), auth: () => eb(fallo) });
    assert.equal(r.status, status);
    assert.deepEqual(r.dias, [179]);
    assert.equal(r.rows.length, 0);
  });
}
await t("renovar un banco vivo pide el permiso largo y no toca la fecha del que funciona", async () => {
  const antes = new Date(MS + 5 * DAY).toISOString();
  const rows = [{ id: "L1", user_id: "titular", aspsp_name: BANCO, aspsp_country: "ES", status: "active", state: null, session_id: "enc:v1:s", state_issued_at: null, valid_until: antes, renov: null }];
  const r = await conecta({ lista: () => con(180 * D), rows });
  assert.equal(r.status, 200);
  assert.deepEqual(r.dias, [179]);
  assert.equal(rows[0].valid_until, antes);
  assert.equal(rows[0].status, "active");
});

console.log("bank-permiso-largo: " + pass + " bien, " + mal + " mal");
if (mal) process.exit(1);
