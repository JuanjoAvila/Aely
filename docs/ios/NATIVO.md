# iOS nativo (Capacitor): estado

## Qué hay
- `ios/`: proyecto Xcode de Capacitor 6 con CocoaPods (`ios/App/App.xcworkspace`, esquema `App`).
  Lo generó `@capacitor/cli` 6.2.1. La CLI del repo es la 8 (plantilla SPM de Capacitor 8), que no
  casa con `@capacitor/core` 6.2.4. Por eso los pasos de iOS usan
  `npx -y -p @capacitor/cli@6.2.4 cap …`. Android sigue con su CLI y no cambia.
- `@capacitor/ios` 6.2.4, la misma versión que el core y el Android del lock; `tests/ios-nativa.test.mjs`
  corta si el `cap sync` del workflow o el de esta guía usan otra. Plugins iOS: `@capacitor/app`
  y @capgo/capacitor-updater. FuvyViewController registra MiCartera y AelyHaptics al cargar
  Capacitor. TradeRepublic sigue solo en Android. El OTA está desactivado en iOS.
- Lo que cambia en iOS de Capacitor 6.2.1 a 6.2.4 (los plugins y la configuración siguen igual):
  - [6.2.2](https://github.com/ionic-team/capacitor/releases/tag/6.2.2): el WebView ya no navega a las
    rutas internas del proxy HTTP, tampoco dentro de un marco.
  - [6.2.3](https://github.com/ionic-team/capacitor/releases/tag/6.2.3): nada en iOS, solo la CLI.
  - [6.2.4](https://github.com/ionic-team/capacitor/releases/tag/6.2.4): tampoco navega a las de ficheros
    locales, no sirve rutas con `..` y el proxy HTTP solo responde con `CapacitorHttp.enabled`. Aquí no
    está activado: la app llama al plugin `CapacitorHttp` directamente, que no pasa por ese proxy.
- Info.plist declara Fuvy, el motivo de Face ID en es/en/ca y micartera para el retorno del
  banco. El permiso de avisos locales se solicita tras entrar, con el primer aviso.
- El AppIcon es la ardilla, en tres PNG de 1024 dentro de `AppIcon.appiconset`: normal (sin alfa),
  oscuro (fondo transparente: el fondo lo pone el sistema) y tintado (escala de grises). iOS 15-17
  usa solo el normal. `tests/ios-nativa.test.mjs` vigila medidas, alfa y `Contents.json`.
- La pantalla de arranque nativa es fondo liso #0B140F, sin dibujo: la ardilla sale de un salto en la
  carga de la web (`#mc-load`) y, si ya estuviera aquí, se apagaría y volvería a entrar.
  `ios.backgroundColor` de `capacitor.config.json` pone el mismo color al WebView hasta que pinta la
  web. Con el tema claro se pasa de ese oscuro al claro: el nativo no conoce el tema de la app.
- `.github/workflows/ios-build.yml`: corre en `macos-26` (Xcode 26) con push a `ios/**` o a mano, sin
  ningún secret. Tres jobs, los tres sin firmar:
  - `ipa`: compila para dispositivo real (Release, arm64, iPhone + iPad) y sube
    `Aely-<versión>-sin-firmar.ipa` (30 días). Corta si el binario no es arm64, si falta el iPad
    o si el bundle web no lleva sellada la versión de `VERSION`.
  - `simulador`: compila para simulador, ejecuta el esquema ReceiptTests, abre la app en un iPad simulado y sube dos capturas
    (vertical y horizontal, 7 días) y `Aely-simulador.zip`.
  - `recorrido`: crea en el runner un target de pruebas de interfaz (`ios/UITests/`, que no está
    en el proyecto Xcode y por eso nunca entra en el .ipa), hace el alta sin cuenta, apunta un
    gasto y captura Inicio, Gastos, Plan, Cartera y Ajustes en un iPad (vertical y tumbado) y en un
    iPhone (vertical) (`aely-ios-capturas-recorrido`, 7 días). Sin datos sembrados por detrás. El log
    del paso lleva líneas `MEDIDA` con los marcos de la ventana, la WebView y la barra de abajo.
    Si falla, el .ipa sale igual.
- `.github/workflows/ios-anim-carga.yml` (solo rama `ios/anim-carga` o a mano): graba en vídeo el arranque en
  frío en un iPhone y un iPad simulados (vertical, tumbado, tema claro y «reducir movimiento») con
  `ios/UITests/arranque-video.py` y sube vídeos, arranque nativo y fotogramas (`fuvy-anim-carga-<caso>`, 14 días). `tiempos.json` cruza
  el vídeo con el reloj de la página: cuándo se ve de verdad y cuánto le lleva cada señal (rAF, primer pintado, salto). `*-resumen.json` apunta en `parones`
  cada vez que la página se queda parada más de 250 ms, con los procesos del Mac que gastaban CPU entonces: así se separa la app del runner ahogado.
  Se compila una vez y cada caso va en su máquina. A mano se eligen los casos (`casos`) y el commit de la
  app (`app`). El claro, `ipad-inicio` y los `pronto` siembran un estado inventado (abren en Inicio); los `pronto`
  retrasan el salto para que la cortina se vaya antes que la ardilla; el tumbado gira el simulador con `AelyGirar.swift`.
  No prueba fluidez a 120 Hz.

## Compilar (en un Mac o en el runner)
```
npm ci && npm run build && node scripts/build-www.mjs
npx -y -p @capacitor/cli@6.2.4 cap sync ios      # corre pod install
xcodebuild -workspace ios/App/App.xcworkspace -scheme App -configuration Debug \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" build
```
En Windows, `cap sync ios` se salta `pod install` (no hay CocoaPods). Es lo esperado.

## Instalarla en un dispositivo real
**Sin cuenta de pago (lo que hay hoy).** El `.ipa` del job `ipa` no lleva firma: se firma e
instala desde un PC con el Apple ID gratuito de quien lo instala. Esa firma caduca a los 7 días
y se renueva reinstalando el mismo `.ipa` encima (sin borrar la app, los datos se quedan). El
proyecto no declara ninguna capacidad (no hay fichero de entitlements), así que la firma gratuita
no le quita nada que hoy use; lo que una firma gratuita no admite y habría que tener en cuenta el
día que se quiera: notificaciones push, dominios asociados (enlaces universales), iCloud,
Sign in with Apple y Apple Pay/Wallet.

**Con cuenta de pago (no está hecho; se decide al publicar).** Cuenta de Apple Developer
(99 USD al año), certificado de distribución, App ID `com.micartera.app` y perfil de
aprovisionamiento. La firma iría en el CI con secrets y se subiría a TestFlight o App Store Connect.

## Comportamiento nativo y límites

- Los siete métodos de MiCartera se declaran en MiCarteraPlugin.swift. Las funciones nativas
  consultan Capacitor.getPlatform(). El detector visual mcIsIOS() incluye Safari en iPad.
  La presencia del puente no implica acceso a APK, lector, widget ni gesto de Android.
- El sistema admite Face ID, Touch ID o el código configurado. Compartir recibe PNG o JSON
  y elige el destino. El motor háptico se consulta por capacidad.
- LocalAlerts actualiza en serie los avisos de recibos al cambiar la cartera y al volver
  al primer plano. Se programan las próximas vísperas del mes en curso y del siguiente,
  hasta llenar las plazas libres de las 64 del sistema. Con la app cerrada solo se ejecutan
  los avisos ya programados. Los cambios hechos en otro dispositivo requieren sincronizar
  esta copia. El registro guarda el mes, el id y la hora prevista, sin saldos ni nombres.
- El delegado conserva en memoria el último aviso y la última vuelta del banco por separado.
  consumeGoto entrega uno cada vez y da prioridad al banco.
  gotoReady avisa de una llegada tardía, sin llevar datos bancarios en el evento.
- El esquema ReceiptTests ejecuta las mismas fuentes puras que App, sin anfitrión.
  Incluye el calendario, los destinos pendientes, la cola de exportaciones y las ondas de vibración.
  Ver docs/TESTING.md y el informe de integración para distinguir pruebas en Windows y Apple.
- El origen local es capacitor://localhost. CapacitorHttp está disponible. Las versiones
  se instalan con un binario nuevo.
- La letra (`zoom` en body): el WebKit de iOS 18.5 no multiplica `dvh` por el zoom, al revés que
  Chromium y el WebKit de escritorio. Lo que compense el zoom dividiendo un `dvh` sale mal en iOS;
  la altura de `.app` ya va en % allí (`src/shell.html`, bloque `@supports (-webkit-touch-callout)`).
  Pendiente: las hojas con `calc(NNdvh / var(--zoom))` salen en iOS un 8 % más altas con la letra
  Normal (tope, no alto fijo); no se ha comprobado si alguna llega a tocar la barra de estado.
