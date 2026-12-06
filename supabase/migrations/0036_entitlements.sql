-- ============================================================
-- Aely — Entitlements (derecho de uso) y prueba gratuita, 06/12/2026. camino-a-vender §5, parte neutra.
--
-- Qué es: una fila por usuario que dice qué plan tiene, en qué estado está y hasta cuándo dura su
-- prueba. Sin pasarela ni precio: `origen` dice quién la creó ('alta', 'manual', 'tienda'...) y
-- `proveedor_ref` queda null hasta que haya proveedor de pago (sirve para cualquiera).
--
-- Qué NO hace: no cambia nada visible. El cliente solo la LEE y hoy `tieneAcceso()` devuelve true
-- siempre (bandera apagada). No rellena filas de los usuarios que ya existen: eso es una decisión de
-- producto (fundadores, fechas) que va aparte.
--
-- Seguridad: RLS activo; el usuario solo LEE su fila; nadie `authenticated` ni `anon` escribe (solo
-- service_role, que se salta RLS, y el trigger del alta, que es SECURITY DEFINER).
--
-- Aditiva y aislada: no toca ninguna tabla existente. NO se aplica desde la rama: va desde main con
-- el OK del dueño (docs/SETUP-SUPABASE.md). Idempotente.
-- ============================================================

create table if not exists public.entitlements (
  user_id       uuid primary key references auth.users(id) on delete cascade,
  plan          text not null default 'prueba' check (plan in ('prueba','gratis','pro')),
  estado        text not null default 'activo' check (estado in ('activo','caducado','cancelado')),
  trial_hasta   timestamptz,
  origen        text not null default 'alta',    -- alta | manual | tienda | web (quién creó la fila)
  proveedor_ref text,                            -- id en el proveedor de pago; null hasta que exista
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

alter table public.entitlements enable row level security;

drop policy if exists "entitlements_own_read" on public.entitlements;
create policy "entitlements_own_read" on public.entitlements
  for select to authenticated using (auth.uid() = user_id);

-- Supabase da ALL a anon/authenticated en tablas nuevas: se quita todo y se concede solo la lectura.
revoke all on table public.entitlements from anon, authenticated;
grant select on table public.entitlements to authenticated;
grant select, insert, update, delete on table public.entitlements to service_role;

-- Días de prueba al darse de alta. Un solo sitio: cambiarlo es reemplazar esta función.
create or replace function public.entitlements_dias_prueba()
returns integer
language sql
immutable
as $$ select 14 $$;

-- Alta: cada usuario nuevo nace con su prueba. Trigger aparte de `handle_new_user` (0016/0029) para
-- no reescribir el de perfiles.
create or replace function public.entitlements_alta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.entitlements (user_id, plan, estado, trial_hasta, origen)
  values (new.id, 'prueba', 'activo', now() + make_interval(days => public.entitlements_dias_prueba()), 'alta')
  on conflict (user_id) do nothing;
  return new;
exception when others then
  -- El alta del usuario nunca falla por esto: sin fila, tieneAcceso() decide (hoy true) y se arregla a mano.
  raise warning 'entitlements_alta: no se pudo crear la fila de %: % (%)', new.id, sqlerrm, sqlstate;
  return new;
end;
$$;

revoke execute on function public.entitlements_alta() from public, anon, authenticated;

drop trigger if exists on_auth_user_entitlement on auth.users;
create trigger on_auth_user_entitlement
  after insert on auth.users
  for each row execute function public.entitlements_alta();
