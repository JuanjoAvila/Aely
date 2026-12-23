-- ============================================================
-- 0037: authenticated deja de poder leer access_token/refresh_token de myinvestor_links
-- ============================================================
-- Hallado por el test de aislamiento (tests/aislamiento-rls.test.mjs) en Supabase LOCAL (#601,
-- 07/12/2026): la 0010 da grants POR COLUMNA a authenticated, pero no quita los privilegios por
-- defecto que Supabase concede en public (ALL a anon y authenticated). El SELECT de tabla gana al
-- de columnas, así que `select=*` devolvía al usuario SUS PROPIOS tokens (la RLS sigue impidiendo
-- ver los de otro). Rompe la defensa en profundidad que la 0010 prometía (un XSS los leería).
-- Igual que la 0031 con broker_links: revoke all y se vuelven a dar solo las columnas de estado
-- (las de la 0010 + device_id de la 0012/0024; es lo que lee src/modules/00-core.js).
-- Idempotente. Sin datos tocados.
-- ============================================================

revoke all on table public.myinvestor_links from anon, authenticated;
grant select (user_id, status, last_sync, created_at, updated_at, device_id)
  on table public.myinvestor_links to authenticated;
grant select, insert, update, delete on table public.myinvestor_links to service_role;
