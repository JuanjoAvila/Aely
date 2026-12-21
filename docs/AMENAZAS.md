# Modelo de amenazas — Aely

> Escrito el 2026-07-28. Sale de la segunda tanda de la review externa, donde se anotó que era
> «el más útil de los suyos porque no es papel: alimenta dos filas ya pendientes». Eso es lo que
> pretende esta página — no lucir, sino dejar por escrito **qué está cubierto y con qué**, para
> que lo que NO lo está deje de ser una sensación y pase a ser una tarea con nombre.

**Qué hay que proteger, por orden.** No es el código: es que nadie que no sea el dueño de una
cartera pueda ver sus movimientos, sus saldos o sus tokens de banco; y que sus datos no se
pierdan ni se corrompan. El repo es público a propósito (lo exige Pages gratis), así que la
seguridad no puede depender de que nadie mire el código.

## Superficie real

| Pieza | Dónde corre | Quién puede hablarle |
|-------|-------------|----------------------|
| PWA / APK | El móvil de cada usuario | Quien tenga el móvil |
| Supabase (Postgres + Auth) | Nube | Cualquiera con la URL y la clave anónima (que es pública por diseño) |
| 15 Edge Functions | Nube | Igual; algunas exigen JWT y otras no pueden (`ingest`, `myinvestor-keepalive`) |
| GitHub Pages | Nube | Todo el mundo, en lectura |
| Release `beta` | Nube | Todo el mundo, en lectura |

## La tabla

