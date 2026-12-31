Preparación117/code55: por encima de beta54; apk.json estable52 conservado hasta que el coordinador publique asset firmado desde cabeza reconciliada exacta. La igualdad de metadata permanece vigilada y roja durante ese intervalo. Sin compilación local de este encargo; [circuito y evidencia](briefs/prod-completa-117.md).

Promoción3/10: fuente web aprobada86/49a preparada sobre main12884; APK estable32/code48 y workflow Supabase manual conservados. Java/TS son fuente, no entrega APK/Edge. CI/publicación pendiente; no inventar recibos nativos. [Acta](briefs/promocion-web-aprobadas-2026-10-03.md). Extras humanos pendientes en [inventario](briefs/inc-0310-extras-sincronizacion-asistente-gastos.md).

# App nativa Android (Capacitor) — reemplazo de MacroDroid

## Frecuencia durante el gesto y diagnóstico USB

`MainActivity` entrega el toque primero a la vista. A partir de API 31, `CadenciaGestos` solicita temporalmente la frecuencia más alta entre el modo actual y sus [alternativas sin corte](https://developer.android.com/reference/android/view/Display.Mode#getAlternativeRefreshRates()). Solo escribe [preferredRefreshRate](https://developer.android.com/reference/android/view/WindowManager.LayoutParams#preferredRefreshRate) si supera 60 Hz y la ventana no tenía preferencia. Conserva la resolución y el ID de modo. En API 35 o posterior añade la [categoría alta en la vista](https://developer.android.com/reference/android/view/View#setRequestedFrameRate(float)), [refuerzo al tocar](https://developer.android.com/reference/android/view/Window#setFrameRateBoostOnTouchEnabled(boolean)) y desactiva temporalmente el [equilibrio de consumo de la ventana](https://developer.android.com/reference/android/view/Window#setFrameRatePowerSavingsBalanced(boolean)). El sistema decide. Ninguna de estas llamadas garantiza 120 Hz.

Se renueva durante el arrastre y se revierte al pausar, destruir o pasar 600 ms desde el final. Si se pierde el evento final, caduca a los 1600 ms de la última renovación. No pide alta frecuencia con ahorro del sistema ni a partir del nivel térmico moderado. No se cambian ajustes del teléfono.

Desde API 26 se puede iniciar una medición de 24 s por el diagnóstico de la actividad. `MedidorGestos` guarda en RAM recuentos por segundo de [frames de ventana](https://developer.android.com/reference/android/view/FrameMetrics), entrada, actividad web y, desde API 36 cuando esté disponible, [clasificación de SurfaceFlinger](https://developer.android.com/reference/android/view/AttachedSurfaceControl#registerOnJankDataListener(java.util.concurrent.Executor,%20android.view.SurfaceControl.OnJankDataListener)). La ventana no muestra un contador que pueda alterar el resultado. No hay un plugin, permiso ni endpoint nuevo. La [guía USB](../tools/movil/README.md) separa las pasadas con y sin petición y el control sin bucles de diagnóstico. Las tres usan el mismo carrusel. Para reproducir la caída durante un desplazamiento vertical al estrenar la app sin cuenta, `mixto` añade en la variante de desarrollo una lista temporal al final de Gastos. Solo se crea durante esa medida y se quita al parar. Los contadores `X` e `Y` permiten distinguir en qué eje se observó el movimiento sin guardar posiciones. La opción `-Accion cruce` prueba esta misma lista con las cuatro combinaciones de petición de frecuencia y bucles de diagnóstico. Así se puede detectar si pedir pulsos para medir altera el resultado. La prueba dura dos minutos con descansos incluidos.

Objetivo: empaquetar la PWA como app Android y añadir un **servicio nativo** que lee la
notificación de gasto de Trade Republic y la manda a la Edge Function `ingest` — lo mismo que
hacía MacroDroid, pero dentro de nuestro proyecto.

La app **arranca del bundle web local** (rápido y offline). Tras el arranque, el bloque OTA
descarga `version.json` + `bundle.zip` desde GitHub Pages y avisa con notificación + botón
«Nueva versión · toca para actualizar». Cambios nativos (lector TR, permisos…) requieren APK
nuevo vía `apk.json` → `installApk`.

> ⚠️ El build del APK se hace en **tu PC** (Android Studio / Gradle). Ver secciones siguientes.
> **Alineación:** `versionName` en `android/app/build.gradle` = `VERSION` del repo; `versionCode` sube +1;
> tras publicar el release, actualiza `public/apk.json` al asset real (nunca a un tag vacío).
>
> ⚠ **Antes de `assembleRelease`:** en `android/local.properties` deja `MICARTERA_WEBDEBUG=0`
> (o borra la clave). Si está en `1`, **Gradle aborta** (salvo `MICARTERA_ALLOW_WEBDEBUG_RELEASE=1`
> para CDP a propósito). Incidente 2026-08-06: se coló en la 36; canónica limpia = APK **39 / 4.16.1**.
> Para publicar: **`npm run release:apk`** (ver [`docs/RELEASE.md`](RELEASE.md)). Comprueba
> `BuildConfig.java` → `WEB_DEBUG = false`. El tema de splash debe llevar
> `postSplashScreenTheme` → `AppTheme.NoActionBar` o tras el arranque puede quedar una franja
> nativa bajo la cámara.
>
> La barra fina de desplazamiento del borde se desactiva sobre la WebView de Capacitor en
> `MainActivity`, después de `super.onCreate()`. Es solo el indicador nativo: el scroll, la inercia
> y el rebote siguen activos. Un cambio aquí requiere APK nueva; una OTA no puede modificarlo.
>
> Desde APK 48, `MainActivity` registra bajo demanda `OnBackAnimationCallback` (API 34) para las
> pantallas hijas de Inversiones y Recibos. El plugin envía progreso/cancelación/invocación a la
> web y se desregistra al cerrar, destruir o recargar; fuera de esas pantallas, Capacitor conserva
> Atrás. Mientras una hija está abierta usa prioridad `OVERLAY`, por encima del callback general de
> AndroidX; al cerrarla se retira. `android:enableOnBackInvokedCallback="true"` y ese puente son
> nativos: requieren APK nueva.

---

## 1. Prerrequisitos (instalar una vez)

- **Node.js** 18+ (https://nodejs.org).
- **Android Studio** (https://developer.android.com/studio) — incluye el JDK y el Android SDK.
  - Al abrirlo, deja que instale el SDK por defecto y un emulador (o usa tu móvil con *Depuración USB* activada).
- Tu móvil con **Trade Republic** instalado (para probar de verdad).

## 2. Generar el proyecto Android

Desde la raíz del repo, en una terminal:

```bash
npm install
npx cap add android
npx cap sync android
```

Esto crea la carpeta `android/` (el proyecto nativo). Puedes commitearla luego si quieres versionarla.

## 3. Añadir el lector de notificaciones (código nativo)

### 3.1 El servicio

El lector ya está en el repo, en Java:
`android/app/src/main/java/com/micartera/app/TrExpenseListener.java`. Su esqueleto, en Kotlin:

```kotlin
package com.micartera.app

import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class TrExpenseListener : NotificationListenerService() {

    // La URL, con la clave de esta persona, la guarda la app al activar «Apuntar mis compras solas» (`setIngestUrl`).
    private fun ingestUrl(): String =
        getSharedPreferences("micartera_ingest", MODE_PRIVATE).getString("url", "") ?: ""

    // Paquete de Trade Republic (verifícalo: Ajustes de Android → Apps → Trade Republic → info).
    private val TR_PACKAGE = "de.traderepublic.app"

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        if (sbn.packageName != TR_PACKAGE) return
        val url = ingestUrl()
        if (url.isEmpty()) return   // sin activarlo en la app no se manda nada

        val extras = sbn.notification.extras
        val title = extras.getCharSequence("android.title")?.toString() ?: ""
        val text = extras.getCharSequence("android.text")?.toString() ?: ""

        // Solo notificaciones de gasto (que mencionen un importe). Ajusta si tu texto difiere.
        if (text.isEmpty()) return
        if (!text.contains("€") && !Regex("""\d+[.,]\d+""").containsMatchIn(text)) return

        Thread {
            try {
                val body = JSONObject()
                    .put("texto", text)
                    .put("titulo", title)
                    .put("fecha", System.currentTimeMillis().toString())
                    .toString()

                // El lector del repo saca la clave de la URL y la manda en la cabecera `x-ingest-token` (`splitIngest`).
                val conn = URL(url).openConnection() as HttpURLConnection
                conn.requestMethod = "POST"
                conn.setRequestProperty("Content-Type", "application/json")
                conn.connectTimeout = 15000
                conn.readTimeout = 15000
                conn.doOutput = true
                conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
                conn.responseCode   // dispara el envío
                conn.disconnect()
            } catch (e: Exception) {
                // En v1 simplemente se ignora; más adelante se puede añadir reintento/cola.
            }
        }.start()
    }
}
```

### 3.2 Registra el servicio en el Manifest

En `android/app/src/main/AndroidManifest.xml`, dentro de `<application> … </application>`, añade:

```xml
<service
    android:name=".TrExpenseListener"
    android:label="Fuvy · captura de gastos"
    android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE"
    android:exported="false">
    <intent-filter>
        <action android:name="android.service.notification.NotificationListenerService" />
    </intent-filter>
</service>
```

(El permiso de INTERNET ya viene por defecto en los proyectos de Capacitor.)

## 4. Compilar e instalar en tu móvil

```bash
npx cap open android
```

Se abre Android Studio. Conecta el móvil (con depuración USB) o arranca un emulador y pulsa **Run ▶**.
La app se instala y abre tu PWA en vivo.

## 5. Conceder el permiso de notificaciones (una vez)

En el móvil: **Ajustes → Aplicaciones → Acceso especial → Acceso a notificaciones** (el nombre varía por marca)
→ activa **Aely**. Sin esto, el servicio no puede leer la notificación de TR.

## 6. Probar

Haz una compra (o espera una notificación de gasto de TR). El servicio la captura y la manda a `ingest`.
Comprueba en Supabase → Table Editor → `expenses` que entró, y en la app pulsa Sincronizar (o reábrela,
que ahora auto-sincroniza).

Si no entra:
- Verifica el **paquete de TR** (`TR_PACKAGE`) — puede no ser `de.traderepublic.app`.
- Revisa que el **texto** de la notificación contiene el importe (ajusta el filtro del paso 3.1).
- Confirma que el permiso de *Acceso a notificaciones* está activado.
- Mira el panel de errores (`npm run errores`): si el gasto llegó al servidor y falló al guardarse,
  ahí sale. **Si no sale nada, es que no llegó** — y entonces solo hay dos culpables posibles.

### El lector sordo con el permiso concedido (2026-11-30)

Tercera forma de perder un gasto, vista en un OnePlus 13 con ColorOS: la capa del fabricante mata
el `NotificationListenerService` y Android no siempre lo vuelve a enlazar. El permiso sigue dado,
Ajustes de Aely dice «Activo» y no llega nada hasta reiniciar el móvil.

Desde la APK siguiente a la 65:
- `TrExpenseListener.onListenerDisconnected()` pide `requestRebind` (API 24+; en 23 no existe).
- `MiCarteraPlugin.handleOnResume()` y `notifAccess()` piden el re-enlace si hay permiso y el
  servicio no está conectado (`TrExpenseListener.conectado`, estático: tras matar el proceso
  vuelve a `false`, cosa que unas prefs no harían porque no llega `onListenerDisconnected`).
- Prefs `micartera_trlistener`: `lastTr` (última noti de TR, sea gasto o no), `lastOn` y `lastOff`
  (última conexión y desconexión), en ms. `notifAccess()` las devuelve como `lastTrNotifAt`,
  `lastConnectedAt` y `lastDisconnectedAt`, junto con `connected` y `health:true`.
- La web (`trNotisSordo` en `02-ui-shared.js`) pinta en Gastos «No estoy recibiendo tus
  notificaciones de Trade Republic» solo con pruebas: 2+ compras de TR traídas por el banco sin
  aviso gemelo, o 5 días sin avisos en quien los recibía casi a diario. Con una APK sin `health`
  no avisa. El botón abre Acceso a notificaciones; si sigue sordo, quitar la optimización de
  batería de Aely en ColorOS.

### Las dos formas de perder un gasto sin dejar rastro (2026-08-06)

Cuestan de diagnosticar porque no dejan ni fila, ni aviso, ni error en el panel. Las dos están
arregladas, pero conviene saberlas porque el síntoma es el mismo: «este gasto no me ha entrado».

1. **El comercio se comía la clasificación.** `ingest` tira las notis de ruido de TR (intereses,
   round-up, 3DS…) buscando palabras clave, y las buscaba en el texto ENTERO. Como el nombre del
   comercio va en ese texto, un **«BAR STOP»** picaba en `stop` y se descartaba como ruido; igual
   «EL LÍMITE» (`limit`), «BAR EL DEPÓSITO» (`deposito`) o «CÓDIGO BCN» (`codigo`). Un gasto
   recurrente en un sitio así **no entra nunca**. Ahora el ruido solo se busca en la frase, no en
   el nombre del comercio (`clasificar()` en `_shared/ingest_logic.ts`).
2. **El envío se perdía y nadie lo reintentaba.** El POST a `ingest` iba dentro de un
   `catch (Exception ignored)`: sin cobertura —dentro de un centro comercial, por ejemplo— el
   gasto moría ahí. Ahora lo que falla por red, timeout, 5xx o 429 se guarda en una cola local
   (`micartera_ingest_cola`, una semana de margen) y se reintenta con la siguiente notificación y
   al reconectar el lector. Un 4xx de verdad (token inválido) no se reintenta: no se arregla solo.

Y un tercero que sí deja error en el panel: el nombre del comercio llega del datáfono y a veces
trae **basura de codificación** (una compra real salió como `10638 CORNELLAÂ▯ SPLAU SC`). Si lo
que cuela es un NUL, **Postgres rechaza el INSERT entero**. `limpiarTexto()` los quita antes de
guardar.

La identidad v1 del lector se forma con origen, paquete, clave Android y `postTime`, y viaja a
`ingest`. Si la clave falta se conserva paquete/id/tag; si `postTime<=0` se conserva el reloj actual,
por lo que ese caso no promete identidad estable entre reentregas con relojes distintos.

Desde la APK 62 (4.26.185, 26/10/2026) el lector sustituye la firma local de título/texto por
`NativeEventDebounce`: cada evento guarda su instante en `micartera_ingest_dedupe` durante
180 segundos. Dos compras con el mismo texto y distintas identidades se admiten; A/B/A conserva
ambas marcas y una reentrega no renueva la ventana. A los 180000 ms se vuelve a admitir.
La lectura/poda/consulta/escritura y `apply` comparten un monitor estático entre listeners del
mismo proceso; `apply` mantiene su semántica de memoria inmediata y disco asíncrono, sin garantía
nueva entre procesos o ante caída. Se ignoran `sig`/`ts` antiguos y se conservan las preferencias
ajenas. Reloj que retrocede o identidad vacía: fail-open, para no perder una compra real.

Integrada en la beta 4.26.185 (APK 62, por subir con `release:apk`); falta la aceptación móvil. La OTA no cambia
Java. **No es todavía «dos compras iguales entran las dos»**: con `INGEST_NATIVE_TWINS` apagado el
ingest sigue fundiendo por contenido (±2 h), y antes de encenderlo hay que comprobar en un móvil real
si TR y Wallet actualizan la notificación de una compra (la v1 lleva `postTime`, que una
actualización cambia). Para la entrega de la identidad v1 se conserva el requisito de aplicar la migración 0025 y
desplegar la Edge `ingest` antes de su APK; este cambio de filtro local conserva ese contrato.

APK 62 (4.26.185): pasado el límite (`spent > budget`) el widget oculta `w_afford` («✅ Puedes gastar X»)
y enseña `w_bar_over`, una segunda barra llena en el coral del widget (`RemoteViews.setColorStateList`
no existe por debajo de Android 12 y `minSdk` es 23); `w_sub` ya dice «… € de más 🚨». Cambio solo
nativo: sin APK no llega.

FIN-05 añade arbitraje de los dos escritores del widget en Java. Cada POST reserva un ticket;
`ingest` devuelve el mes, el instante de lectura y la contribución del evento. Un snapshot de
la app acompaña su snapshot con los IDs vistos y las lápidas; el nativo reaplica los eventos
que aún no han llegado al pull y retira los ya cubiertos o borrados. Una respuesta pendiente
añade su contribución sin imponer un total antiguo. El saldo de TR
resta cada evento confirmado una vez, incluso si es una inversión que no gasta presupuesto.
La liquidez segura distingue lo ya planificado de la caída real del saldo. Este contrato requiere **APK
nueva**: una OTA no cambia `MiCarteraWidget` ni `TrExpenseListener`. Si falla la lectura mensual,
el gasto queda guardado pero el widget conserva el último dato conocido hasta el siguiente pull.

## 7. Distribuir (para que la usen otros)

- En Android Studio: **Build → Generate Signed Bundle / APK** → crea un keystore (guárdalo bien) → genera el APK firmado.
- Lo compartes para instalar (sideload) o lo subes a Google Play. *(Ojo: Play Store es estricto con los
  servicios de acceso a notificaciones; hay que justificar el uso. Para sideload entre familia/amigos no aplica.)*

---

## 8. Sincronización con Trade Republic (botón «Conectar Trade Republic · BETA»)

La pestaña **Inversiones** ya tiene la tarjeta y toda la UI (login → código 2FA → previsualización →
re-anclaje por ISIN). Lo que **falta es la parte nativa**: la web no puede hacer el login de TR porque
está detrás de **AWS WAF**, que exige una cabecera `X-aws-waf-token` que solo se consigue ejecutando la
página de login en **un navegador de verdad**. La WebView del APK **es** un navegador de verdad, así que
aquí sí se puede.

### 8.1 El contrato que la web espera

La tarjeta busca un puente en `window.MiCarteraTR` **o** el plugin de Capacitor
`window.Capacitor.Plugins.TradeRepublic`. Implementa cualquiera de los dos con estos métodos (todos
devuelven `Promise`):

```ts
status()                        // -> { connected: boolean }
login({ phone, pin })           // -> { ok: boolean, processId?: string, error?: string }   (dispara el 2FA)
verify({ processId, code })     // -> { ok: boolean, error?: string }   (guarda la sesión EN EL DISPOSITIVO)
sync()                          // -> { ok: boolean, positions: Position[], cash?: number, error?: string }
logout()                        // -> { ok: boolean }

type Position = { isin: string; name: string; shares: number; value: number; cost?: number };
// value y cost en EUR (TR liquida en €). La web convierte a $ las posiciones marcadas como USD.
```

La web hace el resto: mapea cada `Position` a tu inversión por ISIN (con respaldo por nombre) y re-ancla
participaciones, valor y coste. No necesita nada más.

### 8.2 Lo que hace la parte nativa (flujo real de TR)

1. **Token WAF:** carga `https://app.traderepublic.com` en una WebView oculta (o resuelve el challenge de
   AWS WAF) para obtener `X-aws-waf-token`. Sin esto, `login` devuelve **403**.
2. **login:** `POST https://api.traderepublic.com/api/v1/auth/web/login` con
   `{ phoneNumber, pin }` y el header del WAF → devuelve `{ processId, countdownInSeconds }` y **dispara el
   2FA** (código de 4 dígitos que llega como **push a la app de TR**; SMS es el respaldo).
   **TR está retirando este v1 cuenta a cuenta** (426/405, y aquí un 400 el 31/10/2026; hipótesis hasta un login real). Desde la APK 63 (4.26.196): si v1 responde
   400/404/405/410/426, el puente prueba `POST /api/v2/auth/web/login` con las cabeceras de la web de TR
   (`X-TR-Device-Info`, `X-TR-App-Version`, `X-TR-Platform`; sin ellas, 400). La versión y la plataforma
   las manda la web (`TR_V2_CLIENT` en `06-sync-brokers.js`) para poder corregirlas por OTA si TR da 426.
   v2 no manda código: devuelve `{ processId }` y `GET …/v2/auth/web/login/processes/{processId}` dice
   `requiredAction` — aprobar en la app de TR (`flow:"push"`) o código de autenticador
   (`flow:"authenticator"`). Antes de cada login se caducan `tr_session`/`tr_refresh` del jar (las
   restauradas no tienen caducidad y viajaban muertas).
3. **verify:** `POST .../api/v1/auth/web/login/{processId}/{code}` → en la respuesta vienen las cookies
   `tr_session` / `tr_refresh`. **Guárdalas cifradas en el dispositivo** (EncryptedSharedPreferences /
   Keystore), nunca en la nube. En v2, `verify({processId, api:"v2", flow})` sondea el proceso cada 2 s
   hasta 75 s (con `authenticator`, antes manda el código a `…/authenticator-verification`) y devuelve
   `pending:true` si aún no se ha aprobado. Los fallos traen `diag` aparte (API, HTTP, `errorCode` de TR,
   nombres de cookie y estado del restore), nunca pegado al texto de `error`.
4. **sync:** abre el WebSocket `wss://api.traderepublic.com/` → `connect 31 {locale,platformId:"webtrading",…}`
   con la cookie de sesión → `sub {id} {"type":"compactPortfolio"}` (y `cash` para el efectivo) → junta la
   foto de posiciones, ciérralo y devuélvelas mapeadas al shape `Position`.
5. **logout:** borra las cookies guardadas.

> ⚠️ Es una vía **NO oficial** (misma que usa la web de TR). Va contra sus Términos, puede pedir el 2FA
> cada cierto tiempo y podría romperse si TR cambia el login. Es opt-in «beta» y avisa de ello en la UI.
> Referencias del flujo: proyectos `pytr` y conectores similares (ojo: han sufrido justo el bloqueo del WAF).

---

## Varias personas: cada una apunta en su cuenta

Cada persona activa **Ajustes → Notificaciones → Apuntar mis compras solas** con su cuenta. La app crea
su clave en `ingest_tokens` y le pasa la URL al lector (`setIngestUrl`), que la manda en la cabecera
`x-ingest-token`. `ingest` mira de quién es la clave y apunta el gasto en su cuenta o, si es miembro de
una cartera compartida, en la del titular.

`ingest` va con `verify_jwt = false` porque el lector trabaja con la app cerrada y no tiene sesión.
Cómo se cambia la clave: [SETUP-INGEST-TOKEN.md](SETUP-INGEST-TOKEN.md).

### Banco del widget (4.26.50)

Ajustes → Banco del widget elige `settings.widgetBank` (entidad bancaria), sin modificar roles ni `expenseBanks`. El envío existente usa el saldo agregado y liquidez mínima de ese banco; si ya no existe, vuelve a la cuenta diaria. No cambia Java ni requiere otra APK sobre 4.26.49/code 50. Con varias cuentas del mismo banco, el selector muestra una opción y suma las cuentas del estado principal, como el cálculo bancario actual.

### Recuperación del registro del widget (4.26.55, APK51)

El registro nativo se escribe sin salto final y tolera indentación XML al releerse. La foto de la app reevalúa un bloqueo previo, conserva eventos aún no confirmados y sus deltas; las entradas dañadas o contribuciones desconocidas no se descartan. Actualizar el APK es obligatorio: la OTA4.26.54.1 corrige presupuesto pero no este parser Java. APK51 instalada en el móvil de pruebas; widget recuperado y Gastado/Disponible estables al reabrir; saldo entre fotos y pago real pendientes. No borrar preferencias para forzar una cifra.

Un registro heredado lleno o ilegible puede haber perdido una identidad. Ni su tamaño ni confirmar sólo los IDs retenidos acredita su integridad; mientras no haya una lectura nueva completa, se conserva «—».

La web nueva pide `beginWidgetRead` antes de leer gastos. El nativo espera a que terminen sus POST previos y devuelve `readGeneration` y `nativeCut`. La espera de la web tiene un límite de cuatro segundos: si vence, lee igualmente los gastos sin marca y conserva el aviso hasta otra lectura válida. Tras completar la lectura con la misma sesión comprobada antes y después, y mezclar el estado, la web añade ambos campos a `updateWidget`. Sin sesión válida o en cualquier modo de pruebas no se emite la marca. Una foto válida con esa marca sustituye el legado y limpia `identityLost`; no necesita reconstruir un ID antiguo perdido ni borrar datos de la app. La marca es de un solo uso: reenvíos, errores de lectura, alcances o periodos inválidos y cifras no finitas no limpian incertidumbre.

Los pagos que llegan después del corte se conservan durante la lectura y se reaplican con los métodos habituales. Si la foto ya contiene su ID o lápida, no se suman de nuevo. Un ingreso de 200 € o más que podría abrir otro ciclo mantiene el aviso de abrir la app, también si la foto cambia de Mes a Ciclo; Bizum y categorías neutras conservan su regla. Si llegan después de guardar la foto, la barrera nativa conserva su contribución exacta. El fin de cada POST, también con error, libera su ticket en `finally`; no se infiere un envío terminado a partir del reloj.
Un intento terminado con error no acredita el pago ni retira su cola: al reintentar recibe otro ticket posterior al corte. La foto no borra esa cola. Si el servidor ya guardó el pago pese al timeout, su ID en la foto evita sumarlo de nuevo.

Sin marca nueva, se conserva el contrato previo: conciliación por cobertura exacta y reserva de identidades cuando se llena el registro principal, sin inventar eventos perdidos. Antes de migrar un alcance se concilian ACK y lápidas, conservando los originales si la migración no cabe. Una foto de un periodo posterior retira las contribuciones conocidas del periodo cerrado con su saldo actual; los eventos incompatibles sin ventana siguen pidiendo cobertura.

Compatibilidad: la APK anterior ignora los dos campos nuevos. Con APK nueva y web anterior, abrir la app aún no recupera una identidad perdida: debe llegar también la web nueva. Con ambas actualizadas, abrir y terminar la lectura recupera la cifra; sin conexión o con lectura fallida permanece el aviso. No borrar preferencias para forzar dinero confirmado.

Mi ciclo neto y el mes natural «gasto − ingresos sin la nómina» (26/10/2026) forman parte del
contrato v2. La preferencia `settings.budgetCycle` llega a `dashboardBudgetStats`, compartido por
Inicio y el payload de `11-app-main.js`; no hay selector en el widget. En los dos el `spent` v2 es
`against` (lo que se compara con el límite), redondeado a céntimos al enviarse y a euros al
pintarse en nativo: el nativo dibuja «quedan / de más» como límite − `spent`. La etiqueta del mes
sigue diciendo «GASTO» (magnitud `gasto`) porque cambiarla necesita APK. En el mes, `widgetPeriod`
lleva `nominas`/`noNominas` y el alcance las incluye: ingest no conoce Plan ni el concepto. Ingest
acepta también el alcance de la web anterior (8 elementos, sin listas) y le devuelve su bruto.
**El alcance tiene SIEMPRE 8 elementos**: el nativo (desde la APK 54) descarta en mudo cualquier
otro al acreditar una lectura nueva (`MiCarteraWidget.saveApp`) y en el pago con la app cerrada.
Por eso las listas van en el hueco del ancla (índice 4, vacío en el mes), no de noveno elemento: la
4.26.185 las puso al final y el widget del dueño se quedó en la regla vieja aunque abriera la app.

**Pago con la app cerrada:** un servidor antiguo devuelve un total mensual que no acredita Mi ciclo. El listener conserva el importe en céntimos y su identidad cuando la fecha
pertenece a la ventana guardada de la app y ésta sigue vigente. La selección de bancos de
su scope decide qué cuenta: gasto bruto en Mes, contribución con signo en Mi ciclo; no se
copia el total mensual legacy. La reentrega no duplica y una respuesta v2 anterior no deshace
el pago incremental, incluso si había recibido un ticket posterior antes de esa confirmación.
La barrera cubre todas las peticiones ya en vuelo, como la foto completa de la app.
Fecha/categoría ausentes, céntimos inválidos, scope ilegible, periodo
caducado o un ingreso grande que podría abrir un ciclo nuevo siguen pidiendo una foto real.
El ACK de la app recupera esos pendientes. No se rebaja el contrato v2 ni se añade selector.
Si el servidor nuevo devuelve `widget:null`, no se interpreta como una respuesta legacy:
declara que faltan ancla o scope compatibles y mantiene la cobertura pendiente.

`ingest/widget.ts` prepara una respuesta `widget` v2 separada; `month` conserva su cálculo
legacy para APK antiguas. El servidor valida ancla, periodo, presupuesto, reservas y bancos
contra el scope de la app; devuelve null si no puede acreditarlo. La lectura v2 pagina con
conteo exacto e identidades únicas; una página corta, conteo ausente
o cambiante, fallo de consulta o pago no visible mantiene `widget:null`, sin confirmar cero.
El listener nuevo prefiere `widget` y admite también `month` del servidor antiguo.
El cálculo opcional del widget está aislado de los avisos de presupuesto: su fallo no retira `alert` ni `month`. Las pruebas Java y una compilación local no acreditan instalación, servidor activo ni aceptación móvil.

### Widget80 / APK52: preasset real, entrega final pendiente

Runtime821 sobre79, gradle52/versionName4.26.80; widgetContract2, cifra/periodo de Inicio en es/en/ca, scope exacto y unknownJournal hasta ACK/lápida. Prebuild26a verificado y asset beta602841368 descargado/cotejado; public/apk.json52 local apunta a URL real. Exige CI/build final del SHA con52 y reemplazo/cotejo binario antes de entregar. APK78 histórica no acredita80. No editar ingest ni instalar. [Plan](briefs/inc-2909-01-apk-beta-plan.md).

## Hápticos UX16 (APK 56 de beta, 4.26.141)

`AelyHapticsPlugin` se registra antes de `super.onCreate` y expone `edge()` y
`fill({durationMs})`. Usa el WebView existente, sin subclases ni cambios de layout.
`edge` y el fallback llaman a `performHapticFeedback` sin ignorar ajustes del sistema.
La composición LOW_TICK requiere API 33+, soporte de primitivas, permiso normal
VIBRATE y atributos USAGE_TOUCH; no se cambia min/compile/target SDK. La web sin
plugin o con movimiento reducido es silenciosa. [Contrato y límites](briefs/ux16-haptics.md).
Integrado en la beta 4.26.141 con `versionCode` 56 / `versionName` 4.26.141 (la tanda `vibracion-borde-y-mi-ciclo` exige esa APK). La APK de beta se compila con la receta de siempre y su asset aún no está publicado: `public/apk.json` sigue en la 55 hasta que exista. Aceptación física en el móvil pendiente.

**Ronda 4 (ajustador, rama `claude/vibra-ajustador`, necesita APK 59):** `edge({amplitude 1–255, durationMs 1–100})` y `fill({timings[], amplitudes[]})` con la onda calculada en la web (`mcCycleWave`, ≤120 tramos de ≤200 ms, ≤3 s; si no cuadra, la rampa de siempre). Sin parámetros se comporta como la APK 58; la respuesta lleva `tunable:true` para que el ajustador de Ajustes (solo beta) avise si la APK instalada es anterior. Los valores viven en `localStorage._mcHapticTune` del móvil.

**Ronda 5 (rama `claude/vibra-aj-r2`, necesita APK 60):** en el OnePlus 13 la fuerza no se notaba («en 1 no vibra nada, o en cualquier potencia vibra igual»). `HapticPlan.shape` traduce la fuerza (1–255) también en tiempo encendido: cada tramo se trocea en ranuras de 6 ms con un ciclo útil del 30 al 100 %, y la amplitud va de 60 a 255 si `hasAmplitudeControl()`; sin control, Android toca cualquier valor distinto de 0 como encendido y solo el troceo hace de fuerza. Se retiró la ruta de primitivas LOW_TICK. La respuesta añade `shaped`, `amplitudeControl` y `onMs`, y el ajustador dice qué motor tiene el móvil. El borde repite solo con recorrido nuevo del dedo (≥ 8 px), nunca con el dedo quieto.

**Ronda 6 (misma rama):** el `dumpsys vibrator_manager` de su OnePlus 13 enseña que con `usage: TOUCH` OxygenOS sustituye la onda por `OplusPrebakedSegment` (45 ms, fuerza 800/2400), y que `HARDWARE_FEEDBACK` sí la respeta. El plugin acepta `usage` (`touch` por defecto, `hardware`, `media`, `unknown`) con `VibrationAttributes` en API 33+ y `vibrate(effect)` sin atributos en API 26–32. El ajustador lo deja elegir con chips y también aparece en la APK `.debug` (`AelyHaptics.info().debug`) sin pasar al canal beta.

**Ronda 7 (rama `claude/vibra-r3`, solo web, sirve la APK 60):** el borde da UNA vibración por arrastre (otra solo tras soltar o volver atrás ≥ 12 px y empujar); el anillo de Mi ciclo son hasta cinco toques de 8 ms con la fuerza del ajustador (40 por defecto), repartidos por el trazo y con el uso elegido; cambiar de segmento (Plan y gasto/ingreso) da el tick de la gráfica (`mcTickHaptic`).

**Sin ajustador (19/11/2026, solo web):** el ajustador de Ajustes se quitó; la fuerza y la duración de serie viven en `MC_HAPTIC_DEF` / `MC_HAPTIC_DEF_USAGE` (`02-ui-shared.js`) y lo que ya hubiera guardado un móvil en `_mcHapticTune` (localStorage) se sigue respetando. El nativo no guarda nada: recibe fuerza y duración en cada llamada, así que el cambio viaja por OTA y no pide APK.

## Guardar ficheros en Descargas (informe del mes, necesita APK 65)

Hasta la APK 64 la web guardaba el informe con `<a download>` sobre una URL `blob:`. En la WebView de Capacitor eso no hace nada (no hay `DownloadListener`, y `DownloadManager` no lee `blob:`), y aun así se avisaba de «guardado en Descargas». Desde la APK 65, `MiCartera.saveToDownloads({name, mime, data, title, body})` recibe el fichero en base64 y `FileSaver` lo escribe:

- **Android 10+**: `MediaStore.Downloads` con `RELATIVE_PATH = Download` e `IS_PENDING` mientras escribe. Sin permisos de almacenamiento. Si el nombre ya existe, MediaStore lo renombra y se devuelve el nombre real.
- **Android 6–9**: en la carpeta de la app (`Android/data/…/files/Download`) vía `FileProvider` (`file_paths.xml`), sin `WRITE_EXTERNAL_STORAGE`; la web lo sabe por `inDownloads:false` y no promete «Descargas».

Después `Notif.showFile` publica un aviso cuyo `PendingIntent` es un `ACTION_VIEW` sobre la URI con `FLAG_GRANT_READ_URI_PERMISSION`: tocarlo abre el PNG en la app de imágenes. La web (vista previa → Guardar) viaja por OTA; con una APK anterior detecta que falta `saveToDownloads` y dice «actualiza la app» en vez de fingir. Prueba de humo en el móvil: Ajustes → Informe del mes → Guardar → el aviso abre la imagen y `Descargas/aely-informe-AAAA-MM.png` existe.

## Icono de la app (la ardilla, 22/12/2026)

- **Adaptable (Android 8+)**: `mipmap-*/ic_launcher_{foreground,background,monochrome}.png`, montado en `mipmap-anydpi-v26/ic_launcher*.xml`. El monocromo es el que tiñe Android 13+.
- **Clásico (Android 7 o anterior)**: `mipmap-*/ic_launcher.png` e `ic_launcher_round.png`, ya recortados.
- **Avisos**: `drawable-*/ic_stat_micartera.png`, blanco sobre transparente.
- **Splash nativo**: liso, del color del tema (sección siguiente) y sin icono: `windowSplashScreenAnimatedIcon` va transparente (si se quita, Android 12+ pone el del lanzador). Lo vigila `tests/icono-fuvy.test.mjs`.
- Un icono nativo no viaja por OTA: hace falta APK.

## Abrir del color del tema y giro de la pantalla (necesita APK 73, #1185)

**El color.** Entre tocar el icono y ver la web pasan dos cosas que pinta Android: su pantalla de arranque y la WebView vacía. Las dos van del `--bg` del tema, como la carga de la web.

- `applyTheme` llama a `MiCartera.setTheme({theme})` al abrir y al cambiar de tema. `MainActivity.ponTema` lo guarda (preferencias `micartera_tema`), repinta la ventana, la WebView y los iconos del sistema (oscuros en claro) y le deja dicho a Android 12+ con qué estilo abrir la próxima vez (`setSplashScreenTheme`).
- **La primera vez tras instalar, o al pasar de una APK anterior, sale verde**: aún no hay tema guardado. Sin tema o con uno que la APK no conoce, también.
- **Android 11 o anterior** no enseña pantalla de arranque (`windowDisablePreview`): lo primero de la app es la ventana, que ya sale del color del tema.
- **APK 72 o anterior**: no tienen `setTheme`, la web lo mira antes de llamar y abren en verde como siempre.
- Un tema nuevo necesita su color en `colors.xml`, su estilo en `styles.xml`, su línea en `LaunchTheme.java` y APK nueva.
- ⚠ **No renombrar los estilos `AppTheme.NoActionBarLaunch.*`**: Android guarda el nombre del elegido y lo busca en la APK que haya instalada.
- `android.backgroundColor` de `capacitor.config.json` sigue en `#0B140F`: es lo que pone Capacitor al crear la WebView, y `MainActivity` lo cambia antes del primer fotograma.

**El giro.** El móvil va siempre de pie y la tableta como se sujete. El manifiesto fija `portrait` para que un móvil tumbado no se vea girar al abrir, y `MainActivity.ponOrientacion` lo suelta desde 600 dp de ancho menor y a pantalla partida (`ScreenRotation.java`). Se vuelve a mirar en `onConfigurationChanged`, por los plegables. Android 16 no hace caso del bloqueo desde 600 dp.

Pruebas: `tests/arranque-android.test.mjs` (en `npm test`) y, con gradle, `LaunchThemeTest` y `ScreenRotationTest`.
