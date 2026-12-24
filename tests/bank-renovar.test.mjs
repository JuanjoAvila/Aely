// Renovar un banco que FUNCIONA no lo toca hasta tener el permiso nuevo guardado (23/12/2026).
// Antes, pulsar «Renovar» ya dejaba el enlace en `pending`: si el banco fallaba, o la vuelta no se
// confirmaba, se paraban saldo y movimientos de un permiso al que le quedaban semanas.
// Handlers REALES de bank-connect, bank-callback, bank-confirm, bank-disconnect y bank-sync sobre
// la misma tabla sintética; Enable Banking es un doble que rechaza lo que no se espera. Sin red.
import assert from "node:assert/strict";
import { E, Entrada, CONNECT, CALLBACK, SYNC, baseDatos, handlerSrc, read, FakeDate, reloj, banco, llama, MS, DAY } from "./helpers/banco-sintetico.mjs";

const CONFIRM = handlerSrc(read("supabase/functions/bank-confirm/index.ts"));
const DISCONNECT = handlerSrc(read("supabase/functions/bank-disconnect/index.ts"));
// A propósito sin forma de IBAN: el código solo los copia, no los valida.
const IBAN = "iban-inventado-uno", OTRO = "iban-inventado-otro";
const cuentaEB = (uid, iban = IBAN) => ({ uid, account_id: { iban }, currency: "EUR" });
const iso = (ms) => new Date(ms).toISOString();
const MIN = 60000;
let pass = 0;
async function t(name, fn) { reloj.ms = MS; await fn(); pass++; console.log("  ok " + name); }

const ENV = { SUPABASE_URL: "https://sb.invalid", APP_URL: "https://app.invalid/" };
const deno = (onServe) => ({ serve: onServe, env: { get: (k) => ENV[k] } });

function vivo(extra = {}) {
  return Object.assign({
    id: "L1", user_id: "titular", aspsp_name: "CaixaBank", aspsp_country: "ES", status: "active", state: null,
    session_id: "enc:v1:vieja", account_uid: "cx", iban: IBAN, state_issued_at: iso(MS - 30 * DAY),
    valid_until: iso(MS + 59 * DAY), last_sync: iso(MS - DAY), renov_issued_at: null, renov: null,
    accounts: [{ uid: "cx", iban: IBAN, name: null, currency: "EUR", hash: null }],
  }, extra);
}
// Lo que hace que el banco siga entrando. `state` y la marca de la renovación pueden cambiar; esto no.
const FUNCIONA = ["status", "session_id", "account_uid", "iban", "accounts", "valid_until", "last_sync", "state_issued_at"];
const foto = (r) => JSON.stringify(FUNCIONA.map((c) => r[c]));

/** Banco sintético: sesiones creadas y revocadas. `falla` tira el /auth. */
function proveedor({ accounts = [cuentaEB("nuevo")], falla = false, validUntil = iso(MS + 80 * DAY), get } = {}) {
  const p = { creadas: [], revocadas: [], auth: 0, trasCanje: null };
  p.api = async (_jwt, path, init) => {
    if (path === "/auth") { p.auth++; if (falla) throw new Error("EB 503"); return { url: "https://bank.invalid/login" }; }
    if (path === "/sessions") {
      const id = "S" + (p.creadas.length + 1); p.creadas.push(id);
      if (p.trasCanje) await p.trasCanje();
      return { session_id: id, accounts, ...(validUntil ? { access: { valid_until: validUntil } } : {}) };
    }
    if (init?.method === "DELETE") { p.revocadas.push(decodeURIComponent(path.split("/")[2])); return {}; }
    if (get) return get();
    return { accounts };
  };
  return p;
}
const claro = (s) => String(s || "").replace(/^enc:v1:/, "");
const revocar = (p) => async (id) => { await p.api("jwt", "/sessions/" + encodeURIComponent(claro(id)), { method: "DELETE" }); return { ok: true }; };

