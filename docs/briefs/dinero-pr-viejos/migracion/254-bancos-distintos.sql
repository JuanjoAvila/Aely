-- ============================================================
-- PROPUESTA, SIN APLICAR. PR 254: dos compras iguales de dos bancos distintos.
--
-- Vive fuera de `supabase/migrations` a propósito: `supabase.yml` con migraciones=si aplica TODAS las
-- pendientes de esa carpeta, no solo la que se quiere.
--
-- Qué pasa hoy: el índice único `expenses_dedup_idx (user_id, fecha, importe, comercio)` no mira el
-- banco y los cargos del banco van todos a las 12:00. El segundo choca y se descarta sin error.
--
-- Qué hace: un trigger BEFORE INSERT. Si el hueco lo ocupa un cargo de OTRO banco (o de otra cuenta
-- conocida del mismo banco), guarda el nuevo un segundo después, el mismo día. Es la idea de
-- `fechaConOrdinal` (que separa por milisegundos dos cargos iguales del MISMO banco) aplicada entre bancos.
--
-- Qué NO toca: el índice sigue igual, así que el `on conflict` de los móviles sin actualizar y de
-- `ingest` sigue valiendo. No cambia filas guardadas, columnas, RLS ni permisos de la tabla.
-- Si no se sabe el banco, o falta la cuenta en uno de los dos, se queda como hoy.
--
-- Qué NO arregla: los gastos que ya se perdieron, y la mezcla dentro del móvil con enlaces antiguos sin cuenta.
--
-- Idempotente. Marcha atrás: `254-bancos-distintos.marcha-atras.sql`.
-- ============================================================
begin;
set local lock_timeout = '5s';

create or replace function public.expenses_separa_bancos()
returns trigger
language plpgsql
security invoker                 -- lee con los permisos de quien inserta: RLS sigue mandando
set search_path = ''
as $fn$
declare
  patron  constant text := '^ob(?:-hist)?:([^~#]+)';
  banco   text := substring(new.source from patron);
  cuenta  text := substring(new.source from '#acc([^#]+)');
  orden   text := coalesce(substring(new.source from '#n([0-9]+)$'), '1');
  suya    timestamptz;
  hueco   timestamptz;
  ocupa   text;
begin
  if banco is null then return new; end if;

  -- Dos móviles a la vez: el segundo espera aquí y ya ve lo que guardó el primero.
  perform pg_advisory_xact_lock(hashtextextended('expenses_separa_bancos:' || new.user_id::text, 0));

  select e.source into ocupa from public.expenses e
   where e.user_id = new.user_id and e.fecha = new.fecha and e.importe = new.importe and e.comercio = new.comercio;
  -- Los huecos de los 30 segundos siguientes. El rango de fecha va aparte para que use el índice.
  -- ¿Ya está este mismo cargo, aunque sea en un hueco corrido? Entonces choca con él, como siempre.
  select e.fecha into suya from public.expenses e
   where e.user_id = new.user_id and e.importe = new.importe and e.comercio = new.comercio
     and e.fecha >= new.fecha and e.fecha <= new.fecha + interval '30 seconds'
     and date_part('microseconds', e.fecha - new.fecha)::bigint % 1000000 = 0
     and substring(e.source from patron) = banco
     and coalesce(substring(e.source from '#n([0-9]+)$'), '1') = orden
     and (cuenta is null or substring(e.source from '#acc([^#]+)') is null
          or substring(e.source from '#acc([^#]+)') = cuenta)
   order by e.fecha limit 1;
  if suya is not null then new.fecha := suya; return new; end if;

  -- Hueco libre, o lo ocupa algo que no es un cargo de banco: como hoy.
  if ocupa is null or substring(ocupa from patron) is null then return new; end if;

  for k in 1..30 loop
    hueco := new.fecha + make_interval(secs => k);
    exit when (hueco at time zone 'UTC')::date <> (new.fecha at time zone 'UTC')::date;
    if not exists (select 1 from public.expenses e
       where e.user_id = new.user_id and e.fecha = hueco and e.importe = new.importe and e.comercio = new.comercio)
    then new.fecha := hueco; return new; end if;
  end loop;
  return new;
end;
$fn$;

revoke all on function public.expenses_separa_bancos() from public;

drop trigger if exists expenses_separa_bancos on public.expenses;
create trigger expenses_separa_bancos
  before insert on public.expenses
  for each row execute function public.expenses_separa_bancos();

commit;
