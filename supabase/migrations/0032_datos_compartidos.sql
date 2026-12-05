-- ============================================================
-- Aely — Cartera compartida con dos correos (03/12/2026, docs/ios/CARTERA-COMPARTIDA.md §3).
-- SOLO FICHERO: la aplica el dueño en Supabase cuando lo decida. Hasta entonces el cliente nuevo
-- no encuentra `datos_mi_dueno` y sigue con su uid, como Hogar antes de la 0028.
--
-- Dos personas, cada una con SU correo, ven y editan las mismas cuentas (decisión del 03/12: «son
-- dos correos diferentes, solo comparten cuentas bancarias»). Los datos siguen guardados con el
-- uid del TITULAR; el miembro actúa como él solo si:
--
-- 1. Es miembro de su cartera (`data_share_members`, uno por persona: nadie está en dos).
-- 2. Lo PIDE con la cabecera `x-aely-datos: <uid titular>`. Los móviles con versión vieja no la
--    mandan, así que para ellos no cambia nada: ven sus filas de siempre y no escriben en las del
--    titular (§7). Una política a pelo les habría mezclado dos carteras en la misma lectura.
-- 3. Con la cabecera puesta, una política RESTRICTIVA deja solo las filas de ese titular. Si al
--    cliente se le olvida el filtro `user_id`, la BD no le devuelve las suyas mezcladas (R2), y
--    un tercero con la cabecera de otro ve 0 filas porque la permisiva no le da nada (R1).
--
-- La invitación es una llave a TODO el dinero del titular: código de 16 desde el generador del
-- servidor, caduca a las 48 h, se borra al usarse, y unirse frena igual que Hogar (0028): por
-- usuario antes de mirar la tabla, sin excepciones para que el fallo quede contado, y alimentando
-- el MISMO tope global de fallos — dos puertas con cupos separados serían el doble de intentos.
--
-- Idempotente (if not exists / create or replace / drop … if exists). No toca filas existentes.
--
-- Orden: necesita la 0019 (rate_limits y check_rate_limit) y la 0003/0004 (bank_links con
-- `accounts`). NO necesita la 0028: el tope global se lee aquí mismo, porque docs/HOGAR.md la da
-- por «sin aplicar» y llamar a su función hacía que unirse lanzara 42883 (revisión 03/12). Si
-- falta la 0019, la guarda de abajo para la migración con un mensaje antes de crear nada.
-- El bloque «CÓMO SE DESHACE» está al final.
-- ============================================================

do $$
begin
  if to_regclass('public.rate_limits') is null
     or to_regprocedure('public.check_rate_limit(text, integer, integer)') is null then
    raise exception '0032 necesita antes la 0019_rate_limit (tabla rate_limits y check_rate_limit); aplica la 0019 y repite';
  end if;
end
$$;