async function conecta(rows, p, body = {}, { user = "titular", ...opts } = {}) {
  let h;
  new Function("Deno", "createClient", "ebApi", "ebConfig", "ebFailure", "jsonResp", "makeJWT", "withCors", "Date", "revocarSesionGuardada", CONNECT)(
    deno((f) => { h = f; }), () => baseDatos(rows, { user, ...opts }), p.api, () => ({}), E.ebFailure, E.jsonResp, async () => "jwt", (f) => f, FakeDate, revocar(p));
  const res = await h(new Request("https://sb.invalid/functions/v1/bank-connect", { method: "POST", body: JSON.stringify({ aspsp_name: "CaixaBank", ...body }) }));
  return { status: res.status, body: await res.json(), state: rows.find((r) => r.aspsp_name === "CaixaBank")?.state };
}
async function vuelve(rows, p, state, { error = false, ...opts } = {}) {
  let h;
  new Function("Deno", "createClient", "ebApi", "ebConfig", "makeJWT", "encryptSessionId", "CallbackFallo", "codigoCallback", "codigoNolink", "Date", "console", "setTimeout",
    "CONFIRM_PREFIX", "huellaConfirmacion", "nuevoTokenConfirmacion", "stateConConfirmacion", "revocarSesionEB", CALLBACK)(
    deno((f) => { h = f; }), () => baseDatos(rows, opts), p.api, () => ({}), async () => "jwt", async (id) => (id ? "enc:v1:" + id : null),
    Entrada.CallbackFallo, Entrada.codigoCallback, Entrada.codigoNolink, FakeDate, { error() {} }, (f) => setTimeout(f, 0),
    Entrada.CONFIRM_PREFIX, Entrada.huellaConfirmacion, Entrada.nuevoTokenConfirmacion, Entrada.stateConConfirmacion, revocar(p));
  const res = await h(new Request("https://sb.invalid/functions/v1/bank-callback?" + (error ? "error=access_denied" : "code=x") + "&state=" + encodeURIComponent(state)));
  assert.equal(res.status, 302);
  const loc = new URL(res.headers.get("location"));
  return { loc, msg: loc.searchParams.get("msg"), token: loc.searchParams.get("t") || loc.searchParams.get("confirm") };
}
async function confirma(rows, token, { user = "titular", ...opts } = {}) {
  let h;
  new Function("Deno", "createClient", "jsonResp", "withCors", "confirmacionCaducada", "huellaConfirmacion", "Date", "console", CONFIRM)(
    deno((f) => { h = f; }), () => baseDatos(rows, { user, ...opts }), E.jsonResp, (f) => f, Entrada.confirmacionCaducada, Entrada.huellaConfirmacion, FakeDate, { error() {} });
  const res = await h(new Request("https://sb.invalid/functions/v1/bank-confirm", { method: "POST", body: JSON.stringify({ token }) }));
  return { status: res.status, body: await res.json() };
}
async function quita(rows, p, opts = {}) {
  let h;
  new Function("Deno", "createClient", "ebApi", "ebConfig", "ebFailure", "jsonResp", "makeJWT", "decryptSessionId", "withCors", "revocarSesionGuardada", DISCONNECT)(
    deno((f) => { h = f; }), () => baseDatos(rows, { user: "titular", ...opts }), p.api, () => ({}), E.ebFailure, E.jsonResp, async () => "jwt", async (x) => claro(x), (f) => f, revocar(p));
  const res = await h(new Request("https://sb.invalid/functions/v1/bank-disconnect", { method: "POST", body: JSON.stringify({ aspsp_name: "CaixaBank" }) }));
  return res.status;
}
/** Sincroniza de verdad: tiene que traer saldo Y movimientos de esa cuenta. */
async function entra(rows, uid = "cx", body = { recoverGaps: true }) {
  const bank = banco({ uids: [uid] });
  const { data, calls } = await llama(SYNC, rows, bank, body, null, { user: "titular" });
  const txt = JSON.stringify(data.links);
  assert.ok(calls.length > 0 && calls.every((c) => c.uid === uid), "se piden los movimientos de " + uid);
  assert.match(txt, /Compra sint/, "entran movimientos");
  assert.match(txt, /"amount":"?100/, "entra el saldo");
  return data;
}

// ── Lo que se rompió ─────────────────────────────────────────────────────────────────
for (const [modo, body] of [["web con confirmación", { confirm: true }], ["app con confirmación", { confirm: true, platform: "app" }], ["app vieja, sin confirmación", { platform: "app" }]]) {
  await t(modo + ": pulsar Renovar y que el banco no conteste deja entrando saldo y movimientos", async () => {
    const rows = [vivo()], antes = foto(rows[0]), p = proveedor();
    assert.equal((await conecta(rows, p, body)).status, 200);
    assert.equal(foto(rows[0]), antes, "pulsar no cambia nada de lo que funciona");
    await entra(rows);
  });
  await t(modo + ": el banco lo rechaza y todo sigue", async () => {
    const rows = [vivo()], antes = foto(rows[0]), p = proveedor();
    const { state } = await conecta(rows, p, body);
    assert.equal((await vuelve(rows, p, state, { error: true })).msg, "eb_error");
    assert.equal(foto(rows[0]), antes);
    await entra(rows);
  });
  await t(modo + ": autoriza sin cuentas legibles y todo sigue, sin permiso suelto en el banco", async () => {
    const rows = [vivo()], antes = foto(rows[0]), p = proveedor({ accounts: [] });
    const { state } = await conecta(rows, p, body);
    assert.match((await vuelve(rows, p, state)).msg, /^nolink/, "la app recibe el mismo motivo de siempre");
    assert.equal(foto(rows[0]), antes);
    assert.deepEqual(p.revocadas, ["S1"], "se cierra la nueva, nunca la que funciona");
    await entra(rows);
  });
  await t(modo + ": el banco cae al canjear y todo sigue", async () => {
    const rows = [vivo()], antes = foto(rows[0]), p = proveedor({ accounts: [], get: () => { throw new Error("EB 502"); } });
    const { state } = await conecta(rows, p, body);
    assert.equal((await vuelve(rows, p, state)).msg, "error");
    assert.equal(foto(rows[0]), antes);
    assert.deepEqual(p.revocadas, ["S1"]);
    await entra(rows);
  });
}
await t("si el propio /auth falla, la fila ni se toca", async () => {
  const rows = [vivo()], antes = JSON.stringify(rows), p = proveedor({ falla: true });
  assert.equal((await conecta(rows, p, { confirm: true })).status, 500);
  assert.equal(JSON.stringify(rows), antes);
});

// ── Renovar bien ─────────────────────────────────────────────────────────────────────
await t("sin confirmación: al volver cambia todo de golpe y se lee la cuenta nueva", async () => {
  const rows = [vivo()], cursor = rows[0].last_sync, p = proveedor();
  const { state } = await conecta(rows, p);
  reloj.ms += 5 * MIN;
  assert.equal((await vuelve(rows, p, state)).loc.href, "https://app.invalid/?bank=ok");
  const r = rows[0];
  assert.deepEqual([r.status, r.session_id, r.account_uid, r.valid_until, r.state, r.renov, r.renov_issued_at, r.last_sync],
    ["active", "enc:v1:S1", "nuevo", iso(MS + 80 * DAY), null, null, null, cursor]);
  assert.equal(r.state_issued_at, iso(MS + 5 * MIN), "la generación cambia al activar: los acuses de antes dejan de valer");
  assert.deepEqual(p.revocadas, []);
  await entra(rows, "nuevo");
});
await t("con confirmación: hasta confirmar se sigue leyendo lo viejo; al confirmar, lo nuevo", async () => {
  for (const app of [false, true]) {
    reloj.ms = MS;
    const rows = [vivo()], antes = foto(rows[0]), cursor = rows[0].last_sync, p = proveedor();
    const { state } = await conecta(rows, p, { confirm: true, ...(app ? { platform: "app" } : {}) });
    const v = await vuelve(rows, p, state);
    assert.match(v.token, /^[A-Za-z0-9_-]{43}$/);
    assert.ok(!JSON.stringify(rows).includes(v.token), "la fila nunca guarda el token");
    assert.equal(foto(rows[0]), antes);
    await entra(rows.map((r) => ({ ...r })));
    reloj.ms += 3 * MIN;
    assert.deepEqual(await confirma(rows, v.token), { status: 200, body: { ok: true, aspsp_name: "CaixaBank" } });
    const r = rows[0];
    assert.deepEqual([r.status, r.session_id, r.account_uid, r.iban, r.valid_until, r.state, r.renov, r.renov_issued_at, r.last_sync, r.state_issued_at],
      ["active", "enc:v1:S1", "nuevo", IBAN, iso(MS + 80 * DAY), null, null, null, cursor, iso(MS + 3 * MIN)]);
    await entra(rows, "nuevo");
    assert.equal((await confirma(rows, v.token)).body.error, "state", "el token es de un solo uso");
  }
});
await t("el banco devuelve a OTRO navegador: nadie confirma y lo viejo sigue entrando, también al caducar la espera", async () => {
  const rows = [vivo()], antes = foto(rows[0]), p = proveedor();
  const { state } = await conecta(rows, p, { confirm: true });
  const v = await vuelve(rows, p, state);   // aquí acaba: ese navegador no tiene la marca y no llama a bank-confirm
  assert.equal(foto(rows[0]), antes);
  await entra(rows.map((r) => ({ ...r })));
  reloj.ms += 61 * MIN;
  assert.equal((await confirma(rows, v.token)).body.error, "caducado");
  assert.equal(foto(rows[0]), antes);
  await entra(rows.map((r) => ({ ...r })));
  // Y volver a renovar desde el navegador bueno termina bien y cierra el permiso que quedó suelto.
  const otra = await conecta(rows, p, { confirm: true });
  assert.deepEqual(p.revocadas, ["S1"]);
  assert.equal(foto(rows[0]), antes);
  const v2 = await vuelve(rows, p, otra.state);
  assert.equal((await confirma(rows, v2.token)).status, 200);
  assert.equal(rows[0].session_id, "enc:v1:S2");
});
await t("si el banco no dice hasta cuándo vale, 89 días desde la pulsación; si vuelven otras cuentas, cursor a cero", async () => {
  for (const body of [{}, { confirm: true }]) {
    const rows = [vivo()], p = proveedor({ accounts: [cuentaEB("nuevo", OTRO)], validUntil: null });
    const { state } = await conecta(rows, p, body);
    const v = await vuelve(rows, p, state);
    if (body.confirm) { assert.notEqual(rows[0].last_sync, null, "sin confirmar, el cursor viejo sigue"); assert.equal((await confirma(rows, v.token)).status, 200); }
    assert.equal(rows[0].valid_until, iso(MS + 89 * DAY));
    assert.equal(rows[0].last_sync, null);
  }
});

// ── Carreras ─────────────────────────────────────────────────────────────────────────
await t("dos pulsaciones o dos móviles: la vuelta vieja no vale y la segunda termina", async () => {
  const rows = [vivo()], antes = foto(rows[0]), p = proveedor();
  const a = await conecta(rows, p, { confirm: true });
  reloj.ms += 1000;
  const b = await conecta(rows, p, { confirm: true });
  assert.notEqual(a.state, b.state);
  assert.equal((await vuelve(rows, p, a.state)).msg, "state");
  assert.equal(p.creadas.length, 0, "ni se canjea");
  assert.equal(foto(rows[0]), antes);
  const v = await vuelve(rows, p, b.state);
  assert.equal((await confirma(rows, v.token)).status, 200);
  assert.equal(rows[0].session_id, "enc:v1:S1");
});
await t("el segundo móvil pulsa mientras el primero canjea: el permiso del primero se cierra y nada se corta", async () => {
  for (const body of [{}, { confirm: true }]) {
    reloj.ms = MS;
    const rows = [vivo()], antes = foto(rows[0]), p = proveedor();
    const a = await conecta(rows, p, body);
    let b;
    p.trasCanje = async () => { p.trasCanje = null; reloj.ms += 1000; b = await conecta(rows, p, body); };
    assert.equal((await vuelve(rows, p, a.state)).msg, "error");
    assert.equal(foto(rows[0]), antes);
    assert.deepEqual(p.revocadas, ["S1"]);
    const v = await vuelve(rows, p, b.state);
    if (body.confirm) assert.equal((await confirma(rows, v.token)).status, 200);
    assert.equal(rows[0].session_id, "enc:v1:S2");
  }
});
await t("pulsar justo cuando otro móvil acaba de activar no pisa lo recién activado", async () => {
  // La foto de bank-connect dice `expired`; antes de escribir, otro móvil termina de conectar.
  const rows = [vivo({ status: "expired" })], p = proveedor();
  const r = await conecta(rows, p, { confirm: true }, { trasLeer: (f) => Object.assign(f[0], { status: "active", session_id: "enc:v1:recien", state_issued_at: iso(MS) }) });
  assert.equal(r.status, 200);
  assert.deepEqual([rows[0].status, rows[0].session_id], ["active", "enc:v1:recien"]);
  assert.ok(rows[0].state);
});
await t("miembro: su confirmación ajena no activa ni corta nada", async () => {
  const rows = [vivo()], antes = foto(rows[0]), p = proveedor();
  const v = await vuelve(rows, p, (await conecta(rows, p, { confirm: true })).state);
  assert.equal((await confirma(rows, v.token, { user: "ajeno" })).body.error, "state");
  assert.equal(foto(rows[0]), antes);
  assert.equal((await confirma(rows, v.token)).status, 200);
});
await t("vuelta con el state caducado (más de 30 min): error y lo viejo sigue", async () => {
  const rows = [vivo()], antes = foto(rows[0]), p = proveedor();
  const { state } = await conecta(rows, p, { confirm: true });
  reloj.ms += 31 * MIN;
  assert.equal((await vuelve(rows, p, state)).msg, "caducado");
  assert.equal(foto(rows[0]), antes);
});
await t("quitar el banco con la renovación sin confirmar cierra los DOS permisos", async () => {
  const rows = [vivo()], p = proveedor();
  await vuelve(rows, p, (await conecta(rows, p, { confirm: true })).state);
  assert.equal(await quita(rows, p), 200);
  assert.equal(rows.length, 0);
  assert.deepEqual(p.revocadas.sort(), ["S1", "vieja"]);
});
await t("quitar el banco mientras el permiso nuevo llega: tampoco queda ninguno suelto", async () => {
  // a) la vuelta guarda el nuevo entre la lectura y el borrado de bank-disconnect
  const rows = [vivo()], p = proveedor();
  await conecta(rows, p, { confirm: true });
  assert.equal(await quita(rows, p, { trasLeer: (f) => { f[0].renov = { session_id: "enc:v1:tardia" }; } }), 200);
  assert.deepEqual(p.revocadas.sort(), ["tardia", "vieja"]);
  // b) se quita mientras el callback canjea
  const rows2 = [vivo()], p2 = proveedor();
  const { state } = await conecta(rows2, p2, { confirm: true });
  p2.trasCanje = async () => { assert.equal(await quita(rows2, p2), 200); };
  assert.equal((await vuelve(rows2, p2, state)).msg, "error");
  assert.equal(rows2.length, 0);
  assert.deepEqual(p2.revocadas.sort(), ["S1", "vieja"]);
});
await t("el permiso viejo caduca a media renovación: confirmar lo activa igual", async () => {
  const rows = [vivo()], p = proveedor();
  const v = await vuelve(rows, p, (await conecta(rows, p, { confirm: true })).state);
  rows[0].status = "expired";   // lo que escribe bank-sync cuando el banco dice que ya no vale
  assert.equal((await confirma(rows, v.token)).status, 200);
  assert.deepEqual([rows[0].status, rows[0].session_id], ["active", "enc:v1:S1"]);
});
await t("un guardado que falla en la base no anuncia éxito ni corta lo viejo", async () => {
  const rows = [vivo()], antes = foto(rows[0]), p = proveedor();
  assert.equal((await conecta(rows, p, { confirm: true }, { failUpdate: () => true })).status, 500);
  assert.equal(foto(rows[0]), antes);
  const v = await vuelve(rows, p, (await conecta(rows, p, { confirm: true })).state);
  assert.equal((await confirma(rows, v.token, { failUpdate: () => true })).status, 409);
  assert.equal(foto(rows[0]), antes);
});
await t("los acuses del móvil siguen valiendo tras pulsar sin renovar: no se pierde ni se repite nada", async () => {
  const rows = [vivo({ last_sync: iso(MS - 20 * DAY) })], p = proveedor();
  const d = await entra(rows, "cx", { recoverGaps: true, acks: {} });
  const ack = d.links.find((l) => l.ack)?.ack;
  assert.ok(ack, "bank-sync entrega acuse");
  const cursor = rows[0].last_sync;
  await conecta(rows, p, { confirm: true });
  await entra(rows, "cx", { recoverGaps: true, acks: { CaixaBank: ack } });
  assert.notEqual(rows[0].last_sync, cursor, "el acuse de antes de pulsar mueve el cursor");
});

// ── Lo que no cambia ─────────────────────────────────────────────────────────────────
await t("banco nuevo o enlace muerto: pendiente al pulsar, como siempre", async () => {
  for (const status of [null, "expired", "error", "pending"]) {
    const rows = status ? [vivo({ status })] : [], p = proveedor();
    const { state } = await conecta(rows, p, { confirm: true });
    assert.equal(rows.length, 1);
    assert.deepEqual([rows[0].status, rows[0].valid_until, rows[0].state_issued_at], ["pending", iso(MS + 89 * DAY), iso(MS)]);
    const v = await vuelve(rows, p, state);
    assert.deepEqual([rows[0].status, rows[0].session_id], ["pending", "enc:v1:S1"], "sin confirmar no se lee nada");
    assert.equal((await confirma(rows, v.token)).status, 200);
    assert.equal(rows[0].status, "active");
  }
});
await t("marcas de renovación que dejó una versión anterior no se confunden con una nueva", async () => {
  const rows = [vivo({ status: "pending", state_issued_at: iso(MS), state: "s-nuevo", renov_issued_at: iso(MS - 40 * DAY), renov: { session_id: "enc:v1:rancia", para: "confirm:otra" } })], p = proveedor();
  assert.equal((await vuelve(rows, p, "s-nuevo")).loc.href, "https://app.invalid/?bank=ok");
  assert.deepEqual([rows[0].status, rows[0].session_id], ["active", "enc:v1:S1"]);
});
console.log("bank-renovar: " + pass + " PASS; handlers reales, BD y banco sintéticos, sin red");
