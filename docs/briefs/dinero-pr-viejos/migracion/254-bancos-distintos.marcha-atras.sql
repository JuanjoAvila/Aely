-- ============================================================
-- PROPUESTA, SIN APLICAR. Marcha atrás de `254-bancos-distintos.sql`.
--
-- Quita el trigger y su función. No borra ni mueve ningún gasto: los que se guardaron un segundo después
-- se quedan, y siguen cumpliendo el índice de siempre. Desde ese momento vuelve el fallo para los nuevos.
-- Idempotente.
-- ============================================================
begin;
set local lock_timeout = '5s';
drop trigger if exists expenses_separa_bancos on public.expenses;
drop function if exists public.expenses_separa_bancos();
commit;
