# Aely en iPhone: plan (03/12/2026)

Qué tiene Android, qué funciona tal cual en iPhone, qué hay que adaptar y qué es imposible.
Evidencia: `fichero:línea` sobre `main` (4.26.274). JS = `src/modules/`, Java = `android/app/src/main/java/com/micartera/app/`.

## 1. Hechos de partida (comprobados)
- Sin Mac, sin iPhone y sin cuenta de Apple Developer. Compilar iOS solo cabe en un runner macOS de GitHub Actions (gratis: repo público).
- La web publicada (`https://juanjoavila.github.io/Aely/`) ya se puede instalar en un iPhone desde Safari, sin Apple de por medio.
- Toda la interfaz es la misma web en Android y en iPhone: las pantallas no se reescriben. Lo que cambia es lo NATIVO (tabla 3).
- Repartir una app nativa (TestFlight) exige la cuenta de Apple de pago: decisión de Juanjo, no tomada.

## 2. Dos caminos, en este orden
| Camino | Qué es | Qué necesita | Para quién |
|---|---|---|---|
| A. PWA | La web instalada desde Safari («Añadir a pantalla de inicio») | Nada de Apple | Base de pruebas YA (su madre) |
| B. Nativa | Capacitor iOS (`ios/`), mismo bundle web dentro de una WKWebView | Cuenta Apple Developer, firma, TestFlight | Cuando haga falta widget, Face ID nativo o avisos con la app cerrada |

## 3. Inventario: Android → iPhone
| Pieza | Android (evidencia) | iPhone PWA | iPhone nativa | Sustituto |
|---|---|---|---|---|
| Pantallas (Inicio, Gastos, Plan, Cartera, Apuntar, Perfil) | Web en WebView | IGUAL (se comprueba en WebKit, ver `PWA.md`) | IGUAL | — |
| Login y nube (Supabase) | Correo + contraseña (`10-app-components.js:145`) | IGUAL; los correos de confirmar o recuperar se abren en Safari, no en la app instalada | IGUAL | Entrar con código de 6 dígitos (pendiente) |
| Movimientos por notificaciones (TR, Google Wallet, 18 bancos) | `TrExpenseListener.java:40-79,136-152` → Edge `ingest` | IMPOSIBLE: iOS no deja leer avisos de otras apps | IMPOSIBLE | Open Banking `bank-sync` (ya trae los movimientos), cuenta compartida (lo detecta el Android y lo ve el iPhone), apuntar a mano, y Atajos de iOS → `ingest` (sin probar) |
| Lectura de bancos (Open Banking) | Edge `bank-*` (`00-core.js:2243-2262`) | IGUAL (vuelta por `?bank=`, `00-core.js:2236`) | ADAPTAR: esquema `micartera://` (`AndroidManifest.xml:36`) | — |
| MyInvestor | `CapacitorHttp` (`06-sync-brokers.js:11-18,193`) | IGUAL por Edge `myinvestor-connect`, con riesgo de captcha (`06:176-183`) | IGUAL | — |
| Trade Republic (saldo y posiciones) | WebView oculta (`TradeRepublicPlugin.java:44-57`) | IMPOSIBLE (`tr_web_only`, `06:671`) | ADAPTAR (WKWebView oculta, sin probar) | Movimientos de TR por Open Banking; saldo a mano |
| Widget | `MiCarteraWidget.java` | IMPOSIBLE | ADAPTAR (WidgetKit, Swift) | — |
| Avisos (recibos, presupuesto, gasto apuntado) | `Notif.java`, `AlertCheckWorker.java:20,84` | Solo con la app instalada y abierta; sin avisos de fondo | ADAPTAR (notis locales programadas) | — |
| Candado con huella | `MiCarteraPlugin.java:133-141` | IGUAL por WebAuthn (`00-core.js:5708-5741`), a probar en un iPhone real | ADAPTAR (Face ID) | — |
| Vibración | `AelyHapticsPlugin.java:25-40` | IMPOSIBLE (Safari no vibra) | ADAPTAR (Core Haptics) | Ninguno: es adorno |
| Guardar ficheros (exportar) | `FileSaver.java:59-79` | `<a download>` (`02-ui-shared.js:542`), a probar | ADAPTAR (hoja Compartir) | — |
| Actualizaciones | APK + OTA Capgo (`12-boot.js:166-437`), vigilante cada 15 min | IGUAL: service worker de la web (`public/sw.js`) | Capgo tiene iOS; revisar norma de App Store | — |
| Botón atrás | `backButton` (`11-app-main.js:2062`) | History API (`11:2054`); gesto de borde de Safari | No existe en iOS | — |