create table if not exists public.data_shares (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  -- Mínimo 12 en la tabla y no solo en la RPC: un update a mano no puede dejar un código corto.
  invite_code text unique check (invite_code is null or char_length(invite_code) >= 12),
  invite_expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.data_share_members (
  member_id uuid primary key references auth.users(id) on delete cascade,
  owner_id uuid not null references public.data_shares(owner_id) on delete cascade,
  joined_at timestamptz not null default now(),
  check (member_id <> owner_id)
);

create index if not exists data_share_members_owner_idx on public.data_share_members (owner_id);

alter table public.data_shares enable row level security;
alter table public.data_share_members enable row level security;

-- Supabase da por defecto todo a anon y authenticated en las tablas nuevas de public. Aquí solo se
-- lee: cualquier escritura directa saltaría el freno y las comprobaciones de las RPC.
revoke all on table public.data_shares from public, anon, authenticated;
revoke all on table public.data_share_members from public, anon, authenticated;
grant select on table public.data_shares, public.data_share_members to authenticated;
-- Las Edge resuelven el uid de datos del miembro con service role (`_shared/datos.ts`) y
-- delete-account borra su membresía: sin esto, el ingest de un miembro iría a su propio uid y
-- delete-account daría 503. RLS no aplica a service_role; los privilegios de tabla sí (0018).
grant select, delete on table public.data_share_members to service_role;
grant select on table public.data_shares to service_role;

-- La de miembros no consulta data_shares: si lo hiciera, con la de abajo volvería la recursión
-- infinita de Hogar (0014).
drop policy if exists data_share_members_sel on public.data_share_members;
create policy data_share_members_sel on public.data_share_members
  for select to authenticated
  using (member_id = auth.uid() or owner_id = auth.uid());

-- Solo el titular: la fila lleva el código vivo. Si el miembro la leyera podría colar otra cuenta
-- suya, que seguiría dentro después de expulsarle a él (revisión 03/12). Para saber de quién son
-- los datos al miembro le basta su fila de data_share_members.
drop policy if exists data_shares_sel on public.data_shares;
create policy data_shares_sel on public.data_shares
  for select to authenticated
  using (owner_id = auth.uid());

-- Las políticas comparan `user_id` con un VALOR que Postgres calcula una vez por consulta
-- (`(select f())` = initplan), nunca llaman a una función con la fila. Con `f(user_id)` la permisiva
-- se sumaba con OR a la de siempre (`auth.uid() = user_id`) y la lectura sin filtro de main
-- (`00-core.js:1687`) pasaba de ir por índice a recorrer TODOS los gastos de la tabla llamando a la
-- función en cada fila — también para quien no comparte nada (revisión 03/12). Así, con o sin
-- cabecera, `user_id = <valor>` sigue entrando por `expenses_user_fecha_idx`.

-- El uid que pide la cabecera `x-aely-datos`, o null sin ella. Si no es un uuid devuelve el nulo
-- (0000…): no casa con ninguna fila, así que la restrictiva deja 0, y no revienta la lectura con un
-- cast. `nullif(…, '')`: sin cabecera PostgREST deja el ajuste vacío en algunas conexiones, y
-- ''::json revienta la consulta entera, no solo la fila. No mira tablas.
create or replace function public.datos_cabecera_uid()
returns uuid
language sql
stable
set search_path = public
as $$
  select case
           when c.h = '' then null
           when c.h ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then c.h::uuid
           else '00000000-0000-0000-0000-000000000000'::uuid
         end
    from (select lower(coalesce(nullif(current_setting('request.headers', true), '')::json->>'x-aely-datos', '')) as h) c;
$$;

-- El titular cuyas filas puede tocar quien llama: el de la cabecera SI es miembro de su cartera; si
-- no, null (y `user_id = null` no casa con nada). SECURITY DEFINER para leer la membresía sin pasar
-- por RLS desde dentro de otra política.
create or replace function public.datos_dueno_delegado()
returns uuid
language sql
security definer
stable
set search_path = public
as $$
  select m.owner_id from public.data_share_members m
   where m.member_id = auth.uid() and m.owner_id = public.datos_cabecera_uid();
$$;

revoke all on function public.datos_dueno_delegado() from public, anon;
revoke all on function public.datos_cabecera_uid() from public, anon;
grant execute on function public.datos_dueno_delegado() to authenticated;
grant execute on function public.datos_cabecera_uid() to authenticated;

drop policy if exists app_state_delegado on public.app_state;
create policy app_state_delegado on public.app_state
  for all to authenticated
  using (user_id = (select public.datos_dueno_delegado())) with check (user_id = (select public.datos_dueno_delegado()));
drop policy if exists app_state_cabecera on public.app_state;
create policy app_state_cabecera on public.app_state
  as restrictive for all to authenticated
  using ((select public.datos_cabecera_uid()) is null or user_id = (select public.datos_cabecera_uid())) with check ((select public.datos_cabecera_uid()) is null or user_id = (select public.datos_cabecera_uid()));

drop policy if exists expenses_delegado on public.expenses;
create policy expenses_delegado on public.expenses
  for all to authenticated
  using (user_id = (select public.datos_dueno_delegado())) with check (user_id = (select public.datos_dueno_delegado()));
drop policy if exists expenses_cabecera on public.expenses;
create policy expenses_cabecera on public.expenses
  as restrictive for all to authenticated
  using ((select public.datos_cabecera_uid()) is null or user_id = (select public.datos_cabecera_uid())) with check ((select public.datos_cabecera_uid()) is null or user_id = (select public.datos_cabecera_uid()));

-- Copias: el miembro las lee y crea la del día, pero no las cambia ni las borra — son la red del
-- titular si algo sale mal entre los dos.
drop policy if exists state_backups_delegado_sel on public.state_backups;
create policy state_backups_delegado_sel on public.state_backups
  for select to authenticated
  using (user_id = (select public.datos_dueno_delegado()));
drop policy if exists state_backups_delegado_ins on public.state_backups;
create policy state_backups_delegado_ins on public.state_backups
  for insert to authenticated
  with check (user_id = (select public.datos_dueno_delegado()));
drop policy if exists state_backups_cabecera on public.state_backups;
create policy state_backups_cabecera on public.state_backups
  as restrictive for all to authenticated
  using ((select public.datos_cabecera_uid()) is null or user_id = (select public.datos_cabecera_uid())) with check ((select public.datos_cabecera_uid()) is null or user_id = (select public.datos_cabecera_uid()));

-- Bancos: solo el estado. La 0003 daba la tabla entera a authenticated, y con la política de
-- abajo el miembro habría leído `session_id` (la sesión PSD2 del titular) y `state` (el que casa el
-- callback del banco) — revisión 03/12. Ningún cliente los ha pedido nunca (siempre
-- aspsp_name, aspsp_country, iban, status, valid_until, last_sync, accounts), así que se cierran
-- por columnas para todos. Conectar o leer el banco lo hacen las Edge con service role, que no
-- pasa por aquí. Una columna nueva de bank_links queda fuera hasta que se añada a esta lista.
revoke select on table public.bank_links from authenticated;
grant select (id, user_id, aspsp_name, aspsp_country, iban, status, valid_until, last_sync, accounts, created_at, updated_at)
  on table public.bank_links to authenticated;

drop policy if exists bank_links_delegado_sel on public.bank_links;
create policy bank_links_delegado_sel on public.bank_links
  for select to authenticated
  using (user_id = (select public.datos_dueno_delegado()));
drop policy if exists bank_links_cabecera on public.bank_links;
create policy bank_links_cabecera on public.bank_links
  as restrictive for all to authenticated
  using ((select public.datos_cabecera_uid()) is null or user_id = (select public.datos_cabecera_uid())) with check ((select public.datos_cabecera_uid()) is null or user_id = (select public.datos_cabecera_uid()));

-- MyInvestor: `myinvestor-connect` guarda el enlace con el uid de DATOS, así que en una cartera
-- compartida la fila es del titular. Sin esto la invitada leía cero filas y veía «no conectado» con
-- el enlace vivo (p2c, 03/12). Solo lectura: conectar, renovar y quitar van por service role. Los
-- tokens siguen fuera por el grant por columnas de la 0010, que aquí no se toca.
drop policy if exists myinvestor_links_delegado_sel on public.myinvestor_links;
create policy myinvestor_links_delegado_sel on public.myinvestor_links
  for select to authenticated
  using (user_id = (select public.datos_dueno_delegado()));
drop policy if exists myinvestor_links_cabecera on public.myinvestor_links;
create policy myinvestor_links_cabecera on public.myinvestor_links
  as restrictive for all to authenticated
  using ((select public.datos_cabecera_uid()) is null or user_id = (select public.datos_cabecera_uid())) with check ((select public.datos_cabecera_uid()) is null or user_id = (select public.datos_cabecera_uid()));

-- ¿De quién son los datos que debo enseñar? El cliente lo pregunta al entrar y en cada sondeo:
-- si cambia (le han expulsado), freshLogin y nunca un push del estado vacío (R3).
create or replace function public.datos_mi_dueno()
returns uuid
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(
    (select m.owner_id from public.data_share_members m where m.member_id = auth.uid()),
    auth.uid());
$$;

-- Un código vivo cada vez: crear otro rota el anterior. El miembro de otra cartera no invita,
-- porque su invitado acabaría colgando de una cartera que no es de quien le invitó.
create or replace function public.datos_crear_invitacion()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  h text;
  v_code text;
  v_exp timestamptz;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'code', 'not_authenticated');
  end if;
  if exists (select 1 from public.data_share_members m where m.member_id = auth.uid()) then
    return jsonb_build_object('ok', false, 'code', 'already_member');
  end if;
  if not public.check_rate_limit('datos-inv:' || auth.uid()::text, 20, 3600) then
    return jsonb_build_object('ok', false, 'code', 'too_many_attempts');
  end if;
  -- 16 hex = 64 bits del generador del servidor. Se saltan los nibbles fijos del UUID v4
  -- (versión en el 13, variante en el 17), que no aportan azar.
  h := replace(gen_random_uuid()::text, '-', '');
  v_code := upper(substr(h, 1, 12) || substr(h, 18, 4));
  v_exp := now() + interval '48 hours';
  insert into public.data_shares (owner_id, invite_code, invite_expires_at)
  values (auth.uid(), v_code, v_exp)
  on conflict (owner_id) do update
    set invite_code = excluded.invite_code, invite_expires_at = excluded.invite_expires_at;
  return jsonb_build_object('ok', true, 'invite_code', v_code, 'expires_at', v_exp);
