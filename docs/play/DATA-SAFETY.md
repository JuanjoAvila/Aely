# Borrador del formulario «Seguridad de los datos» de Google Play

Borrador para rellenar en Play Console (variante `play`, `gradlew bundlePlay`). Sale de
`public/privacy.html` (9 dic 2026) **contrastado con el código** de `beta` a 12/12/2026. Lo que no
se puede afirmar hoy va como **PENDIENTE** con su motivo: en Play un dato mal declarado es motivo
de retirada, así que ante la duda se declara de más, no de menos.

## Preguntas generales

| Pregunta | Respuesta | Por qué |
|---|---|---|
| ¿Recoge o comparte datos de usuario? | Sí | Cuenta, cartera y gastos en Supabase al iniciar sesión. |
| ¿Datos cifrados en tránsito? | Sí | Todo va por HTTPS (Supabase, GitHub Pages, APIs de bancos/brókers). |
| ¿El usuario puede pedir que se borren? | Sí | Ajustes → Tu cuenta → Borrar mi cuenta (Edge Function `delete-account`) y vía web sin la app (enlace de `privacy.html`). |
| ¿Sigue la política de familias? | No aplica | No va dirigida a menores. |
| ¿Revisión de seguridad independiente (MASA)? | No | No se ha hecho. |
| URL de política | `https://juanjoavila.github.io/Aely/privacy.html` | PENDIENTE: URL final y dominio propio (nombre comercial por cerrar). |

## Datos, uno por uno

Columnas: **R** = recogido (sale del móvil a nuestro servidor), **C** = compartido con un tercero
en el sentido de Play (no cuenta el encargado que trata por cuenta nuestra ni lo que el usuario
pide expresamente), **Opc.** = el usuario puede usar la app sin darlo.

| Tipo en Play | Qué es en Aely | R | C | Fin | Opc. | Borrable | Fuente en código |
|---|---|---|---|---|---|---|---|
| Info personal → Correo | Correo de la cuenta | Sí | No | Gestión de cuenta | Sí (la app funciona sin sesión, solo local) | Sí | `00-core.js` `signUpPassword`, `signInWithOtp` |
| Info financiera → Info de pagos / Otra info financiera | Cartera: cuentas, saldos, inversiones, deudas, presupuesto | Sí | No | Funcionalidad de la app | Sí (solo local sin sesión) | Sí | `00-core.js` `pullState`/push |
| Info financiera → Historial de compras / Otra | Gastos: importe, comercio, categoría, fecha (`expenses`) | Sí | No | Funcionalidad | Sí | Sí | tabla `expenses` |
| Info financiera → Otra | Enlace Open Banking: estado y tokens cifrados; saldos y movimientos leídos | Sí | Sí, a petición del usuario (Enable Banking) | Funcionalidad | Sí (solo si conecta un banco) | Sí (desconectar o borrar cuenta) | `supabase/functions/bank-*` |
| Info financiera → Otra | Brókers (MyInvestor, Interactive Brokers, Kraken): accesos cifrados, posiciones, saldos | Sí | Sí, a petición del usuario | Funcionalidad | Sí | Sí | `broker-*`, `myinvestor-*` |
| Info financiera → Otra | Trade Republic: el MÓVIL habla directo con TR (teléfono + PIN al iniciar sesión, cookies de sesión en la WebView) | No a nuestro servidor (PENDIENTE confirmar si posiciones/saldos se suben luego con la cartera: entonces es «Recogido» como la cartera) | Sí, a petición del usuario | Funcionalidad | Sí | Sí (cerrar sesión TR) | `TradeRepublicPlugin.java`, `TrKeepaliveWorker.java`. PENDIENTE: `privacy.html` no menciona Trade Republic como conexión; hay que añadirlo antes de enviar el formulario. |
| Mensajes → Otros mensajes en la app | Notificaciones de pago de Trade Republic y Google Wallet (título, texto, hora) | Sí | No | Funcionalidad (apuntar el gasto solo) | Sí (permiso de Android) | Sí | `BIND_NOTIFICATION_LISTENER_SERVICE`, Edge Function `ingest`. PENDIENTE: Play exige formulario aparte de permisos sensibles para el lector de notificaciones; decidir si la variante `play` lo conserva. |
| Actividad en apps → Interacciones | Qué pantallas se usan (una vez por sesión) | Sí | No | Analítica | Sí (interruptor «Enviar diagnóstico y uso») | Sí (12 meses / al borrar cuenta) | `logEvent` → `app_events` |
| Info y rendimiento de apps → Registros de fallos | Errores limpiados antes de salir | Sí | No | Analítica / diagnóstico | Sí (mismo interruptor) | Sí | `logEvent('error',…)` |
| Info y rendimiento de apps → Diagnóstico | Tiempo de sincronizaciones, versión, plataforma | Sí | No | Analítica | Sí | Sí | `app_events` |
| Mensajes / texto → Otro contenido del usuario | Pregunta escrita en «ayuda avanzada» (OpenAI) | Sí (solo con consentimiento) | Sí (OpenAI, encargado) | Funcionalidad | Sí | PENDIENTE: OpenAI la guarda hasta 30 días; nosotros no | Edge Function `help-assistant` |
| Otro contenido del usuario | Nombre del comercio para sugerir categoría (OpenAI) | No hoy | — | — | — | — | `categorize`: la app no lo usa hoy (política lo dice). Si se activa, declararlo antes. |
| Identificadores de dispositivo | ID de publicidad / otros | No | No | — | — | — | Sin permiso `AD_ID`, sin SDK de publicidad. |
| Ubicación, contactos, fotos, audio, salud, calendario | — | No | No | — | — | — | Sin permisos ni APIs (grep en `src/` y manifiesto). |
| Biometría | Huella para abrir la app | No (`BiometricPrompt` decide en el móvil, no sale nada) | No | — | — | — | `USE_BIOMETRIC` |
| Archivos | CSV de extractos | No (se procesan en el móvil, AGENTS.md §9) | No | — | — | — | importadores en `src/modules` |
| IP (la ve GitHub al servir la web/OTA, Frankfurter al pedir tipos de cambio) | — | PENDIENTE | PENDIENTE | — | — | — | Play no suele pedir declarar la IP que ve un CDN; confirmarlo con la asesoría. |

## Lo que queda PENDIENTE antes de enviar el formulario

1. **Trade Republic** no aparece en `privacy.html`: añadirlo (es una conexión con credenciales).
2. **Lector de notificaciones** en la variante `play`: formulario de permisos sensibles o quitarlo de esa variante.
3. **Huecos legales que ya marca la política** (`[PENDIENTE ASESORIA]`): base jurídica del diagnóstico, papel de cada proveedor y transferencias fuera de la UE, datos del responsable.
4. **URL definitiva** de la política (cambia con el nombre comercial y el dominio).
5. **Sentry** (`SENTRY_DSN`) y **Turnstile** (`TURNSTILE_SITE_KEY:""`) están apagados hoy; si se activan, cambian «Registros de fallos → compartido» y la IP/identificadores: revisar este borrador en el mismo commit.
