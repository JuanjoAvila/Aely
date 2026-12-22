# La clave de `ingest` de cada persona

`ingest` apunta las compras que lee el móvil. Cada persona entra con su propia clave, guardada en la tabla `ingest_tokens` (una por persona). **La crea la app sola: no hay ningún secreto que configurar en Supabase.**

---

## Cómo se crea

| Móvil | Dónde se activa | Cómo llega la clave a `ingest` |
|-------|-----------------|--------------------------------|
| Android | **Ajustes → Notificaciones → Apuntar mis compras solas** | La app le pasa la URL al lector (`setIngestUrl`) y el lector manda la clave en la cabecera `x-ingest-token` |
| iPhone | **Ajustes → Atajo de iPhone → Copiar URL del Atajo** | La URL copiada ya la lleva (`?token=`); se pega en el Atajo ([ATAJOS.md](ios/ATAJOS.md)) |

En los dos casos la app usa la clave que ya tenga esa persona y, si no hay ninguna, genera una aleatoria (`mcRandomToken()`) y la guarda en `ingest_tokens`. Con la sesión iniciada, la app de Android vuelve a pasarle la URL al lector cada vez que arranca, también después de reinstalar.

---

## Cómo se cambia

Hay una sola clave por persona: al cambiarla, la anterior deja de valer en todos sus móviles.

- **Con Android:** en **Ajustes → Notificaciones**, con conexión, apaga **Apuntar mis compras solas**, espera unos segundos y vuelve a encenderlo. Al apagarlo se borra su fila de `ingest_tokens`; al encenderlo se crea otra. Otro Android suyo coge la nueva al abrir la app; en el Atajo de iPhone hay que volver a pegar la URL.
- **Solo con iPhone:** borra su fila de `ingest_tokens` en Supabase (Table Editor), copia otra vez la URL desde la app y pégala en el Atajo.

---

## Qué comprueba `ingest`

- No pide sesión (`verify_jwt = false`): el lector trabaja con la app cerrada.
- Busca la clave en `ingest_tokens`. Sin clave, o con una que no está en la tabla, responde 403.
- Apunta el gasto en la cuenta de esa persona o, si es miembro de una cartera compartida, en la del titular (`duenoDeIngest`).
- No necesita secretos propios: `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` los pone Supabase. `INGEST_NATIVE_TWINS`, más abajo, es un interruptor opcional.

Para probarlo, haz una compra y mira que sale en la app tras sincronizar. Si no entra, mira «Diagnosticar «no me entró un gasto»», al final.

---

## Referencias

- Setup Supabase: [SETUP-SUPABASE.md](SETUP-SUPABASE.md)
- App Android: [SETUP-ANDROID.md](SETUP-ANDROID.md)
- Atajo de iPhone: [ios/ATAJOS.md](ios/ATAJOS.md)
- Tabla `ingest_tokens`: `supabase/migrations/0008_ingest_tokens.sql`

## Identidad y reintentos de ingest (candidato SEC02 F2)

La huella pertenece al evento y al usuario del token, no al importe/comercio. El [contrato de ranuras y ACK](briefs/sec02-ingest-native-slots.md) documenta las colisiones, reintentos503, lectores y compatibilidad sin SQL. Android conserva un debounce previo de180s que queda fuera de este cambio.

### PR313 R2: lector antes de activar escritura

La fase 1 añade la marca nativa no bancaria con huella completa. La Edge solo la escribe con INGEST_NATIVE_TWINS=1; por defecto está OFF y conserva filas/céntimos legacy normales, reteniendo R1 failclosed/recovery/ACK. No activar por este candidato: la fase 2 es otra PR tras confirmación del dueño de todos los móviles actualizados. Contrato y matriz en [SEC02](briefs/sec02-ingest-native-slots.md).

## Diagnosticar «no me entró un gasto»

Todo lo que `ingest` descarta deja **una línea JSON** en los logs de la función (`console.warn`, `"ev":"ingest_descarte"`), también lo que pasa antes de saber de quién es la notificación y cuando falla el insert en `app_events` (best-effort, `kind = ingest_skip`):

```sh
supabase functions logs ingest --project-ref <PROJECT_REF>
```

(o el panel de Supabase → Edge Functions → `ingest` → Logs, filtrando por `ingest_descarte`).

Campos: `motivo` (p. ej. `sin token`, `token inválido`, `demasiadas peticiones`, `cuerpo demasiado grande`, `ruido:<palabra>`, `sin importe`, `wallet: sin importe reconocible`, `sin tipo de cambio`, `dup: …`, `anti-dup: …`), `fuente` (`tr` / `wallet`), `user` (los **4 últimos** caracteres del `user_id`), `textLength` / `titleLength`, `tokenLength` (solo con token inválido) y `currency` (solo sin tipo de cambio). **Nunca** lleva importe, comercio, texto de la notificación, token ni el `user_id` entero: esos logs los ve cualquiera con acceso al proyecto. Para cruzarlo con el panel, busca en `app_events` el mismo motivo y la misma hora. Lo vigila `supabase/functions/ingest/descartes-log.test.ts`.

Los `503` (diferido, sin ranura, comprobación pendiente…) **no** son descartes: el lector los reintenta y no dejan esta línea.
