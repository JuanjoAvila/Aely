# iOS nativo (Capacitor): estado

## Qué hay
- `ios/`: proyecto Xcode de Capacitor 6 con CocoaPods (`ios/App/App.xcworkspace`, esquema `App`).
  Lo generó `@capacitor/cli` 6.2.1. La CLI del repo es la 8 (plantilla SPM de Capacitor 8), que no
  casa con `@capacitor/core` 6.2.1. Por eso los pasos de iOS usan
  `npx -y -p @capacitor/cli@6.2.1 cap …`. Android sigue con su CLI y no cambia.
- `@capacitor/ios` 6.2.1, la misma versión que el core del lock. Plugins iOS: `@capacitor/app`
  y @capgo/capacitor-updater. FuvyViewController registra MiCartera y AelyHaptics al cargar
  Capacitor. TradeRepublic sigue solo en Android. El OTA está desactivado en iOS.
- Info.plist declara Fuvy, el motivo de Face ID en es/en/ca y micartera para el retorno del
  banco. El permiso de avisos locales se solicita tras entrar, con el primer aviso.
- El AppIcon de 1024 sale de `public/icon-512.png`: se escala y se aplana sobre su fondo, porque iOS no admite alfa.
- `.github/workflows/ios-build.yml`: corre en `macos-26` (Xcode 26) con push a `ios/**` o a mano, sin
  ningún secret. Tres jobs, los tres sin firmar:
  - `ipa`: compila para dispositivo real (Release, arm64, iPhone + iPad) y sube
    `Aely-<versión>-sin-firmar.ipa` (30 días). Corta si el binario no es arm64, si falta el iPad
    o si el bundle web no lleva sellada la versión de `VERSION`.
    El mismo job corta si dentro aparece algo de la prueba de 120 Hz (`ios/Prueba120/comprobar-ipa.sh`).
    Solo en la rama `ios/prueba-120` saca además `Fuvy-PRUEBA-120-<versión>-sin-firmar.ipa` (artefacto
    `fuvy-prueba-120-ipa`, 7 días), compilado con la condición `FUVY_PRUEBA`: se puede inspeccionar por
    cable y quita el límite de 60 de WebKit con una preferencia privada. **No es publicable.** De fábrica
    el límite sigue puesto; se cambia en Ajustes del sistema > Fuvy y cuenta al reabrir la app. Lleva el
    mismo identificador que la normal, así que se instala encima. Código: `Prueba120.swift`.
    `ios-prueba120.yml` (solo esa rama) la arranca en un iPad simulado y comprueba que el límite se
    apaga y se vuelve a poner; no mide los 120, porque el simulador va a 60.
  - `simulador`: compila para simulador, ejecuta el esquema ReceiptTests, abre la app en un iPad simulado y sube dos capturas
    (vertical y horizontal, 7 días) y `Aely-simulador.zip`.
  - `recorrido`: crea en el runner un target de pruebas de interfaz (`ios/UITests/`, que no está
    en el proyecto Xcode y por eso nunca entra en el .ipa), hace el alta sin cuenta, apunta un
    gasto y captura Inicio, Gastos, Plan, Cartera y Ajustes en un iPad (vertical y tumbado) y en un
    iPhone (vertical) (`aely-ios-capturas-recorrido`, 7 días). Sin datos sembrados por detrás. El log
    del paso lleva líneas `MEDIDA` con los marcos de la ventana, la WebView y la barra de abajo.
    Si falla, el .ipa sale igual.

## Compilar (en un Mac o en el runner)
```
npm ci && npm run build && node scripts/build-www.mjs
npx -y -p @capacitor/cli@6.2.1 cap sync ios      # corre pod install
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
