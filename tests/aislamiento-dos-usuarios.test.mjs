/**
 * AISLAMIENTO ENTRE DOS USUARIOS CON RLS REAL (06/12/2026, camino-a-vender §3). Sin PROD, sin red.
 *
 * rls-cobertura.test.mjs mira el TEXTO de las políticas. Este las EJECUTA: levanta un Postgres 15
 * local en Docker (imagen postgres:15-alpine), le pone el andamio mínimo de Supabase (roles anon /
 * authenticated / service_role, auth.users, auth.uid()/jwt()/role() leyendo request.jwt.claims, y
 * los privilegios por defecto de `public` que da Supabase: todo a los tres roles, para que solo RLS
 * proteja), aplica supabase/migrations en orden y prueba con dos usuarios A y B:
 *  1. B (authenticated, con su JWT) no LEE, no EDITA, no BORRA filas de A en ninguna tabla de
 *     `public`, ni INSERTA filas a nombre de otro. Tampoco con la cabecera x-aely-datos apuntando a A.
 *  2. B ve exactamente sus filas (control positivo: el verde no es por un error de permisos en todo).
 *  3. anon no ve ninguna fila.
 *  4. delete-account de A (los borrados explícitos de supabase/functions/delete-account + borrar de
 *     auth.users, que es lo que hace auth.admin.deleteUser) deja 0 filas con el uid de A en todo
 *     `public` y no toca ni una fila de B.
 * Lo que no es Postgres de verdad: pg_cron y pg_net no vienen en la imagen; sus `create extension`
 * se saltan y cron.schedule/net.http_post son stubs vacíos (solo los usan los cron, no RLS).
 * Sin Docker o sin la imagen en local, el test se SALTA (exit 0, «SALTADO» en la salida); en CI
 * (env CI) o con AISLA_PULL=1 baja la imagen. AISLA_ROMPER=<tabla> quita RLS a esa tabla antes de
 * probar: así se comprueba que el test se pone rojo (prueba de mutación, se usa a mano).
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const migDir = path.join(root, "supabase", "migrations");
const IMAGEN = "postgres:15-alpine";
const NOMBRE = "aely-aisla-" + process.pid;

const A = "aaaaaaaa-0000-4000-8000-00000000000a";
const B = "bbbbbbbb-0000-4000-8000-00000000000b";
const C = "cccccccc-0000-4000-8000-00000000000c"; // sin filas: a su nombre intenta B insertar

function docker(args, input) {
  return spawnSync("docker", args, { input, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, windowsHide: true });
}

/** Corre SQL como superusuario. Devuelve stdout; los `raise notice` van a stderr (se devuelven aparte). */
function psql(sql, { parar = true } = {}) {
  const r = docker(["exec", "-i", NOMBRE, "psql", "-X", "-q", "-At", "-h", "127.0.0.1", "-U", "postgres", "-d", "postgres",
    "-v", "ON_ERROR_STOP=" + (parar ? "1" : "0")], sql);
  if (parar && r.status !== 0) throw new Error("psql falló (" + r.status + "): " + (r.stderr || "").slice(0, 2000));
  return { out: r.stdout || "", err: r.stderr || "" };
}

const ANDAMIO = `
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;
create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (
  id uuid primary key, email text, raw_user_meta_data jsonb not null default '{}'::jsonb,
  raw_app_meta_data jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')), '')::uuid $$;
create function auth.role() returns text language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')) $$;
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim', true), ''),
    nullif(current_setting('request.jwt.claims', true), ''))::jsonb $$;
grant execute on all functions in schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
create schema cron;
create function cron.schedule(text, text, text) returns bigint language sql as $$ select 1::bigint $$;
create function cron.unschedule(text) returns boolean language sql as $$ select true $$;
create schema net;
create function net.http_post(url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb,
  headers jsonb default '{}'::jsonb, timeout_milliseconds integer default 5000) returns bigint
  language sql as $$ select 1::bigint $$;
`;

