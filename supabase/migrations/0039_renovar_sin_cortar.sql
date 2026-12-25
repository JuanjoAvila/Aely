-- ============================================================
-- Aely — Renovar un banco sin cortar el que funciona, 23/12/2026.
--
-- Qué es: dos columnas en `bank_links`, vacías salvo mientras se renueva un enlace activo.
--   renov_issued_at  hora del `state` de esa renovación. `state_issued_at` sigue siendo la del
--                    permiso en uso y no cambia hasta que entra el nuevo.
--   renov            permiso nuevo ya concedido por el banco y sin confirmar todavía en la app
--                    (sesión cifrada, cuentas y vigencia). `bank-confirm` lo pasa a su sitio.
--
-- Orden: va ANTES que las funciones que la usan. Las funciones anteriores no nombran estas columnas
-- y siguen igual con ellas puestas, así que volver atrás es redesplegar esas funciones y nada más.
--
-- Seguridad: la 0035 dejó la lectura de `authenticated` por columnas, así que una columna nueva
-- nace cerrada. No se añade a ese grant a propósito: `renov` lleva una sesión del banco.
--
-- Aditiva e idempotente. NO se aplica desde la rama (docs/SETUP-SUPABASE.md).
-- ============================================================

alter table public.bank_links add column if not exists renov_issued_at timestamptz;
alter table public.bank_links add column if not exists renov jsonb;

-- CÓMO SE DESHACE (opcional; solo con las funciones anteriores ya desplegadas):
-- alter table public.bank_links drop column if exists renov;
-- alter table public.bank_links drop column if exists renov_issued_at;
