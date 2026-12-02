-- ============================================================
-- Aely — Política de RETENCIÓN de datos en la nube (2/12/2026, [vender] V4).
--
-- Por qué: para admitir usuarios ajenos el RGPD pide limitación del plazo de conservación (art. 5.1.e):
-- cada dato con un plazo y un motivo. Hasta ahora solo se purgaba `rate_limits` (0030). Lo demás:
--   · `app_events` (diagnóstico y uso) crecía sin fin: 5.569 filas en 5 meses con tres usuarios,
--     1.026 de más de 90 días (medido en solo lectura el 2/12/2026). Con usuarios de verdad esto
--     escala con cada sesión, y es lo único que lee alguien que no es el dueño del dato (el admin).
--   · `state_backups` promete 30 días, pero la poda la hace el CLIENTE al abrir la app
--     (`backupState`, 00-core.js). Quien deja de abrirla conserva sus copias para siempre:
--     la promesa se cumple solo para los que no hacen falta.
--   · `lapidas_renombre_log` (0032) es un registro técnico para poder deshacer una migración puntual.
--
-- Plazos (detalle y motivos en docs/RETENCION.md; resumen llano en public/privacy*.html):
--   app_events ............ 90 días   (un error sin repetir en 3 meses ya no se va a investigar;
--                                       cubre de sobra el ciclo beta → main de cualquier versión)
--   state_backups ......... 30 días   (lo que ya promete la app; ahora también sin abrirla)
--   lapidas_renombre_log .. 180 días  (margen para devolver una lápida levantada por la 0032)
--   rate_limits ........... 2 días    (0030, sin cambios)
-- NO se purga (son tus datos y se van con la cuenta, cascada `on delete cascade` + delete-account):
--   app_state (incluidas las lápidas de borrados, que impiden que el banco RESUCITE movimientos
--   borrados: purgarlas cambiaría saldos), expenses, bank_links, broker_links, myinvestor_links,
--   ingest_tokens, households/members/snapshots, profiles.
--
-- Diseño:
--   · Una función de SELECCIÓN pura (`retencion_plazos()`) con los plazos en un solo sitio; la purga
--     y el recuento previo (`retencion_dryrun()`) leen de ahí, así medir y borrar no pueden discrepar.
--   · `retencion_purga()` borra por lotes (tope por tabla y pasada) para no bloquear la BD con un
--     histórico grande la primera noche; lo que quede lo coge la noche siguiente.
--   · Tablas que aún no existan (p. ej. la 0032 sin aplicar) se saltan con `to_regclass`, no fallan.
--   · Solo service_role (y el propio cron, que corre como postgres). Ni anon ni authenticated.
--   · Idempotente: `create or replace` + desprograma el job antes de volver a programarlo.
--
-- NO la aplica ningún agente: producción necesita el OK del dueño. Medir antes en el SQL Editor:
--   select * from public.retencion_dryrun();
-- ============================================================

create extension if not exists pg_cron;

-- Plazos en un solo sitio. `columna` es la marca de tiempo que decide la antigüedad.
create or replace function public.retencion_plazos()
returns table (tabla text, columna text, dias integer)
language sql
immutable
set search_path = public, pg_temp
as $fn$
  values
    ('app_events'::text,           'created_at'::text, 90),
    ('state_backups'::text,        'day'::text,        30),
    ('lapidas_renombre_log'::text, 'created_at'::text, 180)
$fn$;

-- Condición «caducado» de una tabla. `day` es DATE (día civil UTC): compararlo con now() - 30 d lo
-- convierte a medianoche y a las 04:37 borraría el día entero, o sea una copia de 29 d 4 h. Se compara como
-- fecha contra hoy(UTC) - N, que es exactamente lo que conserva el cliente (backupState). Las columnas
-- timestamptz siguen con now() - N días.
create or replace function public.retencion_cond(p_col text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $fn$
  select case when p_col = 'day'
    then format('%I < (now() at time zone ''utc'')::date - $1', p_col)
    else format('%I < now() - make_interval(days => $1)', p_col)
  end
$fn$;

-- Cuántas filas borraría cada tabla AHORA (solo lectura). Es lo que se mira antes de aplicar.
create or replace function public.retencion_dryrun()
returns table (tabla text, dias integer, caducadas bigint, total bigint)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $fn$
declare
  p record;
begin
  for p in select * from public.retencion_plazos() loop
    if to_regclass('public.' || p.tabla) is null then
      continue;
    end if;
    tabla := p.tabla;
    dias := p.dias;
    execute format('select count(*) filter (where %s), count(*) from public.%I',
                   public.retencion_cond(p.columna), p.tabla)
      into caducadas, total using p.dias;
    return next;
  end loop;
end
$fn$;

-- Borra lo caducado, hasta `p_lote` filas por tabla y pasada. Devuelve lo borrado por tabla.
create or replace function public.retencion_purga(p_lote integer default 50000)
returns table (tabla text, borradas bigint)
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $fn$
declare
  p record;
  n bigint;
begin
  for p in select * from public.retencion_plazos() loop
    if to_regclass('public.' || p.tabla) is null then
      continue;
    end if;
    -- Por ctid y con límite: un DELETE sin tope sobre meses de telemetría la primera noche
    -- podría tener la tabla bloqueada justo cuando entra el primer ping de la mañana.
    execute format(
      'delete from public.%I where ctid in (select ctid from public.%I where %s limit $2)',
      p.tabla, p.tabla, public.retencion_cond(p.columna))
      using p.dias, greatest(p_lote, 1);
    get diagnostics n = row_count;
    tabla := p.tabla;
    borradas := n;
    return next;
  end loop;
end
$fn$;

revoke all on function public.retencion_cond(text) from public, anon, authenticated;
revoke all on function public.retencion_plazos() from public, anon, authenticated;
revoke all on function public.retencion_dryrun() from public, anon, authenticated;
revoke all on function public.retencion_purga(integer) from public, anon, authenticated;
grant execute on function public.retencion_cond(text) to service_role;
grant execute on function public.retencion_plazos() to service_role;
grant execute on function public.retencion_dryrun() to service_role;
grant execute on function public.retencion_purga(integer) to service_role;

-- 04:37 UTC: después de la purga de rate_limits (04:17) y fuera de las horas de uso.
do $do$
begin
  perform cron.unschedule('aely-retencion-purga');
exception when others then
  null;
end
$do$;

select cron.schedule(
  'aely-retencion-purga',
  '37 4 * * *',
  $job$ select public.retencion_purga(); $job$
);
