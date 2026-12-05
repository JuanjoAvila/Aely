#!/usr/bin/env node
/**
 * Cartera compartida con dos correos (docs/ios/CARTERA-COMPARTIDA.md §3, paquete P1, riesgos R1,
 * R2 y R10). La migración 0035 da a un segundo correo lectura y escritura de los datos de otro:
 * es la llave más gorda que hay en la BD después del service role. Aquí no hay Postgres, así que
 * se vigila la FORMA de la migración — lo que se rompe al tocarla sin darse cuenta: la política
 * restrictiva que impide mezclar filas, el `search_path` de las SECURITY DEFINER, los grants y que
 * `anon` no llegue a nada.
 */
import assert from "node:assert/strict";
import fs from "node:fs";

let fallos = 0;
const t = (n, fn) => { try { fn(); console.log("  ✓ " + n); } catch (e) { fallos++; console.error("  ✗ " + n + "\n      " + (e && e.message)); } };
console.log("datos-compartidos-sql");

const RUTA = new URL("../supabase/migrations/0035_datos_compartidos.sql", import.meta.url);
if (!fs.existsSync(RUTA)) {
  console.error("  ✗ falta supabase/migrations/0035_datos_compartidos.sql");
  process.exit(1);
}
// Sin comentarios: un `-- grant … to anon` explicando por qué NO se hace no debe contar.
const crudo = fs.readFileSync(RUTA, "utf8");
const sql = crudo.replace(/--[^\n]*/g, "");
const low = sql.toLowerCase().replace(/\s+/g, " ");

/** Cuerpo de `create or replace function public.<n>(` hasta su `$$;` de cierre. */
function funcion(n) {
  const i = low.indexOf("create or replace function public." + n + "(");
  assert.ok(i >= 0, "falta la función " + n);
  const ini = low.indexOf("$$", i);
  const fin = low.indexOf("$$", ini + 2);
  return { cabecera: low.slice(i, ini), cuerpo: low.slice(ini, fin) };
}
/** Texto de `create policy <n> …;` */
function politica(n) {
  const i = low.indexOf("create policy " + n + " ");
  assert.ok(i >= 0, "falta la política " + n);
  return low.slice(i, low.indexOf(";", i));
}