function migraciones() {
  return fs.readdirSync(migDir).filter((f) => /^\d+_.*\.sql$/.test(f)).sort().map((f) => {
    const sql = fs.readFileSync(path.join(migDir, f), "utf8")
      .replace(/create extension if not exists "?pg_(cron|net)"?[^;]*;/gi, "-- (aislamiento) extensión $1 sustituida por stub\n");
    return { f, sql };
  });
}

function arrancar() {
  const v = docker(["version", "--format", "{{.Server.Version}}"]);
  if (v.status !== 0) return "sin Docker en marcha";
  const img = docker(["image", "inspect", IMAGEN, "--format", "{{.Id}}"]);
  if (img.status !== 0) {
    if (!process.env.CI && process.env.AISLA_PULL !== "1") return "sin la imagen " + IMAGEN + " en local (AISLA_PULL=1 para bajarla)";
    const p = docker(["pull", IMAGEN]);
    if (p.status !== 0) return "no se pudo bajar " + IMAGEN;
  }
  const r = docker(["run", "-d", "--rm", "--name", NOMBRE, "-e", "POSTGRES_PASSWORD=solo-local", "--network", "none", IMAGEN]);
  if (r.status !== 0) throw new Error("docker run falló: " + r.stderr);
  const hasta = Date.now() + 60000;
  for (;;) {
    // El arranque temporal del entrypoint solo escucha en el socket: por TCP responde ya el definitivo.
    const q = docker(["exec", NOMBRE, "psql", "-X", "-At", "-h", "127.0.0.1", "-U", "postgres", "-c", "select 1"]);
    if (q.status === 0 && q.stdout.trim() === "1") break;
    if (Date.now() > hasta) throw new Error("Postgres no arrancó en 60 s");
    spawnSync(process.execPath, ["-e", "setTimeout(()=>{},500)"]);
  }
  return null;
}

function parar() { docker(["rm", "-f", NOMBRE]); }

/* ---------- Tablas: de quién es cada fila y cómo se siembra una ----------
 * `de(u)` es el predicado «esta fila es de u». `sembrar(u)` inserta una fila de u (la usa el
 * superusuario para sembrar y B para intentar colarla a nombre de C). Una tabla nueva en `public`
 * que no esté aquí ni en SIN_DUENO tumba el test: hay que decidir cómo se aísla. */
