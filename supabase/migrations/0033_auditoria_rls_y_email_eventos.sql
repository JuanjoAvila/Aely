-- ============================================================
-- Aely — Auditoría de la BD viva (camino a vender, V1 · 02/12/2026). PROPUESTA, SIN APLICAR:
-- necesita el OK del dueño (toca producción y borra un dato de filas existentes).
--
-- 1. LA AUDITORÍA NO PODÍA LEER LA RLS. El token de gestión da 401 y PostgREST solo expone
--    `public`, así que con la clave de servicio se ven tablas y columnas pero NO si la RLS está
--    activa ni qué políticas hay: el informe tuvo que fiarse de las migraciones. Esta función da
--    esa foto en solo lectura y SOLO a service_role, para que la próxima auditoría sea prueba y no
--    inferencia (docs/auditoria-bd-viva.md).
--
-- 2. `app_events.email` GUARDA CORREOS QUE YA NADIE NECESITA. El cliente escribe `email:null`
--    desde hace semanas, pero quedan filas viejas con correo (2.267 de 5.569 el 02/12, ninguna
--    desde el 20/11) y un móvil con una versión antigua lo seguiría mandando. El admin lee TODA la
--    telemetría: un correo ahí es dato personal de más. Se vacía y un trigger lo deja a null.
-- ============================================================

create or replace function public.auditoria_rls()
returns table (tabla text, rls boolean, rls_forzada boolean, politicas jsonb)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select c.relname::text,
         c.relrowsecurity,
         c.relforcerowsecurity,
         coalesce((select jsonb_agg(jsonb_build_object(
                     'nombre', p.policyname, 'cmd', p.cmd, 'roles', p.roles,
                     'using', p.qual, 'check', p.with_check) order by p.policyname)
                   from pg_policies p
                   where p.schemaname = 'public' and p.tablename = c.relname), '[]'::jsonb)
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p')
  order by c.relname;
$$;
revoke all on function public.auditoria_rls() from public, anon, authenticated;
grant execute on function public.auditoria_rls() to service_role;

create or replace function public.app_events_sin_email()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.email := null;
  return new;
end;
$$;
revoke all on function public.app_events_sin_email() from public, anon, authenticated;

drop trigger if exists app_events_sin_email on public.app_events;
create trigger app_events_sin_email
  before insert or update on public.app_events
  for each row execute function public.app_events_sin_email();

update public.app_events set email = null where email is not null;

-- NO incluido a propósito: retirar `join_household_by_code`. Sus fallos siguen sin contarse
-- (la excepción deshace el contador, ver 0028) y es la única puerta de fuerza bruta al código
-- de un Hogar que queda. Pero las apps instaladas anteriores a la 0028 la llaman para unirse, y
-- quitarla les rompe el Hogar. Cuando ninguna versión viva la use:
--   revoke execute on function public.join_household_by_code(text) from authenticated;