t("tablas: una cartera por titular, un miembro por persona y nadie es miembro de sí mismo", () => {
  assert.match(low, /create table if not exists public\.data_shares ?\( ?owner_id uuid primary key references auth\.users\(id\) on delete cascade/);
  assert.match(low, /member_id uuid primary key references auth\.users\(id\) on delete cascade/);
  assert.match(low, /owner_id uuid not null references public\.data_shares\(owner_id\) on delete cascade/);
  assert.match(low, /check ?\(member_id <> owner_id\)/);
  assert.match(low, /alter table public\.data_shares enable row level security/);
  assert.match(low, /alter table public\.data_share_members enable row level security/);
});

t("R10: el código mide ≥ 12, caduca a las 48 h y se borra al usarse", () => {
  assert.match(low, /char_length\(invite_code\) >= 1[2-9]/, "sin tope de longitud en la tabla");
  const c = funcion("datos_crear_invitacion").cuerpo;
  assert.match(c, /interval '48 hours'/);
  assert.match(c, /gen_random_uuid\(\)/, "el código sale del generador del servidor, no de random()");
  assert.equal(/\brandom\(\)/.test(c), false, "random() no es criptográfico");
  const u = funcion("datos_unirse").cuerpo;
  assert.match(u, /invite_code = null/, "el código no se borra al usarse");
  assert.match(u, /invite_expires_at/);
  assert.match(u, /< now\(\)/, "un código caducado sigue valiendo");
});

t("R10: unirse frena por usuario ANTES de buscar, cuenta los fallos y respeta el tope global", () => {
  const u = funcion("datos_unirse");
  assert.match(u.cabecera, /returns jsonb/, "si lanza excepción, el contador de fallos se deshace (0028)");
  assert.equal(/raise exception/.test(u.cuerpo), false, "una excepción deshace el contador de fallos");
  const iFreno = u.cuerpo.indexOf("check_rate_limit('datos-join:'");
  const iBusca = u.cuerpo.indexOf("from public.data_shares");
  assert.ok(iFreno > 0, "falta el freno por usuario");
  assert.ok(iFreno < iBusca, "el freno va antes de mirar la tabla");
  // Revisión 03/12: llamar a hogar_fallos_globales_agotados() ataba la 0035 a la 0028, que
  // docs/HOGAR.md da por sin aplicar → unirse lanzaba 42883. El tope global se lee aquí mismo.
  assert.equal(/hogar_fallos_globales_agotados/.test(low), false, "0035 no puede depender de la 0028");
  const iGlobal = u.cuerpo.indexOf("from public.rate_limits");
  assert.ok(iGlobal > 0 && iGlobal < iBusca, "falta el tope global antes de buscar");
  assert.match(u.cuerpo, /bucket = 'hh-join-miss-global'/, "el tope global no mira el cubo compartido con Hogar");
  assert.match(u.cuerpo, /check_rate_limit\('hh-join-miss-global', 200, 3600\)/, "el fallo no alimenta el tope global");
  assert.match(u.cuerpo, /p_cliente/, "no exige la versión de contrato del cliente");
});

t("unirse rechaza al que ya es miembro y al titular con miembros; invitar, al que es miembro", () => {
  const u = funcion("datos_unirse").cuerpo;
  assert.match(u, /'already_member'/);
  assert.match(u, /'owner_with_members'/);
  const c = funcion("datos_crear_invitacion").cuerpo;
  assert.match(c, /from public\.data_share_members/);
  assert.match(c, /'already_member'/);
});

t("las tablas nuevas solo se LEEN por RLS; las escrituras van por RPC", () => {
  for (const tb of ["data_shares", "data_share_members"]) {
    assert.match(low, new RegExp("revoke all on (table )?public\\." + tb + " from public, anon, authenticated"));
    assert.equal(new RegExp("create policy \\w+ on public\\." + tb + " for (insert|update|delete|all)").test(low), false, tb + " tiene política de escritura");
    // Solo cuenta lo que llega a authenticated: service_role borra membresías (delete-account).
    assert.equal(new RegExp("grant [^;]*\\b(insert|update|delete|all)\\b[^;]* on (table )?public\\." + tb + "[^;]* to [^;]*\\bauthenticated\\b").test(low), false, tb + " tiene grant de escritura");
  }
  assert.match(low, /grant select on (table )?public\.data_shares, public\.data_share_members to authenticated/);
  assert.match(politica("data_shares_sel"), /for select to authenticated/);
  assert.match(politica("data_share_members_sel"), /for select to authenticated/);
});

t("la llave: delegado = cabecera x-aely-datos + ser miembro, SECURITY DEFINER con search_path", () => {
  const d = funcion("datos_dueno_delegado");
  assert.match(d.cabecera, /security definer/);
  assert.match(d.cabecera, /set search_path = public/);
  assert.match(d.cuerpo, /owner_id = public\.datos_cabecera_uid\(\)/, "el delegado no exige que la cabecera pida a ESE titular");
  assert.match(d.cuerpo, /member_id = auth\.uid\(\)/);
  const k = funcion("datos_cabecera_uid");
  assert.match(k.cuerpo, /'x-aely-datos'/);
  assert.equal(/from public\./.test(k.cuerpo), false, "la restrictiva no debe consultar tablas");
});

t("una cabecera vacía o sin request.headers no revienta la lectura (''::json es un error)", () => {
  const todas = low.split("current_setting('request.headers', true)").length - 1;
  const conGuarda = low.split("nullif(current_setting('request.headers', true), '')::json").length - 1;
  assert.ok(todas >= 1, "no encuentro la lectura de la cabecera");
  assert.equal(conGuarda, todas, "alguna lectura de la cabecera va sin nullif(…, '')::json");
});

// Las políticas, en forma de initplan (ver revisión · 7).
const DELEGADO = String.raw`user_id = \(select public\.datos_dueno_delegado\(\)\)`;
const CABECERA = String.raw`\(select public\.datos_cabecera_uid\(\)\) is null or user_id = \(select public\.datos_cabecera_uid\(\)\)`;

t("R1/R2: app_state y expenses tienen política delegada + RESTRICTIVA con using y with check", () => {
  for (const tb of ["app_state", "expenses"]) {
    const del = politica(tb + "_delegado");
    assert.match(del, new RegExp("on public\\." + tb + " for all to authenticated"));
    assert.match(del, new RegExp("using \\(" + DELEGADO + "\\) with check \\(" + DELEGADO + "\\)"));
    const res = politica(tb + "_cabecera");
    assert.match(res, new RegExp("on public\\." + tb + " as restrictive for all to authenticated"), tb + ": sin restrictiva se mezclan filas propias y del titular");
    assert.match(res, new RegExp("using \\(" + CABECERA + "\\) with check \\(" + CABECERA + "\\)"));
  }
});

t("copias y bancos: el miembro lee y crea copias, lee bancos, y no borra ni cambia nada de eso", () => {
  assert.match(politica("state_backups_delegado_sel"), new RegExp("on public\\.state_backups for select to authenticated using \\(" + DELEGADO + "\\)"));
  assert.match(politica("state_backups_delegado_ins"), new RegExp("on public\\.state_backups for insert to authenticated with check \\(" + DELEGADO + "\\)"));
  assert.match(politica("bank_links_delegado_sel"), new RegExp("on public\\.bank_links for select to authenticated using \\(" + DELEGADO + "\\)"));
  assert.equal(/create policy \w+ on public\.(state_backups|bank_links) (as permissive )?for (update|delete|all)/.test(low), false);
});

t("toda función lleva search_path fijo y toda SECURITY DEFINER se cierra a public/anon", () => {
  const nombres = [...low.matchAll(/create or replace function public\.(\w+)\(/g)].map((m) => m[1]);
  for (const n of ["datos_dueno_delegado", "datos_cabecera_uid", "datos_mi_dueno", "datos_crear_invitacion", "datos_unirse", "datos_salir", "datos_expulsar"])
    assert.ok(nombres.includes(n), "falta " + n);
  for (const n of nombres) {
    const f = funcion(n);
    assert.match(f.cabecera, /set search_path = public/, n + " sin search_path fijo");
    if (/security definer/.test(f.cabecera))
      assert.match(low, new RegExp("revoke all on function public\\." + n + "\\([^)]*\\) from public, anon"), n + " sin revoke a public/anon");
  }
});

t("los RPC son de usuarios con sesión y comprueban auth.uid()", () => {
  const firmas = { datos_mi_dueno: "", datos_crear_invitacion: "", datos_unirse: "text, integer", datos_salir: "", datos_expulsar: "uuid" };
  for (const [n, args] of Object.entries(firmas)) {
    assert.match(low, new RegExp("grant execute on function [^;]*public\\." + n + "\\(" + args + "\\)[^;]* to authenticated"), n + " sin grant a authenticated");
    assert.match(funcion(n).cuerpo, /auth\.uid\(\)/);
  }
});

t("nada para anon", () => {
  assert.equal(/grant [^;]* to [^;]*\banon\b/.test(low), false, "un grant llega a anon");
  assert.equal(/to anon\b/.test(low.replace(/from public, anon[^;]*/g, "")), false, "una política o grant para anon");
  assert.equal(/\bto public\b/.test(low), false, "algo para public");
});

t("idempotente: cada política se borra antes de crearse", () => {
  const creadas = [...low.matchAll(/create policy (\w+) on (public\.\w+)/g)];
  assert.ok(creadas.length >= 9);
  for (const [, n, tb] of creadas)
    assert.ok(low.includes("drop policy if exists " + n + " on " + tb), "falta drop policy if exists " + n);
});

// Hallazgos de la revisión de seguridad del 03/12 sobre 41a561b40: los 13 de arriba pasaban con
// los seis dentro. Cada uno lleva aquí la comprobación que lo habría cazado.
t("revisión 03/12 · 1: dos cuentas a la vez no entran con el mismo código (for update)", () => {
  const u = funcion("datos_unirse").cuerpo;
  const i = u.indexOf("from public.data_shares s");
  assert.ok(i > 0, "no encuentro la búsqueda del código");
  assert.match(u.slice(i, u.indexOf(";", i)), /for update/, "sin for update dos uniones simultáneas leen el código antes de que se borre");
});

t("revisión 03/12 · 2: solo el titular ve el código de invitación", () => {
  const p = politica("data_shares_sel");
  assert.match(p, /using \(owner_id = auth\.uid\(\)\)\s*$/, "data_shares solo la lee su titular");
  assert.equal(/data_share_members/.test(p), false, "el miembro no debe leer el invite_code del titular");
});

t("revisión 03/12 · 3: service_role lee y borra membresías (ingest, delete-account)", () => {
  assert.match(low, /grant select, delete on (table )?public\.data_share_members to service_role/);
  assert.match(low, /grant select[^;]* on (table )?public\.data_shares to service_role/);
});

t("revisión 03/12 · 4: si falta la 0019, la migración se para con un mensaje claro", () => {
  assert.match(low, /do \$\$[^$]*to_regclass\('public\.rate_limits'\)[^$]*to_regprocedure\('public\.check_rate_limit\(text, ?integer, ?integer\)'\)[^$]*raise exception '[^']*0019/, "falta la guarda de la 0019 con raise exception");
  assert.ok(low.indexOf("do $$") >= 0 && low.indexOf("do $$") < low.indexOf("create table if not exists public.data_shares"), "la guarda va antes de crear nada");
  assert.match(crudo, /Orden:[^\n]*0019/, "falta el orden de aplicación en la cabecera");
});

t("revisión 03/12 · 5: ni el miembro ni nadie con sesión lee session_id/state de bank_links", () => {
  assert.match(low, /revoke select on (table )?public\.bank_links from authenticated/);
  const g = low.match(/grant select ?\(([^)]*)\) on (table )?public\.bank_links to authenticated/);
  assert.ok(g, "falta el grant por columnas de bank_links");
  const cols = g[1].split(",").map((c) => c.trim());
  for (const c of ["aspsp_name", "aspsp_country", "iban", "status", "valid_until", "last_sync", "accounts"])
    assert.ok(cols.includes(c), "el cliente lee " + c);
  for (const c of ["state", "session_id", "state_issued_at", "account_uid"])
    assert.equal(cols.includes(c), false, c + " no debe llegar al cliente");
});