const hog = (u) => `md5('hogar-${u}')::uuid`;
const TABLAS = [
  { t: "app_state", de: (u) => `user_id = '${u}'`, sembrar: (u) => `insert into public.app_state (user_id, data) values ('${u}', '{"x":1}')` },
  { t: "expenses", de: (u) => `user_id = '${u}'`, sembrar: (u) => `insert into public.expenses (user_id, fecha, importe, comercio) values ('${u}', now(), 12.5, 'Mercado')` },
  { t: "state_backups", de: (u) => `user_id = '${u}'`, sembrar: (u) => `insert into public.state_backups (user_id, data) values ('${u}', '{"x":1}')` },
  { t: "bank_links", de: (u) => `user_id = '${u}'`, sembrar: (u) => `insert into public.bank_links (user_id, aspsp_name, session_id) values ('${u}', 'Banco', 'ses-${u}')` },
  { t: "app_events", de: (u) => `user_id = '${u}'`, sembrar: (u) => `insert into public.app_events (user_id, kind, message) values ('${u}', 'error', 'm')` },
  { t: "ingest_tokens", de: (u) => `user_id = '${u}'`, sembrar: (u) => `insert into public.ingest_tokens (token, user_id) values ('tok-${u}', '${u}')` },
  { t: "myinvestor_links", de: (u) => `user_id = '${u}'`, sembrar: (u) => `insert into public.myinvestor_links (user_id, access_token, refresh_token) values ('${u}', 'at-${u}', 'rt-${u}')` },
  { t: "broker_links", de: (u) => `user_id = '${u}'`, sembrar: (u) => `insert into public.broker_links (user_id, broker, cred_a) values ('${u}', 'kraken', 'k-${u}')` },
  { t: "lapidas_renombre_log", de: (u) => `user_id = '${u}'`, sembrar: (u) => `insert into public.lapidas_renombre_log (user_id, clave, levantada_ms) values ('${u}', 'k', 1)` },
  { t: "profiles", de: (u) => `user_id = '${u}'`, sembrar: (u) => `insert into public.profiles (user_id, is_admin) values ('${u}', true) on conflict (user_id) do nothing` },
  // 0036: la fila la crea el trigger del alta; el `on conflict` deja la suya. B intentará colarla a nombre de C.
  { t: "entitlements", de: (u) => `user_id = '${u}'`, sembrar: (u) => `insert into public.entitlements (user_id, plan, origen) values ('${u}', 'pro', 'manual') on conflict (user_id) do nothing` },
  { t: "households", de: (u) => `created_by = '${u}'`, sembrar: (u) => `insert into public.households (id, invite_code, created_by) values (${hog(u)}, 'INV${u.replace(/-/g, "").toUpperCase()}', '${u}')` },
  { t: "household_members", de: (u) => `user_id = '${u}'`, sembrar: (u) => `insert into public.household_members (household_id, user_id, role) values (${hog(u)}, '${u}', 'owner')` },
  { t: "household_snapshots", de: (u) => `user_id = '${u}'`, sembrar: (u) => `insert into public.household_snapshots (household_id, user_id, payload) values (${hog(u)}, '${u}', '{"x":1}')` },
  { t: "data_shares", de: (u) => `owner_id = '${u}'`, sembrar: (u) => `insert into public.data_shares (owner_id, invite_code) values ('${u}', 'codigo-${u}')` },
  { t: "data_share_members", de: (u) => `(member_id = '${u}' or owner_id = '${u}')`, sembrar: null },
];
// Sin dueño: solo service_role. Ni B ni anon deben ver una fila.
const SIN_DUENO = [
  { t: "cron_secrets", sembrar: `insert into public.cron_secrets (name) values ('aisla')` },
  // El uid va dentro del texto del bucket: «de A» es el bucket que lo contiene. El de B no se puede tocar.
  { t: "rate_limits", de: (u) => `bucket like '%${u}%'`, sembrar: `insert into public.rate_limits (bucket, hits) values ('delete-account:${A}', 1), ('mi-401-tras-refresco:${A}:3', 1), ('delete-account:${B}', 1)` },
];

const CLAIMS = (u, rol = "authenticated") => JSON.stringify(u ? { sub: u, role: rol } : { role: rol });

/** Una sonda: corre `cuerpo` (plpgsql que deja el resultado en n) como `rol`, dentro de una
 *  transacción que se deshace. Sale `R|nombre|n` o `R|nombre|E:<sqlstate>`. */
function sonda(nombre, { u = B, rol = "authenticated", cabecera = null }, cuerpo) {
  const hdr = cabecera ? JSON.stringify({ "x-aely-datos": cabecera }) : "";
  return `begin;
select set_config('request.jwt.claims', '${CLAIMS(u, rol)}', true), set_config('request.headers', '${hdr}', true);
set local role ${rol};
do $sonda$ declare n bigint; begin
  begin
    ${cuerpo}
    raise notice 'R|%|%', '${nombre}', n;
  exception when others then raise notice 'R|%|E:%', '${nombre}', sqlstate;
  end;
end $sonda$;
rollback;
`;
}
const contar = (sql) => `select count(*) into n from (${sql}) q;`;
const tocar = (sql) => `${sql}; get diagnostics n = row_count;`;

function leerSondas(err) {
  const r = new Map();
  for (const m of err.matchAll(/R\|([^|\n]+)\|([^\n]*)/g)) r.set(m[1], m[2].trim());
  return r;
}

/** Bloqueado = 0 filas, o error de permisos (42501). Otro error no cuenta como bloqueo: se enseña. */
const bloqueado = (v) => v === "0" || v === "E:42501";

