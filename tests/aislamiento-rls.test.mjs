#!/usr/bin/env node
/** Aislamiento entre usuarios con una BD de verdad (camino a vender, V1 · 02/12/2026).
 *
 *  Los tests de Hogar prueban el cliente contra un Supabase FALSO; nada comprobaba que la BD
 *  misma impida a un usuario leer o tocar lo de otro. Este test crea dos usuarios en un Supabase
 *  LOCAL o de pruebas y, tabla por tabla, mira que B no ve, no cambia, no borra y no escribe en
 *  nombre de A; que A no se puede hacer admin; y que borrar a A se lleva todas sus filas (la
 *  cascada de la que depende `delete-account`).
 *
 *  NUNCA contra producción: aborta si la URL es la del proyecto real. Sin entorno se salta en
 *  verde (este PC no tiene Docker ni la CLI de Supabase). Cómo lanzarlo: docs/SETUP-SUPABASE.md,
 *  «Test de aislamiento entre usuarios».
 *
 *    AELY_RLS_URL=http://127.0.0.1:54321 AELY_RLS_ANON=... AELY_RLS_SERVICE=... \
 *      node tests/aislamiento-rls.test.mjs
 */
import assert from "node:assert/strict";

const URL = (process.env.AELY_RLS_URL || "").replace(/\/+$/, "");
const ANON = process.env.AELY_RLS_ANON || "";
const SERVICE = process.env.AELY_RLS_SERVICE || "";
// El ref del proyecto real. Si alguien copia las variables de producción por error, se para aquí
// antes de crear un solo usuario.
const PROD_REF = "sfyfjagbnhbplrljpbvh";

console.log("aislamiento-rls");
if (!URL || !ANON || !SERVICE) {
  console.log("  - sin AELY_RLS_URL/ANON/SERVICE: se salta (ver docs/SETUP-SUPABASE.md)");
  process.exit(0);
}
if (URL.includes(PROD_REF)) {
  console.error("  ✗ AELY_RLS_URL apunta a PRODUCCIÓN. Este test crea y borra usuarios: solo local o pruebas.");
  process.exit(1);
}

let n = 0;
async function t(name, fn) {
  try { await fn(); n++; console.log(`  ✓ ${name}`); }
  catch (e) { console.error(`  ✗ ${name}`); throw e; }
}

async function call(path, { key, jwt, method = "GET", body, prefer } = {}) {
  const headers = { apikey: key, Authorization: "Bearer " + (jwt || key), "Content-Type": "application/json" };
  if (prefer) headers.Prefer = prefer;
  const r = await fetch(URL + path, { method, headers, body: body == null ? undefined : JSON.stringify(body) });
  const txt = await r.text();
  let json = null; try { json = txt ? JSON.parse(txt) : null; } catch { /* texto plano */ }
  return { status: r.status, json };
}
const svc = (path, o = {}) => call(path, { ...o, key: SERVICE });
const as = (u, path, o = {}) => call(path, { ...o, key: ANON, jwt: u.jwt });

async function makeUser(tag) {
  const email = `rls-${tag}-${Date.now()}@aely.test`;
  const password = "Rls-" + crypto.randomUUID();
  const c = await svc("/auth/v1/admin/users", { method: "POST", body: { email, password, email_confirm: true } });
  assert.ok(c.status < 300, `crear usuario ${tag}: ${c.status}`);
  const s = await call("/auth/v1/token?grant_type=password", { key: ANON, method: "POST", body: { email, password } });
  assert.equal(s.status, 200, `login ${tag}`);
  return { id: c.json.id, jwt: s.json.access_token };
}
const delUser = (u) => svc("/auth/v1/admin/users/" + u.id, { method: "DELETE" });

// Una denegación vale como 401/403 (sin privilegio) o como «0 filas» (RLS filtra en silencio).
const denegado = (r) => r.status === 401 || r.status === 403 || (Array.isArray(r.json) && r.json.length === 0);

