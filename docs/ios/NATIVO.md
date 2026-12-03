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
- `.github/workflows/ios-build.yml`: corre en `macos-15` con push a `ios/**` o a mano. Compila
  para simulador sin firmar y sube `Aely-simulador.zip` (7 días). No usa ningún secret.

## Compilar (en un Mac o en el runner)
```
npm ci && npm run build && node scripts/build-www.mjs
npx -y -p @capacitor/cli@6.2.1 cap sync ios      # corre pod install
xcodebuild -workspace ios/App/App.xcworkspace -scheme App -configuration Debug \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" build
```
En Windows, `cap sync ios` se salta `pod install` (no hay CocoaPods). Es lo esperado.

## Qué falta para un iPhone real (decide Juanjo; no está hecho)
Hace falta una cuenta de Apple Developer de pago (99 USD al año), un certificado de distribución,
un App ID `com.micartera.app` y un perfil de aprovisionamiento. La firma va en el CI con secrets.
Después se sube a TestFlight o App Store Connect con revisión de Apple. Nada de esto está en el repo.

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
