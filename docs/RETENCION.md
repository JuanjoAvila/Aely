# Retención de datos en la nube

Qué guarda Aely en Supabase, cuánto tiempo y por qué. La fuente de los plazos es
`public.retencion_plazos()` en `supabase/migrations/0034_retencion.sql`; `tests/retencion.test.mjs`
falla si este documento o la política de privacidad (`public/privacy*.html`, sección «retencion»)
dicen otra cosa.

Regla de fondo: **tus datos financieros se guardan mientras tengas cuenta y se borran con ella**.
Lo que caduca por antigüedad es solo lo técnico: diagnóstico, copias de seguridad y registros
internos. Nada que cambie un saldo.

## Plazos

| Tabla | Qué es | Plazo | Por qué |
|-------|--------|-------|---------|
| `app_events` | errores, pantallas usadas y tiempos de sincronización | 365 días (12 meses) | Decisión del dueño (06/12/2026): un año permite comparar versiones y estacionalidad, y cubre de sobra el paso beta → main de cualquier versión. Es lo único que lee alguien distinto del dueño del dato (el administrador): cuanto menos dure, mejor. |
| `state_backups` | copia diaria del estado para poder restaurar | 30 días | Es lo que la app ya promete y poda al abrirla; el servidor lo cumple también para quien deja de abrirla. |
| `lapidas_renombre_log` | registro de lápidas levantadas por la migración 0032 | 180 días | Solo sirve para deshacer esa migración; seis meses de margen bastan para detectar un error. |
| `rate_limits` | contadores de los frenos anti-abuso (incluye hashes de IP) | 2 días | Ya en la 0030: la ventana más larga de un freno es 1 día. |

## Lo que NO caduca (se va con la cuenta)

`app_state` (cartera, ajustes y **lápidas de borrado**), `expenses`, `bank_links`, `broker_links`,
`myinvestor_links`, `ingest_tokens`, `profiles`, `households` / `household_members` /
`household_snapshots`. Todas cuelgan de `auth.users` con `on delete cascade`; Ajustes → Borrar mi
cuenta (Edge `delete-account`) revoca las sesiones bancarias y borra el usuario.

Las lápidas viven dentro de `app_state` y **no se purgan**: son las que impiden que el banco vuelva
a traer un movimiento que el usuario borró. Quitarlas por antigüedad resucitaría gastos y movería
saldos. (Medido el 2/12/2026: la mayor tiene 366 claves, unos KB; no es un problema de tamaño.)

## Inventario medido (2/12/2026, solo lectura, 3 usuarios)

| Tabla | Filas | Desde | Notas |
|-------|-------|-------|-------|
| `app_events` | 5.569 | 2026-07-10 | ~1.300 en 30 días; 1.026 ya con más de 90 días (plazo anterior) |
| `expenses` | 1.542 | 2026-06-18 | dato del usuario |
| `state_backups` | 70 | 2026-11-02 | el cliente ya poda a 30 días |
| `bank_links` · `ingest_tokens` · `profiles` · `app_state` | 7 · 3 · 3 · 3 | — | una por enlace/usuario |
| `household_*` · `myinvestor_links` · `broker_links` | 1–2 · 1 · 0 | — | — |

Lo que crece con el uso es `app_events` (por sesión) y `expenses` (por movimiento). El primero
queda acotado a 365 días; el segundo es el dato del usuario.

## Cómo se aplica

Ver «Retención» en `docs/SETUP-SUPABASE.md`. Resumen: aplicar la 0034 con el OK del dueño, mirar
`select * from public.retencion_dryrun();` antes y después. El job `aely-retencion-purga` corre a
las 04:37 UTC y borra en lotes de 50.000 filas por tabla; si queda algo, sigue la noche siguiente.

## Pendiente de decidir (no implementado)

- **Cuentas inactivas**: borrar (con aviso previo por correo) las que lleven, p. ej., 24 meses sin
  abrir la app. Necesita el aviso y la decisión del dueño; hoy no se borra nada por inactividad.
- **Copias mensuales**: guardar además una copia por mes durante un año exigiría cambiar la poda
  del cliente (`backupState`), que hoy borra todo lo de más de 30 días.
- Revisión legal de los plazos (encargados de tratamiento: Supabase, Sentry, Enable Banking).

## Orden de publicación de la política de privacidad

Los plazos de `public/privacy*.html` (sección `id="retencion"`) están redactados como compromiso,
pero solo son ciertos cuando la 0034 está aplicada. Van en el ÚLTIMO commit de la rama
(`[vender] privacidad: plazos (publicar solo tras aplicar 0034)`): el integrador puede dejarlo fuera
hasta que el dueño aplique la migración. Si se deja fuera, `tests/retencion.test.mjs` exige esa
sección: se quita también el último bloque de ese test.