Ramas que hoy dan por hecho «nativo = Android» y habría que separar por plataforma antes de publicar la nativa: telemetría `platform:'android'` (`00-core.js:2418,2467,2487`), avisos de «actualizar APK» (`10-app-components.js:83,1828,2720`; `12-boot.js:517`), vuelta del banco (`00-core.js:2238-2243`). Detalle en `NATIVO.md`.

## 4. Cuentas compartidas (dos móviles, mismos datos)
Cómo es hoy (medido en código): dos móviles con la MISMA cuenta convergen solo en los gastos. El resto del estado (cuentas, deudas, fijos, inversiones, ajustes) gana ENTERO el móvil con el reloj más tardío (`11-app-main.js:920-922`) y no se relee al volver a primer plano (`11:1711`): uno puede pisar al otro sin aviso. «Hogar» (`13-hogar.js`, migración 0013) solo comparte una foto de solo lectura.

Diseño elegido: **la misma cuenta en los dos móviles** (lo que pidió Juanjo: «no tienen una cuenta privada»), arreglando la convergencia:
1. Fusión a tres vías del estado (base conocida, local, nube) por clave y por `id`, en una función pura con tests de dinero. Sin migración.
2. Releer el estado al volver a primer plano y cada 30-60 s con la app visible (solo se pide `updated_at`). Sin migración.
3. Opcional: Realtime de Supabase sobre `app_state` y `expenses` → migración `0032` (un `alter publication`). NO se aplica sin OK de Juanjo.
4. Entrar con código de 6 dígitos (para no depender de enlaces que abren Safari): requiere cambiar la plantilla de correo en el panel de Supabase (lo hace Juanjo).

Descartado por ahora: «cartera compartida» entre dos usuarios distintos (tablas `wallets`, RLS nueva, backfill de gastos): tamaño L-XL, riesgo de fuga entre personas y toca producción. Solo si quieren login y partes privadas por separado.

Datos actuales: no se migran ni se tocan. Sus padres usan un correo y una contraseña en los dos móviles.

## 5. Entregas y dónde está cada una
| Bloque | Rama | Hecho = |
|---|---|---|
| A. Este plan | `ios/pwa-safari` (`docs/ios/`) | Inventario con evidencia |
| B. PWA en iPhone | `ios/pwa-safari` | Humo WebKit verde a tamaño iPhone con capturas (`docs/ios/capturas/`), fallos de Safari arreglados con test, pasos para instalar (`docs/ios/PWA.md`) |
| C. Cuentas compartidas | `ios/cuentas-compartidas` | Tests rojo→verde de fusión y de dos dispositivos; migraciones solo en fichero |
| D. Envoltorio nativo | `ios/nativo` | Run verde de `ios-build.yml` en macOS (simulador, sin firmar) |

Límite de las pruebas: WebKit de Playwright en Windows NO es Safari de iOS. No prueba el modo «pantalla de inicio», las zonas seguras reales, el teclado ni las notificaciones. Lo que solo se ve en un iPhone real queda en la lista de prueba de la madre de Juanjo.

## 6. Decisiones que son de Juanjo
1. Cuenta de Apple Developer (99 USD/año) para TestFlight: sin ella la nativa no sale del simulador.
2. Aplicar la migración `0032` (Realtime) en la base real.
3. Plantilla de correo con código de 6 dígitos en el panel de Supabase.
4. Publicar los cambios de `src/` (van por beta, como siempre, con el Coordinador Aely).