const A = await makeUser("a");
const B = await makeUser("b");
// C no tiene ninguna fila: sirve de víctima para los POST de B sin chocar con un índice único
// (con A daba 409 por clave duplicada y el test lo aceptaba como «bloqueado» sin probar la RLS).
const C = await makeUser("c");
let aBorrado = false;
const rateBucket = "rls-" + crypto.randomUUID();
const cronName = "rls-" + crypto.randomUUID();
try {
  const hid = crypto.randomUUID();
  // Siembra de A. Lo que el cliente puede escribir lo escribe A con su sesión (así se prueba
  // también que su política le deja); lo que solo escribe el servidor va por service_role.
  const propias = [
    ["expenses", { user_id: A.id, fecha: new Date().toISOString(), importe: 12.34, comercio: "rls" }],
    ["app_state", { user_id: A.id, data: { rls: 1 } }],
    ["state_backups", { user_id: A.id, data: { rls: 1 } }],
    ["ingest_tokens", { user_id: A.id, token: "rls-" + crypto.randomUUID() }],
  ];
  for (const [tabla, fila] of propias) {
    const r = await as(A, "/rest/v1/" + tabla, { method: "POST", body: fila, prefer: "return=minimal" });
    assert.ok(r.status < 300, `A escribe en ${tabla}: ${r.status} ${JSON.stringify(r.json)}`);
  }
  {
    const r = await as(A, "/rest/v1/app_events", { method: "POST", body: { user_id: A.id, kind: "ping", message: "rls" }, prefer: "return=minimal" });
    assert.ok(r.status < 300, `A escribe en app_events: ${r.status}`);
  }
  const servidor = [
    ["bank_links", { user_id: A.id, aspsp_name: "RLS Bank" }],
    ["myinvestor_links", { user_id: A.id }],
    ["broker_links", { user_id: A.id, broker: "kraken" }],
    ["households", { id: hid, invite_code: "x", created_by: A.id }],
    ["household_members", { household_id: hid, user_id: A.id, role: "owner" }],
    ["household_snapshots", { household_id: hid, user_id: A.id, payload: { rls: 1 } }],
  ];
  const code = "RLS" + Date.now();
  servidor[3][1].invite_code = code;
  for (const [tabla, fila] of servidor) {
    const r = await svc("/rest/v1/" + tabla, { method: "POST", body: fila, prefer: "return=minimal" });
    assert.ok(r.status < 300, `siembra ${tabla}: ${r.status} ${JSON.stringify(r.json)}`);
  }

  // Columnas que authenticated SÍ puede leer (myinvestor/broker tienen grants por columna:
  // pedir `*` daría 401 por el grant, no por la RLS, y el test no probaría nada).
  const lectura = {
    expenses: "user_id", app_state: "user_id", state_backups: "user_id", ingest_tokens: "user_id",
    app_events: "user_id", bank_links: "user_id", myinvestor_links: "user_id", broker_links: "user_id",
    household_snapshots: "user_id", household_members: "user_id", profiles: "user_id",
  };
  for (const [tabla, col] of Object.entries(lectura)) {
    await t(`B no lee ${tabla} de A`, async () => {
      const r = await as(B, `/rest/v1/${tabla}?select=${col}&${col}=eq.${A.id}`);
      assert.ok(denegado(r), `${tabla}: B ve ${JSON.stringify(r.json)}`);
    });
  }
  // Lectura con `*`: lo que authenticated pueda ver de lo suyo nunca incluye credenciales. Un
  // 401/403 por el grant de columnas también es válido (así están myinvestor/broker).
  const SENSIBLES = ["access_token", "refresh_token", "cred_a", "cred_b", "nonce", "session_id", "secret"];
  for (const tabla of Object.keys(lectura)) {
    await t(`authenticated no recibe columnas sensibles de ${tabla}`, async () => {
      for (const quien of [A, B]) {
        const r = await as(quien, `/rest/v1/${tabla}?select=*&user_id=eq.${A.id}`);
        assert.ok(r.status < 300 || r.status === 401 || r.status === 403, `${tabla} select=*: ${r.status}`);
        for (const fila of Array.isArray(r.json) ? r.json : []) {
          for (const c of SENSIBLES) assert.ok(!(c in fila), `${tabla}: authenticated recibe ${c}`);
        }
        if (quien === B) assert.ok(denegado(r), `${tabla}: B ve ${JSON.stringify(r.json)}`);
      }
    });
  }
  await t("B no lee el hogar de A (ni su código)", async () => {
    const r = await as(B, `/rest/v1/households?select=id,invite_code&id=eq.${hid}`);
    assert.ok(denegado(r));
  });

  // Escrituras de B sobre filas de A: deben afectar a 0 filas o rebotar.
  for (const tabla of ["expenses", "app_state", "state_backups", "ingest_tokens", "household_snapshots"]) {
    await t(`B no cambia ni borra ${tabla} de A`, async () => {
      const campo = tabla === "expenses" ? { comercio: "pisado" } : tabla === "ingest_tokens" ? { user_id: B.id } : { [tabla === "household_snapshots" ? "payload" : "data"]: { pisado: 1 } };
      const u = await as(B, `/rest/v1/${tabla}?user_id=eq.${A.id}`, { method: "PATCH", body: campo, prefer: "return=representation" });
      assert.ok(denegado(u), `${tabla} PATCH: ${u.status} ${JSON.stringify(u.json)}`);
      const d = await as(B, `/rest/v1/${tabla}?user_id=eq.${A.id}`, { method: "DELETE", prefer: "return=representation" });
      assert.ok(denegado(d), `${tabla} DELETE: ${d.status} ${JSON.stringify(d.json)}`);
    });
  }
  // Víctima = C (sin filas): ningún índice único puede dar 409 y tapar un fallo de la RLS.
  const rlsRechazo = (r) => r.status === 401 || r.status === 403 || r.json?.code === "42501";
  for (const [tabla, fila] of [...propias, ["app_events", { user_id: A.id, kind: "ping" }]]) {
    await t(`B no escribe en ${tabla} a nombre de otro`, async () => {
      const cuerpo = { ...fila, user_id: C.id, ...(fila.token ? { token: "rls-" + crypto.randomUUID() } : {}) };
      const r = await as(B, "/rest/v1/" + tabla, { method: "POST", body: cuerpo, prefer: "return=minimal" });
      assert.notEqual(r.status, 409, `${tabla}: 409 = choque de clave, no prueba la RLS`);
      assert.ok(rlsRechazo(r), `${tabla}: B insertó a nombre de otro o falló por otra causa (${r.status} ${JSON.stringify(r.json)})`);
      const v = await svc(`/rest/v1/${tabla}?select=user_id&user_id=eq.${C.id}`);
      assert.deepEqual(v.json, [], `${tabla}: quedó una fila a nombre de C`);
    });
  }
  await t("B no cambia ni borra households ni household_members de A", async () => {
    const casos = [
      [`/rest/v1/households?id=eq.${hid}`, { invite_code: "pisado" }],
      [`/rest/v1/household_members?household_id=eq.${hid}`, { role: "member" }],
      [`/rest/v1/household_members?household_id=eq.${hid}`, { user_id: B.id }],
    ];
    for (const [ruta, cuerpo] of casos) {
      const u = await as(B, ruta, { method: "PATCH", body: cuerpo, prefer: "return=representation" });
      assert.ok(denegado(u), `PATCH ${ruta}: ${u.status} ${JSON.stringify(u.json)}`);
      const d = await as(B, ruta, { method: "DELETE", prefer: "return=representation" });
      assert.ok(denegado(d), `DELETE ${ruta}: ${d.status} ${JSON.stringify(d.json)}`);
    }
    const h = await svc(`/rest/v1/households?select=invite_code&id=eq.${hid}`);
    assert.equal(h.json?.[0]?.invite_code, code, "el hogar de A cambió");
    const m = await svc(`/rest/v1/household_members?select=user_id&household_id=eq.${hid}`);
    assert.deepEqual(m.json.map((x) => x.user_id), [A.id], "los miembros del hogar de A cambiaron");
  });
  await t("unirse a un hogar con código erróneo no mete a B", async () => {
    for (const fn of ["join_household_by_code", "join_household"]) {
      for (const p_code of ["NOEXISTE" + Date.now(), "", "' or 1=1 --"]) {
        const r = await as(B, "/rest/v1/rpc/" + fn, { method: "POST", body: { p_code } });
        // 404 = la función aún no existe en esa BD; lo que importa es que no haya unido a nadie.
        assert.ok(r.status >= 400 || (r.json && r.json.ok === false) || r.json == null || typeof r.json !== "object" || r.json.error || r.json.ok !== true, `${fn}("${p_code}"): ${r.status} ${JSON.stringify(r.json)}`);
      }
    }
    const m = await svc(`/rest/v1/household_members?select=household_id&user_id=eq.${B.id}`);
    assert.deepEqual(m.json, [], "B acabó en un hogar con un código erróneo");
  });
  await t("B no se mete en el hogar de A por la puerta de atrás", async () => {
    const r = await as(B, "/rest/v1/household_members", { method: "POST", body: { household_id: hid, user_id: B.id }, prefer: "return=minimal" });
    assert.ok(r.status >= 400, `insert directo en household_members: ${r.status}`);
  });
  await t("nadie se hace admin a sí mismo", async () => {
    const r = await as(B, `/rest/v1/profiles?user_id=eq.${B.id}`, { method: "PATCH", body: { is_admin: true }, prefer: "return=representation" });
    assert.ok(denegado(r), `profiles.is_admin: ${r.status} ${JSON.stringify(r.json)}`);
    const p = await svc(`/rest/v1/profiles?select=is_admin&user_id=eq.${B.id}`);
    assert.equal(p.json?.[0]?.is_admin, false);
  });
  // Se siembra una fila con service_role: sin ella «[]» no distingue RLS de tabla vacía.
  const cerradasSiembra = [
    ["rate_limits", { bucket: rateBucket, hits: 1 }, "bucket=eq." + rateBucket],
    ["cron_secrets", { name: cronName }, "name=eq." + cronName],
    ["lapidas_renombre_log", { user_id: A.id, clave: "rls", levantada_ms: 1 }, "clave=eq.rls"],
  ];
  for (const [tabla, fila, filtro] of cerradasSiembra) {
    await t(`${tabla} cerrada a cualquier sesión`, async () => {
      const s0 = await svc("/rest/v1/" + tabla, { method: "POST", body: fila, prefer: "return=minimal" });
      if (s0.status === 404) { console.log(`    - ${tabla}: no existe en esta BD (0032 vive fuera de beta), no aplicable`); return; }
      assert.ok(s0.status < 300, `siembra ${tabla}: ${s0.status} ${JSON.stringify(s0.json)}`);
      const visto = await svc(`/rest/v1/${tabla}?select=*&${filtro}`);
      assert.ok(Array.isArray(visto.json) && visto.json.length >= 1, `${tabla}: ni service_role ve la fila sembrada`);
      const r = await as(B, `/rest/v1/${tabla}?select=*&${filtro}`);
      assert.ok(r.status === 401 || r.status === 403 || (Array.isArray(r.json) && r.json.length === 0), `${tabla}: B ve ${r.status} ${JSON.stringify(r.json)}`);
    });
  }
  await t("sin sesión (anon) no se lee ninguna tabla", async () => {
    for (const tabla of Object.keys(lectura)) {
      const r = await call(`/rest/v1/${tabla}?select=user_id&limit=1`, { key: ANON });
      assert.ok(denegado(r), `${tabla} abierta a anon: ${r.status}`);
    }
  });

  await t("borrar a A se lleva todas sus filas (cascada)", async () => {
    const d = await delUser(A);
    assert.ok(d.status < 300, `borrar A: ${d.status}`);
    aBorrado = true;
    const conUser = ["expenses", "app_state", "state_backups", "ingest_tokens", "app_events", "bank_links",
      "myinvestor_links", "broker_links", "household_members", "household_snapshots", "profiles"];
    for (const tabla of conUser) {
      const r = await svc(`/rest/v1/${tabla}?select=user_id&user_id=eq.${A.id}`);
      assert.deepEqual(r.json, [], `${tabla} conserva filas de A tras borrar la cuenta`);
    }
    const h = await svc(`/rest/v1/households?select=id&id=eq.${hid}`);
    assert.deepEqual(h.json, [], "el hogar creado por A sobrevive a su cuenta");
  });
} finally {
  if (!aBorrado) await delUser(A);
  await delUser(B);
  await delUser(C);
  await svc(`/rest/v1/rate_limits?bucket=eq.${rateBucket}`, { method: "DELETE" });
  await svc(`/rest/v1/cron_secrets?name=eq.${cronName}`, { method: "DELETE" });
}
console.log(`  ${n} pruebas`);
