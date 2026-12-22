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
| Actualizaciones | APK + OTA Capgo (`12-boot.js:166-437`), vigilante cada 15 min | IGUAL: service worker de la web (`public/sw.js`) | Sin OTA: cada versión es un binario nuevo. Capgo no entra en iOS (`ios.includePlugins`) | — |
| Botón atrás | `backButton` (`11-app-main.js:2243`) | History API (`02-ui-shared.js:2242`, `popstate`); gesto de borde de Safari | No existe en iOS | — |

Ramas que hoy dan por hecho «nativo = Android» y habría que separar por plataforma antes de publicar la nativa: telemetría `platform:'android'` (`00-core.js:2418,2467,2487`), avisos de «actualizar APK» (`10-app-components.js:83,1828,2720`; `12-boot.js:517`), vuelta del banco (`00-core.js:2238-2243`). Detalle en `NATIVO.md`.

## 4. Cuentas compartidas (dos correos, mismos datos)
Decisión de Juanjo (03/12/2026): **cada persona entra con SU correo** y las dos ven las mismas cuentas, sin parte privada (sustituye al diseño anterior de «la misma cuenta en los dos móviles», que sigue valiendo para dos móviles de un correo). Diseño, riesgos y límites: [`CARTERA-COMPARTIDA.md`](CARTERA-COMPARTIDA.md). Flujo de datos: `docs/ARQUITECTURA.md` (identidad `u` y dueño de datos `du`).

Estado a 05/12/2026 (en la rama `claude/ios-base-6c3b88`, sin publicar):
- **P1 migración** `0035_datos_compartidos.sql`: escrita, SIN aplicar (orden en `docs/SETUP-SUPABASE.md`: funciones antes, `EXPLAIN`, después la 0035).
- **P2/P3 cliente y app**: hechos (`mcDataUid`, cabecera `x-aely-datos`, puerta común, `datosPregunta`).
- **P4 pantalla**: hecha. Hoja Ajustes › Cuenta › Compartir cartera (`19-compartir-datos.js`), `e2e-ios/compartir-datos.spec.mjs` 8 pasan (iPhone y iPad). Sin verificar por otra IA ni probada «unirse con código bueno» ni «Quitar» (sin e2e).
- **P5 funciones**: en fuente, sin desplegar.
- **P6 e2e dos personas**: hecho. `e2e-ios/dos-correos.spec.mjs` verde en iPhone y iPad; destapó un fallo real (la invitada no adoptaba la cartera de X por desempaquetar con `u`) y se arregló con `du`; verificado por otra pasada en clon limpio (0 graves).
- **P7 docs**: hecha (este documento, ARQUITECTURA, SETUP-SUPABASE, CARTERA-COMPARTIDA §9-10, TESTING).
- **Falta**: aplicar la 0035 y desplegar funciones (Juanjo), limitaciones de CARTERA-COMPARTIDA §10 (quedan las colas de absorción de X al cerrar sesión y un PATCH de más por lectura; el ACK con `du` ya está arreglado), bump de versión, publicar por beta y probar en dos móviles.

Descartado: Realtime (no hay migración de publicación; convergencia por sondeo de 45 s).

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
2. Aplicar la migración `0035` (cartera compartida, no Realtime) en la base real, después de desplegar las funciones.
3. Plantilla de correo con código de 6 dígitos en el panel de Supabase.
4. Publicar los cambios de `src/` (van por beta, como siempre, con el Coordinador Aely).