end;
$$;

-- Nunca lanza: una excepción deshace la transacción y con ella el contador de fallos (0028).
-- p_cliente: versión del contrato del cliente (1 = manda la cabecera y sabe cambiar de dueño). Un
-- cliente viejo que se uniera no vería la común y escribiría en la suya sin saberlo.
create or replace function public.datos_unirse(p_code text, p_cliente integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_owner uuid;
  v_exp timestamptz;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'code', 'not_authenticated');
  end if;
  if coalesce(p_cliente, 0) < 1 then
    return jsonb_build_object('ok', false, 'code', 'client_outdated');
  end if;
  -- Lo mismo que hogar_fallos_globales_agotados() de la 0028, leído aquí para no depender de ella.
  if coalesce((
    select r.hits >= 200 from public.rate_limits r
    where r.bucket = 'hh-join-miss-global'
      and r.window_start >= now() - interval '1 hour'
  ), false) then
    return jsonb_build_object('ok', false, 'code', 'too_many_attempts');
  end if;
  if not public.check_rate_limit('datos-join:' || auth.uid()::text, 10, 600) then
    return jsonb_build_object('ok', false, 'code', 'too_many_attempts');
  end if;
  if exists (select 1 from public.data_share_members m where m.member_id = auth.uid()) then
    return jsonb_build_object('ok', false, 'code', 'already_member');
  end if;
  -- Un titular que ya comparte no se va a otra cartera: dejaría a su miembro mirando datos que
  -- nadie más ve, o colgando de dos titulares.
  if exists (select 1 from public.data_share_members m where m.owner_id = auth.uid()) then
    return jsonb_build_object('ok', false, 'code', 'owner_with_members');
  end if;
  -- Guiones y espacios fuera: el código se dicta por teléfono o se copia de un mensaje.
  v_code := regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g');
  select s.owner_id, s.invite_expires_at into v_owner, v_exp
  from public.data_shares s
  where char_length(v_code) >= 12 and s.invite_code = v_code
  limit 1
  -- Sin el bloqueo, dos cuentas a la vez leían el código antes de que la primera lo borrara y
  -- entraban las dos con una invitación de un solo uso (revisión 03/12). Con él, la segunda espera
  -- y, al releer la fila ya con el código a null, no la encuentra: invalid_code.
  for update;
  -- Caducado o propio se contesta igual que inexistente, para no confirmar que el código existió.
  if v_owner is null or v_owner = auth.uid() or v_exp is null or v_exp < now() then
    perform public.check_rate_limit('hh-join-miss-global', 200, 3600);
    return jsonb_build_object('ok', false, 'code', 'invalid_code');
  end if;
  -- Su invitación viva (sin miembros, ya comprobado) se va: un miembro no puede ser titular.
  delete from public.data_shares where owner_id = auth.uid();
  insert into public.data_share_members (member_id, owner_id)
  values (auth.uid(), v_owner)
  on conflict (member_id) do nothing;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'already_member');
  end if;
  update public.data_shares set invite_code = null, invite_expires_at = null
  where owner_id = v_owner;
  return jsonb_build_object('ok', true, 'owner_id', v_owner);