t("revisión 03/12 · 6: está escrito cómo se deshace", () => {
  const i = crudo.indexOf("CÓMO SE DESHACE");
  assert.ok(i > 0, "falta el bloque «CÓMO SE DESHACE»");
  const b = crudo.slice(i).toLowerCase();
  for (const n of ["datos_dueno_delegado", "datos_cabecera_uid", "datos_mi_dueno", "datos_crear_invitacion", "datos_unirse", "datos_salir", "datos_expulsar"])
    assert.match(b, new RegExp("drop function if exists public\\." + n + "\\("), "no deshace " + n);
  for (const p of ["app_state_delegado", "app_state_cabecera", "expenses_delegado", "expenses_cabecera", "state_backups_delegado_sel", "state_backups_delegado_ins", "state_backups_cabecera", "bank_links_delegado_sel", "bank_links_cabecera"])
    assert.ok(b.includes("drop policy if exists " + p + " "), "no deshace " + p);
  assert.match(b, /drop table if exists public\.data_share_members/);
  assert.match(b, /drop table if exists public\.data_shares/);
  assert.match(b, /grant select on table public\.bank_links to authenticated/, "no devuelve el grant de la 0003");
});

// Revisión 03/12 (2ª), dos menores: los cazaban solo leyendo el diff, ningún assert.
t("revisión 03/12 · 7: las políticas de datos no llaman a una función por fila (initplan + índice)", () => {
  const nuevas = [...low.matchAll(/create policy (\w+) on public\.(app_state|expenses|state_backups|bank_links) /g)].map((m) => m[1]);
  assert.ok(nuevas.length >= 9, "no encuentro las políticas de datos");
  for (const n of nuevas) {
    const p = politica(n);
    assert.equal(/\w+\([^()]*\buser_id\b[^()]*\)/.test(p.replace(/\(select public\.\w+\(\)\)/g, "")), false,
      n + ": una función que recibe la fila se evalúa en cada gasto y la lectura deja el índice");
    const llamadas = p.match(/public\.datos_\w+\(/g) || [];
    const envueltas = p.match(/\(select public\.datos_\w+\(\)\)/g) || [];
    assert.equal(envueltas.length, llamadas.length, n + ": toda llamada va como (select f()) para que sea initplan");
  }
});

t("revisión 03/12 · 8: bank_links: el grant por columnas no lleva account_uid y nada lo deshace después", () => {
  const iRevoke = low.indexOf("revoke select on table public.bank_links from authenticated");
  const grants = [...low.matchAll(/grant [^;]*\bon (table )?public\.bank_links to [^;]*\bauthenticated\b/g)];
  assert.equal(grants.length, 1, "un segundo grant a authenticated sobre bank_links reabre columnas");
  assert.ok(grants[0].index > iRevoke, "el grant por columnas va DESPUÉS del revoke");
  assert.equal(/\baccount_uid\b/.test(grants[0][0]), false, "account_uid no debe llegar al cliente");
  const revokes = [...low.matchAll(/revoke [^;]*\bon (table )?public\.bank_links from [^;]*\bauthenticated\b/g)];
  assert.ok(revokes.every((r) => r.index < grants[0].index), "un revoke posterior quita las columnas y el titular deja de ver sus bancos");
});

if (fallos) { console.error("\n" + fallos + " fallo(s)"); process.exit(1); }
console.log("OK");