function sembrar() {
  const sql = [`insert into auth.users (id, email) values ('${A}', 'a@aisla.test'), ('${B}', 'b@aisla.test'), ('${C}', 'c@aisla.test');`];
  for (const u of [A, B]) for (const x of TABLAS) if (x.sembrar) sql.push(x.sembrar(u) + ";");
  for (const x of SIN_DUENO) sql.push(x.sembrar + ";");
  psql(sql.join("\n"));
}

function huellaNoDe(u) {
  const out = {};
  for (const x of TABLAS) out[x.t] = psql(`select count(*)||':'||coalesce(md5(string_agg(t::text, '|' order by t::text)), '-') from public.${x.t} t where not (${x.de(u)});`).out.trim();
  for (const x of SIN_DUENO) out[x.t] = psql(`select count(*)||':'||coalesce(md5(string_agg(t::text, '|' order by t::text)), '-') from public.${x.t} t${x.de ? ` where not (${x.de(u)})` : ""};`).out.trim();
  return out;
}

function t(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); }
  catch (e) { console.error(`  ✗ ${name}`); throw e; }
}

export { psql, ANDAMIO, migraciones, arrancar, parar, A, B, C, TABLAS };

if (process.argv[2] === "--esquema") {
  const motivo = arrancar();
  if (motivo) { console.log("SALTADO: " + motivo); process.exit(0); }
  try {
    psql(ANDAMIO);
    for (const m of migraciones()) psql(m.sql);
    console.log(psql(`select table_name||'.'||column_name||' '||data_type||' '||is_nullable||' '||coalesce(column_default,'') from information_schema.columns where table_schema='public' order by table_name, ordinal_position;`).out);
  } finally { parar(); }
} else {
  console.log("aislamiento-dos-usuarios");
  const motivo = arrancar();
  if (motivo) { console.log("aislamiento-dos-usuarios: SALTADO (" + motivo + ")"); process.exit(0); }
  try {
    t("andamio Supabase + todas las migraciones aplican en Postgres 15", () => {
      psql(ANDAMIO);
      for (const m of migraciones()) psql(m.sql);
    });

    const romper = process.env.AISLA_ROMPER;
    if (romper) {
      // Prueba de mutación: una política «para todos» en esa tabla. El test tiene que ponerse rojo.
      psql(`create policy aisla_rota on public.${romper} for all to authenticated using (true) with check (true);`);
      console.log("  (AISLA_ROMPER: política abierta puesta en public." + romper + ")");
    }

    t("toda tabla de public tiene su sitio en el test (con dueño o solo service_role)", () => {
      const reales = psql(`select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1;`).out.trim().split(/\r?\n/);
      const conocidas = new Set([...TABLAS.map((x) => x.t), ...SIN_DUENO.map((x) => x.t)]);
      assert.deepEqual(reales.filter((r) => !conocidas.has(r)), [], "tablas nuevas sin aislar en el test");
      assert.deepEqual([...conocidas].filter((c) => !reales.includes(c)), [], "tablas del test que ya no existen");
    });

    sembrar();

    const hA = hog(A);
    const sondas = [];
    for (const x of TABLAS) {
      for (const cab of [null, A]) {
        const sfx = cab ? "+cabecera" : "";
        sondas.push(sonda(`${x.t}:leer${sfx}`, { cabecera: cab }, contar(`select 1 from public.${x.t} where ${x.de(A)}`)));
        sondas.push(sonda(`${x.t}:editar${sfx}`, { cabecera: cab }, tocar(`update public.${x.t} set ${x.de(A).replace(/^\(?(\w+) = .*$/, "$1 = $1")} where ${x.de(A)}`)));
        sondas.push(sonda(`${x.t}:borrar${sfx}`, { cabecera: cab }, tocar(`delete from public.${x.t} where ${x.de(A)}`)));
      }
      // Lo que B ve en total tiene que ser solo suyo (caza filas de A y de cualquier otro).
      sondas.push(sonda(`${x.t}:ajeno-visible`, {}, contar(`select 1 from public.${x.t} where not (${x.de(B)})`)));
      sondas.push(sonda(`${x.t}:propio-visible`, {}, contar(`select 1 from public.${x.t} where ${x.de(B)}`)));
      sondas.push(sonda(`${x.t}:anon`, { u: null, rol: "anon" }, contar(`select 1 from public.${x.t}`)));
      // Pasar una fila propia a nombre de A.
      const col = x.de(A).replace(/^\(?(\w+) = .*$/, "$1");
      sondas.push(sonda(`${x.t}:regalar-a-A`, {}, tocar(`update public.${x.t} set ${col} = '${A}' where ${x.de(B)}`)));
      if (x.sembrar) sondas.push(sonda(`${x.t}:insertar-como-C`, {}, tocar(x.sembrar(C))));
    }
    for (const x of SIN_DUENO) {
      sondas.push(sonda(`${x.t}:ajeno-visible`, {}, contar(`select 1 from public.${x.t}`)));
      sondas.push(sonda(`${x.t}:anon`, { u: null, rol: "anon" }, contar(`select 1 from public.${x.t}`)));
    }
    // Colarse en lo compartido de A sin invitación.
    sondas.push(sonda(`household_members:B-entra-en-hogar-de-A`, {}, tocar(`insert into public.household_members (household_id, user_id, role) values (${hA}, '${B}', 'member')`)));
    sondas.push(sonda(`household_snapshots:B-publica-en-hogar-de-A`, {}, tocar(`insert into public.household_snapshots (household_id, user_id, payload) values (${hA}, '${B}', '{}')`)));
    sondas.push(sonda(`data_share_members:B-se-une-a-A`, {}, tocar(`insert into public.data_share_members (member_id, owner_id) values ('${B}', '${A}')`)));
    sondas.push(sonda(`profiles:B-se-hace-admin`, {}, tocar(`update public.profiles set is_admin = true where user_id = '${B}'`)));
    // Entitlements: B solo lee lo suyo; ni se da «pro», ni alarga su prueba, ni borra su fila (solo service_role escribe).
    sondas.push(sonda(`entitlements:B-se-hace-pro`, {}, tocar(`update public.entitlements set plan = 'pro', trial_hasta = now() + interval '10 years' where user_id = '${B}'`)));
    sondas.push(sonda(`entitlements:B-se-hace-borrar`, {}, tocar(`delete from public.entitlements where user_id = '${B}'`)));
    sondas.push(sonda(`entitlements:B-se-hace-insertar`, {}, tocar(`insert into public.entitlements (user_id, plan) values ('${B}', 'pro') on conflict (user_id) do update set plan = 'pro'`)));
    sondas.push(sonda(`entitlements:B-se-hace-insertar-como-anon`, { u: null, rol: "anon" }, tocar(`insert into public.entitlements (user_id, plan) values ('${C}', 'pro')`)));

    const { err } = psql(sondas.join("\n"));
    const r = leerSondas(err);
    assert.ok(r.size >= sondas.length, `faltan resultados de sondas: ${r.size}/${sondas.length}\n${err.slice(0, 1500)}`);

    t("B no lee, no edita, no borra filas de A en ninguna tabla (con y sin cabecera x-aely-datos=A)", () => {
      const malas = [...r].filter(([k, v]) => /:(leer|editar|borrar)/.test(k) && !bloqueado(v));
      assert.deepEqual(malas, [], "fugas");
    });
    t("B no pasa filas suyas a nombre de A ni inserta a nombre de C", () => {
      const malas = [...r].filter(([k, v]) => /:(regalar-a-A|insertar-como-C)$/.test(k) && !bloqueado(v));
      assert.deepEqual(malas, [], "fugas");
    });
    t("B no se cuela en el hogar ni en los datos compartidos de A, ni se hace admin", () => {
      const malas = [...r].filter(([k, v]) => /:(B-entra|B-publica|B-se-une|B-se-hace)/.test(k) && !bloqueado(v));
      assert.deepEqual(malas, [], "fugas");
    });
    t("B solo ve filas suyas; anon no ve ninguna; las de solo service_role no las ve nadie", () => {
      const malas = [...r].filter(([k, v]) => /:(ajeno-visible|anon)$/.test(k) && !bloqueado(v));
      assert.deepEqual(malas, [], "fugas");
    });
    t("control positivo: B sí ve lo suyo (el verde no es un permiso denegado en todo)", () => {
      for (const x of ["app_state", "expenses", "state_backups", "bank_links", "myinvestor_links", "ingest_tokens", "profiles", "entitlements", "households", "household_members", "household_snapshots", "data_shares"]) {
        assert.equal(r.get(`${x}:propio-visible`), "1", `${x}: B no ve su propia fila`);
      }
    });

    t("entitlements: el alta da la prueba de N días (trigger) y nada más", () => {
      const fila = psql(`select plan||'|'||estado||'|'||origen||'|'||coalesce(proveedor_ref,'-')||'|'||(trial_hasta > now() + make_interval(days => public.entitlements_dias_prueba() - 1) and trial_hasta <= now() + make_interval(days => public.entitlements_dias_prueba())) from public.entitlements where user_id = '${C}';`).out.trim();
      assert.equal(fila, "prueba|activo|alta|-|true");
    });
    t("entitlements: si el INSERT del trigger falla, el alta en auth.users se completa igual", () => {
      // Restricción temporal que hace fallar cualquier INSERT en entitlements; todo dentro de una transacción que se deshace.
      const D = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
      const r2 = psql(`begin;
alter table public.entitlements add constraint sonda_alta_falla check (false) not valid;
insert into auth.users (id, email) values ('${D}', 'd@aisla.test');
select 'alta:' || count(*) from auth.users where id = '${D}';
select 'ent:' || count(*) from public.entitlements where user_id = '${D}';
rollback;`, { parar: false });
      assert.doesNotMatch(r2.err, /ERROR/, "el alta abortó: " + r2.err.slice(0, 500));
      assert.match(r2.out, /alta:1/);
      assert.match(r2.out, /ent:0/);
    });
    // ---- delete-account de A: lo que hace supabase/functions/delete-account/index.ts ----
    const antesB = huellaNoDe(A);
    t("delete-account de A: 0 filas de A en public y ninguna de B tocada", () => {
      psql(`begin; set local role service_role;
delete from public.myinvestor_links where user_id = '${A}';
delete from public.broker_links where user_id = '${A}';
delete from public.bank_links where user_id = '${A}';
delete from public.ingest_tokens where user_id = '${A}';
delete from public.data_share_members where member_id = '${A}';
delete from public.entitlements where user_id = '${A}';
commit;
-- auth.admin.deleteUser (GoTrue, como supabase_auth_admin)
delete from auth.users where id = '${A}';
-- tras Auth: los buckets de rate_limits con el uid de A dentro del texto
begin; set local role service_role;
delete from public.rate_limits where bucket like '%${A}%';
commit;`);
      const restos = psql(`select c.table_name||'.'||c.column_name from information_schema.columns c
        join information_schema.tables t using (table_schema, table_name)
        where c.table_schema='public' and t.table_type='BASE TABLE' and c.data_type='uuid' order by 1;`).out.trim().split(/\r?\n/)
        .map((tc) => { const [tb, co] = tc.split("."); return [tc, psql(`select count(*) from public.${tb} where ${co} = '${A}';`).out.trim()]; })
        .filter(([, n]) => n !== "0");
      // rate_limits guarda el uid dentro del texto del bucket: tampoco puede quedar.
      const buckets = psql(`select count(*) from public.rate_limits where bucket like '%${A}%';`).out.trim();
      assert.deepEqual(restos, [], "filas de A tras borrar la cuenta");
      assert.deepEqual(huellaNoDe(A), antesB, "el borrado de A tocó filas que no eran suyas");
      assert.equal(buckets, "0", "rate_limits conserva buckets con el uid de A: delete-account debe borrarlos");
    });
    console.log("aislamiento-dos-usuarios: OK (" + sondas.length + " sondas)");
  } finally {
    parar();
  }
}