| # | Amenaza | Estado | Con qué |
|---|---------|--------|---------|
| 1 | **XSS en el cliente** (un comercio o un concepto con `<script>`) | ✅ | React escapa todo lo que pinta y no se usa `dangerouslySetInnerHTML` en ningún sitio. Encima, CSP sin `unsafe-eval` y con `script-src` cerrado. `e2e/csp.spec.mjs` vigila que la política no se relaje ni bloquee nada. La CSP publicada está sellada (4.26.243): `script-src` ya no lleva `'unsafe-inline'`, sino la huella sha256 de cada bloque inline (`scripts/csp-sellar.mjs`, en `deploy.yml` y `beta.yml` tras minificar), así que un script inyectado no corre. La fuente y el bundle de la APK aún lo llevan. |
| 2 | **Inyección SQL** | ✅ | No se construye SQL en el cliente: todo va por PostgREST parametrizado o por RPC. Las funciones SQL propias (`check_rate_limit`) reciben argumentos tipados. |
| 3 | **Leer la cartera de otro** | ✅ | RLS en todas las tablas, con política por `auth.uid()`. La clave anónima no da acceso a nada sin sesión. |
| 4 | **Token de ingest robado** (el del lector de notificaciones) | ✅ | 256 bits de `crypto.getRandomValues`, viaja **en cabecera** (no en la URL, que acaba en logs), y se compara en tiempo constante. Rate limit de 60/min por IP. `tests/security.test.mjs` falla si alguna credencial vuelve a salir de `Math.random()`. |
| 5 | **Notificación falsa** que apunte un gasto que no existe | ⚠ | El `ingest` valida el token, así que hace falta robarlo primero (#4). Con el token, sí se pueden inyectar movimientos. **Impacto: datos sucios, no robo.** Se asume: el arreglo real es firmar cada apunte, y no compensa hoy. |
| 6 | **Replay** de una petición legítima | ⚠ | El `state` del OAuth caduca a los 30 min y **solo vale una vez**, así que el paso crítico (autorizar un banco) está cubierto. En `ingest` (medido el 13/12 contra el handler real con base de datos simulada; `ingest` se desplegó ese mismo día desde esa fuente, pero en producción no se ha probado la repetición) depende de si la petición trae `evento`, la huella que mandan las APK desde la 4.26.6 y el Atajo de iPhone: **con `evento`**, repetirla —al momento, a la vez u horas después— devuelve el gasto ya guardado y no crea otra fila (`expenses.ingest_event_id` único, migración 0025). **Sin `evento`** (APK más viejas, MacroDroid): con la misma `fecha` la corta el índice único por usuario, fecha, importe y comercio; sin `fecha` sí entra otra fila, marcada `#dup` y sin sumar. Lo vigila `ingest/native-identity.test.ts`. **Queda:** si el gasto se borró entre medias, la repetición lo vuelve a insertar; si Android publica otra vez el aviso con otra hora o clave, es otro `evento` y entra como otra compra, porque con lo que manda el móvil no se distingue de una segunda compra real (haría falta el identificador de la operación del banco); y quien tenga el token puede inventarse eventos nuevos (#5). → **parcial.** |
| 7 | **Función pública abusada** (`ingest`, `myinvestor-keepalive`) | ⚠ | `ingest`: token + rate limit. `myinvestor-keepalive`: secreto guardado **en la BD** (`cron_secrets`, con RLS sin políticas → nadie lo lee desde fuera), nunca en el repo. `categorize`/`help-assistant` ya frenan su camino de pago. Repasado función por función el 13/12 (en fuente), peticiones/segundos vía `_shared/ratelimit.ts`. **`bank-*`:** por usuario, 10/600 conectar y desconectar, 20/600 confirmar, 30/600 sync (la lectura sola, además, 1 cada 6 h y 3 al día), 60/600 listar bancos; **`bank-callback`:** 60/60 por IP hasheada y 10/600 por usuario. **`broker-connect`/`broker-sync`:** 10/600. **`myinvestor-connect`:** 10/600. **`delete-account`:** 5/600. **`prices`:** 30/600 por usuario y un tope global por hora, encendidos por defecto (`PRICES_RATE_LIMIT=0` los apaga); frenan el abuso, no garantizan el cupo por minuto de Finnhub (30 peticiones × 25 símbolos). `myinvestor-disconnect` y `broker-disconnect` no llevan freno: solo borran la fila propia, sin llamar a nadie. **`myinvestor-sync`:** 10/600 por titular, **en fuente, sin desplegar** (s24): la app que explica el 429 («Espera unos minutos…») va ANTES que la función, porque la de antes enseñaba el error de la librería en inglés. **Queda:** publicar esa app y después desplegar `myinvestor-sync`. → **parcial.** |
| 8 | **Basura en el cuerpo de una petición** | ⚠ | **Auditado función por función el 13/12 y desplegado ese día** (`prices`, `bank-aspsps`, `bank-connect`, `bank-disconnect`, `myinvestor-connect`, `bank-sync`, `ingest`)**.** Las de banco, bróker, MyInvestor, `categorize` y `delete-account` ya validaban tope, JSON y tipos con `_shared/request_body.ts` (400/413 antes de tocar BD o proveedor), y `help-assistant` con su propia lectura. Se cierran los huecos que quedaban: `ingest` (campos que tumbaban la conversión, fecha o importe que Postgres no admite, emoji cortado por el tope), `prices` (JSON roto, `symbols` que no es lista), `bank-connect`/`bank-disconnect` (nombre con caracteres de control o enorme), `bank-aspsps` (país de la URL) y `myinvestor-connect` (valores que no caben en una cabecera). Después (s19, también desplegado): `bank-sync` ya no devuelve el mensaje de la excepción, `ingest` corta la lectura por el camino aunque el cuerpo no anuncie su tamaño, y `bank-connect` da 400 si el proveedor contesta `WRONG_ASPSP_PROVIDED` (no probado contra el proveedor real). **Queda:** un banco o país inexistente sin ese código, y el país en `bank-aspsps`, siguen en 500. En fuente, sin desplegar (s23): el widget de Mi ciclo en `ingest` ya no lanza una excepción si el servidor pasa a ICU 72. → **parcial.** |
| 9 | **Datos personales en los logs** | ⚠ | `guard-privacy` vigila el cliente (que no se logueen importes ni correos). **Auditado sitio por sitio el 13/12; lo de las funciones, desplegado ese día solo en siete** (las de la fila 8)**.** `app_events` y Sentry ya se reconstruían con listas cerradas. Huecos cerrados: la excepción que nadie capturaba salía entera en los logs (ahora `falloCerrado`: función, clase, tipo y línea), los nombres de campo del banco en `ob_sin_nombre`, y tarjeta, DNI/NIE y fijo en el texto de sugerencias. **Queda:** las demás funciones siguen SIN DESPLEGAR con ese cierre (`falloCerrado` va dentro de cada una: `bank-confirm`, `broker-*`, `myinvestor-sync`, `myinvestor-disconnect`, `categorize`, `help-assistant`, `delete-account`); en una sugerencia que la persona escribe y envía, nombres, comercios e importes sí viajan; `app_events` guarda el `user_id`; `trCode` de Trade Republic se filtra por forma, no por lista; el aviso de la migración 0036 escribe `sqlerrm` en el log de Postgres. → **parcial.** Las métricas de uso nuevas (4.13.0) sí nacen cerradas: vocabulario fijo en `USO_OK`, sin texto libre. |
| 10 | **Secretos en el repo** | ✅ | Repo público y ni una clave dentro. Los CSV de extractos están en `.gitignore`. El espejo de la memoria (`npm run memoria`) **aborta** si algo sensible sobrevive al filtro. |
| 11 | **Bundle OTA manipulado** | ⚠ | Se descarga de GitHub por HTTPS y solo avanza de versión (`_mcNewerVer`). No hay firma propia: quien controlara la cuenta de GitHub podría publicar un bundle. Se asume — es la misma confianza que ya se le da al repo. Desde la 4.26.243 `version.json` lleva el `checksum` SHA-256 del zip y la app se lo pasa al actualizador, que tira un zip que no case (`mcBundleOpts`, `12-boot`): integridad, no autenticidad; la firma queda para la APK. |
| 12 | **Móvil perdido o prestado** | ✅ | Bloqueo por huella opcional (Ajustes → Cuenta). Sin él, quien tenga el móvil desbloqueado ve la cartera: igual que cualquier app de banco sin PIN propio. |
| 13 | **Un banco corta el acceso por «uso robótico»** | ✅ | No es seguridad, pero se comporta igual de mal: desde el 16/11/2026 la lectura sola al entrar lleva tope (6 h, 3 al día contando las manuales, pausa hasta mañana tras un 429 o un permiso rechazado). Los syncs vivos están listados en `ARQUITECTURA.md`. |
| 14 | **Consentimiento bancario huérfano** (una autorización PSD2 viva que ninguna fila conoce) | ⚠ | En fuente desde el 18/11, sin desplegar: lo revocan `bank-disconnect` (ya activo), `delete-account` y el `bank-callback` que pierde la carrera con una reconexión (`_shared/eb-revocar.ts`). Si el proveedor no responde, caduca solo a los 90 días como mucho. |
| 15 | **Adivinar el código de un Hogar** (da lectura de los saldos de sus miembros) | ⚠ | Códigos de 10 de `getRandomValues`. El freno de la 0022 no contaba los fallos (la excepción deshacía el contador); la 0028 (sin aplicar) añade una función que sí los cuenta, tope global, caducidad y expulsar. Falta que la app la use. **El hueco sigue abierto** hasta retirar `join_household_by_code` (la app instalada la usa): sus fallos siguen sin contarse aunque se aplique la 0028. |
| 16 | **Clickjacking** (la app metida en un iframe de otra web) | ✅ | GitHub Pages no manda `X-Frame-Options` (medido el 18/11) y `frame-ancestors` no vale en `<meta>`. Desde la 4.26.243, `12-boot` no monta la app dentro de un marco: la página queda en blanco. |
| 17 | **Clave de cifrado de los tokens filtrada o vieja** (`TOKEN_ENCRYPTION_KEY`) | ⚠ | En fuente desde el 13/12, sin desplegar: se puede cambiar sin desconectar a nadie (`TOKEN_ENCRYPTION_KEY_OLD` y recifrado por el cron; pasos en `SETUP-SUPABASE.md`). Si se filtró junto con la base, además hay que revocar y reconectar. |

## Lo que sale de aquí (y va al ROADMAP)

1. **Validar la entrada de las diez Edge Functions** (#8) — tipos, tamaños y rangos de cada campo,
   con un test que mande basura y espere un **400**, no un 500.
2. **Auditar qué acaba en `app_events` y en Sentry** (#9) y limpiarlo **en origen**, no al leerlo.
3. **Desplegar el rate limit** de `myinvestor-sync` (#7), ya en fuente, cuando la app que sabe enseñar
   un 429 esté publicada — el resto de funciones que llaman fuera ya frenan en el servidor.

Las tres estaban ya en la tabla de la review; lo que añade esta página es **por qué** importan y
en qué orden. La #8 va primera porque es la única marcada en rojo.

## Cómo se mantiene

Esta página **no se actualiza sola y no la vigila ningún test**. La regla es la de la casa
(AGENTS §6 bis): si un cambio toca autenticación, permisos, una Edge Function o algo que viaje a
la nube, se revisa la fila que le toque **en el mismo commit**. Un modelo de amenazas que miente
es peor que no tenerlo, porque da tranquilidad falsa.
