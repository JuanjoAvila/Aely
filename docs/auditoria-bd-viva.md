# Auditoría de la BD viva: aislamiento entre usuarios (02/12/2026)

Camino a vender, V1. Pregunta: ¿la base de datos de **producción** impide que un usuario lea o
toque los datos de otro? Hecho en **solo lectura**: no se aplicó nada ni se escribió en producción.

## Cómo se miró (y qué no se pudo ver)

| Vía | Resultado |
|-----|-----------|
| Token de gestión de Supabase (SQL directo, `pg_policies`) | **401**. Sin él no hay SQL. Sin `psql`, Docker ni CLI de Supabase en el PC. |
| PostgREST con la clave de servicio: esquema OpenAPI | ✅ Lista real de tablas, columnas y RPC → qué migraciones están aplicadas. |
| PostgREST con `Accept-Profile: pg_catalog` | 406: solo se exponen `public` y `graphql_public`. **La RLS no se puede leer así.** |
| PostgREST con la clave **anon** (la que va en la app) contra cada tabla y dos RPC | ✅ Prueba real del camino sin sesión. |
| Recuentos `HEAD … count=exact` con la clave de servicio | ✅ Solo números, ningún dato de fila. |

**Límite honesto:** que la RLS esté *activada* y que las políticas sean las de las migraciones
está **inferido** del esquema aplicado, no leído de `pg_class`/`pg_policies`. La 0033 (propuesta)
añade `auditoria_rls()` para convertirlo en prueba la próxima vez, y `tests/aislamiento-rls.test.mjs`
lo comprueba por comportamiento contra un Supabase local.

## Qué está aplicado en producción

Las 15 tablas de `public`: `app_state`, `expenses`, `state_backups`, `bank_links`, `app_events`,
`ingest_tokens`, `myinvestor_links`, `cron_secrets`, `households`, `household_members`,
`household_snapshots`, `profiles`, `rate_limits`, `broker_links`, `lapidas_renombre_log`.

| Migración | ¿Aplicada? | Señal en el esquema vivo |
|-----------|-----------|--------------------------|
| 0001–0027 | Sí | Todas sus tablas y columnas (`nota`, `divisa`, `ob_name`, `ingest_event_id`, `invite_expires_at`…). |
| 0028 hogar endurecido | **Sí** | Existen `join_household(text)` y `hogar_fallos_globales_agotados()`. `docs/AMENAZAS.md` fila 15 dice «sin aplicar»: **desfasado**. |
| 0029 admin sin correo | Probable, **no verificable** | Solo cambia el cuerpo de `handle_new_user()`; sin SQL no se ve. `profiles` ya no tiene columna de correo. Hay 1 admin. |
| 0030 purga de `rate_limits` | Sí | Existe `prune_rate_limits()`. |
| 0031 brókers | Sí | `broker_links` y `broker_next_nonce()`. |
| **0032 lápidas de renombre** | **Sí, y no estaba en el repo** | `lapidas_renombre_log` y tres RPC `lapidas_renombre_*`. El fichero solo vivía en un commit de deploy que ninguna rama contiene; recuperado a `supabase/migrations/`. |

## Hallazgos

| # | Hallazgo | Severidad | Arreglo |
|---|----------|-----------|---------|
| 1 | **Sin sesión (anon) no se llega a nada.** Las 15 tablas devuelven `42501 permission denied`, el OpenAPI anon da 401 y las RPC `is_household_member/owner` también. | ✅ Correcto (probado en vivo) | — |
| 2 | **Con sesión, cada tabla con `user_id` filtra por `auth.uid() = user_id`** según migraciones: `expenses`, `app_state`, `state_backups`, `ingest_tokens` (todo propio); `bank_links`, `myinvestor_links`, `broker_links`, `profiles` (solo leer lo propio; los dos últimos con grants por columna que esconden credenciales); `app_events` (insertar lo propio, leer solo el admin por `profiles.is_admin`); Hogar por pertenencia (`is_household_member`). `rate_limits`, `cron_secrets`, `lapidas_renombre_log`: RLS sin políticas y sin grants (solo servidor). Ninguna tabla sin RLS en las migraciones. | ✅ Correcto **por inferencia** | 0033 `auditoria_rls()` + correr el test de aislamiento. |
| 3 | **Nadie puede hacerse admin**: `profiles` no tiene política de UPDATE ni grant de escritura para `authenticated`. | ✅ por inferencia | Cubierto por el test. |
| 4 | **Borrar la cuenta borra todo**: las 12 FK a `auth.users` llevan `on delete cascade` (incluido `households.created_by`, y por él sus miembros y fotos). `rate_limits` no tiene `user_id` (cubos por clave, se purgan con 0030). | ✅ por migraciones | El test borra un usuario y cuenta sus filas en cada tabla. |
| 5 | **`join_household_by_code` sigue abierta a `authenticated`** y sus fallos no se cuentan (la excepción deshace el contador). Solo frena el tope global que alimenta la nueva `join_household`. Con códigos de 10 caracteres de `getRandomValues` adivinar es inviable en la práctica. | Media-baja | Retirarla (`revoke … from authenticated`) cuando ninguna app instalada anterior a la 0028 la use. Comentado en la 0033, **no** incluido. |
| 6 | **`app_events.email`**: 2.267 de 5.569 eventos guardan un correo. Ninguno desde el 20/11 (el cliente manda `null`), pero el admin lee toda la telemetría y una app vieja lo seguiría mandando. | Media (RGPD: dato de más) | 0033: trigger que lo fuerza a null y vaciado de lo que hay. |
| 7 | **Deriva repo ↔ producción**: la 0032 estaba aplicada sin estar en ninguna rama. Quien reconstruyera la BD desde el repo no tendría esa tabla. | Media | Recuperada en esta rama. Regla: una migración aplicada entra en `beta` en la misma tanda. |
| 8 | **La auditoría no puede leer la RLS** (token de gestión en 401). | Baja (de proceso) | Renovar el token o aplicar la 0033 y llamar `rpc/auditoria_rls` con la clave de servicio. |
| 9 | La 0006 conserva en el historial del repo público un correo escrito en una política (la 0016 ya la sustituyó por `is_admin`). | Baja | Nada que hacer en la BD; ya público. |

## Pendiente (necesita OK del dueño)

1. Aplicar la 0033 en producción (o, como mínimo, su primera función para leer la RLS de verdad).
2. Levantar un Supabase local (Docker + CLI) y correr `tests/aislamiento-rls.test.mjs` (ver
   `docs/SETUP-SUPABASE.md`, «Test de aislamiento entre usuarios»).
3. Actualizar `docs/AMENAZAS.md` fila 15: la 0028 ya está aplicada.