end;
$$;

-- Salir o ser expulsado no borra datos de nadie: la común se queda con el titular y el que sale
-- vuelve a ver sus filas de antes (§6).
create or replace function public.datos_salir()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'code', 'not_authenticated');
  end if;
  delete from public.data_share_members where member_id = auth.uid();
  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_member');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.datos_expulsar(p_member uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'code', 'not_authenticated');
  end if;
  delete from public.data_share_members
  where owner_id = auth.uid() and member_id = p_member;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_member');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.datos_mi_dueno() from public, anon;
revoke all on function public.datos_crear_invitacion() from public, anon;
revoke all on function public.datos_unirse(text, integer) from public, anon;
revoke all on function public.datos_salir() from public, anon;
revoke all on function public.datos_expulsar(uuid) from public, anon;
grant execute on function public.datos_mi_dueno() to authenticated;
grant execute on function public.datos_crear_invitacion() to authenticated;
grant execute on function public.datos_unirse(text, integer) to authenticated;
grant execute on function public.datos_salir() to authenticated;
grant execute on function public.datos_expulsar(uuid) to authenticated;

-- ============================================================
-- CÓMO SE DESHACE (a mano, en este orden: las políticas usan las funciones y las funciones las
-- tablas). Las filas de app_state/expenses/state_backups no se tocan: siguen con el uid del
-- titular y el miembro vuelve a ver solo las suyas. Antes, que los clientes con cabecera estén
-- fuera o dejen de mandarla, o tras el drop sus lecturas no encontrarán datos_mi_dueno().
--
-- drop policy if exists app_state_delegado on public.app_state;
-- drop policy if exists app_state_cabecera on public.app_state;
-- drop policy if exists expenses_delegado on public.expenses;
-- drop policy if exists expenses_cabecera on public.expenses;
-- drop policy if exists state_backups_delegado_sel on public.state_backups;
-- drop policy if exists state_backups_delegado_ins on public.state_backups;
-- drop policy if exists state_backups_cabecera on public.state_backups;
-- drop policy if exists bank_links_delegado_sel on public.bank_links;
-- drop policy if exists bank_links_cabecera on public.bank_links;
-- drop policy if exists myinvestor_links_delegado_sel on public.myinvestor_links;
-- drop policy if exists myinvestor_links_cabecera on public.myinvestor_links;
-- grant select on table public.bank_links to authenticated;   -- el de la 0003, tabla entera
-- drop function if exists public.datos_dueno_delegado();
-- drop function if exists public.datos_cabecera_uid();
-- drop function if exists public.datos_mi_dueno();
-- drop function if exists public.datos_crear_invitacion();
-- drop function if exists public.datos_unirse(text, integer);
-- drop function if exists public.datos_salir();
-- drop function if exists public.datos_expulsar(uuid);
-- drop table if exists public.data_share_members;
-- drop table if exists public.data_shares;
-- ============================================================
