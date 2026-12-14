# iOS nativo (Capacitor): estado

## Qué hay
- `ios/`: proyecto Xcode de Capacitor 6 con CocoaPods (`ios/App/App.xcworkspace`, esquema `App`).
  Lo generó `@capacitor/cli` 6.2.1. La CLI del repo es la 8 (plantilla SPM de Capacitor 8), que no
  casa con `@capacitor/core` 6.2.1. Por eso los pasos de iOS usan
  `npx -y -p @capacitor/cli@6.2.1 cap …`. Android sigue con su CLI y no cambia.
- `@capacitor/ios` 6.2.1, la misma versión que el core del lock. Plugins iOS: `@capacitor/app`
  y `@capgo/capacitor-updater`. Los propios (MiCartera, TradeRepublic, AelyHaptics) son solo Java:
  en iOS no existen.
- `Info.plist`: nombre «Aely», solo vertical en iPhone y ningún permiso de uso. El AppIcon de
  1024 sale de `public/icon-512.png`: se escala y se aplana sobre su fondo, porque iOS no admite alfa.
- `.github/workflows/ios-build.yml`: corre en `macos-26` (Xcode 26) con push a `ios/**` o a mano, sin
  ningún secret. Tres jobs, los tres sin firmar:
  - `ipa`: compila para dispositivo real (Release, arm64, iPhone + iPad) y sube
    `Aely-<versión>-sin-firmar.ipa` (30 días). Corta si el binario no es arm64, si falta el iPad
    o si el bundle web no lleva sellada la versión de `VERSION`.
  - `simulador`: compila para simulador, abre la app en un iPad simulado y sube dos capturas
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

## Riesgos en JS (sin arreglar; en iOS `isNativePlatform()` es true)
Los plugins propios se leen con `&&` y dan null en iOS. No rompen, pero esa función no estará:
- MiCartera: `src/modules/00-core.js:5704`, `src/modules/12-boot.js:138`, `:310`, `:369`, `:516`
  (OTA keyId, canal, avisos de APK).
- TradeRepublic: `src/modules/06-sync-brokers.js:369`, `:474`. TR por APK no existe en iOS.
- AelyHaptics: `src/modules/02-ui-shared.js:958`, `:975`, `src/modules/04-tab-gastos.js:3323`.
Código que trata «nativo» como «Android»:
- `src/modules/00-core.js:2418`, `:2467`, `:2487` mandan `platform:'android'`, y `:294` manda
  Sentry `environment:"android"`.
- `src/modules/00-core.js:2238`: vuelta del banco por `micartera://`. iOS no tiene registrado
  ese esquema (`CFBundleURLTypes`), así que la vuelta no llegaría a la app.
- `src/modules/12-boot.js:10`/`:15` (`_mcNative`), `:315` y `:498`: avisos de «actualiza el APK».
- `src/modules/10-app-components.js:3221`, `src/modules/11-app-main.js:1926`: los textos del canal
  beta dicen «app Android».
- `src/modules/00-core.js:3524` y `06-sync-brokers.js:14`, `12-boot.js:59` (CapacitorHttp): existe en iOS.
- `capacitor.config.json` solo fija `androidScheme`. En iOS el origen es `capacitor://localhost`:
  hay que revisar CORS de Supabase y de los bancos.
- OTA en iOS: sin el plugin MiCartera no hay `otaKeyId`, así que `mcOtaOpts` baja el zip de Pages
  SIN comprobar firma (solo checksum del propio manifiesto). Y baja solo al arrancar: si el bundle
  publicado es más nuevo que el del .ipa, sale «Nueva versión» y tocarla cambia la app al bundle
  publicado, que puede no llevar los arreglos de iOS (visto el 4/12/2026: .ipa 4.26.274, Pages 4.26.279).
- La letra (`zoom` en body): el WebKit de iOS 18.5 no multiplica `dvh` por el zoom, al revés que
  Chromium y el WebKit de escritorio. Lo que compense el zoom dividiendo un `dvh` sale mal en iOS;
  la altura de `.app` ya va en % allí (`src/shell.html`, bloque `@supports (-webkit-touch-callout)`).
  Pendiente: las hojas con `calc(NNdvh / var(--zoom))` salen en iOS un 8 % más altas con la letra
  Normal (tope, no alto fijo); no se ha comprobado si alguna llega a tocar la barra de estado.
