# Medir los gestos en Android por USB

Esta prueba necesita la **APK de prueba con el código nativo**. Cambiar solo el paquete web deja fuera la petición de frecuencia y el medidor. El script usa ADB por USB. No necesita abrir DevTools, reenviar un puerto ni activar `MICARTERA_WEBDEBUG`.

## Construir en local

Desde la raíz, con las dependencias de desarrollo instaladas, JDK y SDK Android configurados, prepara una compilación local limpia. Usa el nombre del archivo generado en el comando de instalación o copia `android/app/build/outputs/apk/debug/app-debug.apk` como `Fuvy-deslizar-local.apk` junto a `tools/movil/Medir-Fuvy.ps1`.

```powershell
npm.cmd run apk:prep
.\android\gradlew.bat -p android :app:testDebugUnitTest :app:assembleDebug
```

## Preparar una vez

En un equipo de confianza, con el SDK de Android y un único móvil conectado y autorizado para depuración por USB, abre PowerShell en la carpeta de la APK y el script. Se usan **Fuvy (debug)** y el identificador `com.micartera.app.debug`, separados de la app habitual. Es una compilación de desarrollo. Pon el móvil en modo avión, sin wifi, y usa solo datos inventados. Si esa variante ya está instalada, evita sustituirla sin autorización. Consulta el apartado para instalaciones existentes. Además de comprobarlo antes, la [opción `-R` de Android](https://raw.githubusercontent.com/aosp-mirror/platform_frameworks_base/main/services/core/java/com/android/server/pm/PackageManagerShellCommand.java) impide reemplazarla.

```powershell
$adb = Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe'
$instalada = & $adb -d shell pm list packages com.micartera.app.debug
if ($LASTEXITCODE -ne 0) {
    throw 'Comprueba la conexion USB.'
} elseif ($instalada -match '^package:com\.micartera\.app\.debug$') {
    throw 'Ya hay una Fuvy de pruebas instalada. No se toca.'
} else {
    & $adb -d install -R .\Fuvy-deslizar-local.apk
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo instalar la APK de prueba. No sustituyas otra copia.' }
    & $adb -d shell am start -n com.micartera.app.debug/com.micartera.app.MainActivity
}
```

Comprueba que se ha abierto **Fuvy (debug)**. En el primer arranque pulsa **Empezar**, **Siguiente** dos veces y **Poner … al mes** con un importe ficticio. Elige **Seguir sin cuenta**. Cuando aparezca la guía, pulsa **Ahora no**. Si ya la has empezado, pulsa **Saltar**. Espera a que se cierre. No concedas acceso a notificaciones ni inicies sesión. Deja el móvil en Inicio, en vertical y con la grabación de pantalla apagada. Para la primera prueba conserva los ajustes de pantalla y batería. Al ser otro paquete, el sistema puede asignarle una frecuencia distinta. Si el móvil muestra ajustes de frecuencia por app, comprueba los de Fuvy y los de Fuvy (debug) por separado. Apunta la versión del sistema y la WebView. Esta orden filtra la línea de versión.

```powershell
& $adb -d shell dumpsys webviewupdate | Select-String 'Current WebView package'
```

### Instalación de pruebas ya existente

La orden anterior es para una instalación nueva. Si el propietario ha autorizado expresamente actualizar su copia de **Fuvy (debug)**, comprueba que la APK contiene `com.micartera.app.debug`, que tiene la misma firma y que la versión es igual o posterior. En ese caso usa `& $adb -d install -r --no-incremental .\Fuvy-deslizar-local.apk` en lugar de la instalación inicial. Android conserva los datos de esa variante. Ante un error de paquete, firma o versión, para. No desinstales ni borres datos.

En esta situación puede seguir activa una actualización web descargada. Con el teléfono sin Internet, en **Inicio** de la aplicación de desarrollo y sin formularios abiertos, se puede seleccionar la copia incluida en la APK para esta sesión. El comando requiere la variante de desarrollo y recarga la vista si hace falta. Ejecútalo de nuevo tras la recarga para comprobar que devuelve `FUVY recursos de la APK`.

```powershell
$act = 'com.micartera.app.debug/com.micartera.app.MainActivity'
& $adb -d shell dumpsys activity $act fuvy-fps local | Select-String 'FUVY '
```

La ruta no se guarda. Al reiniciarse la app o recuperarse Internet puede reaparecer la actualización. Si la prueba devuelve `carril=2` o si la lista mixta da `carril=0`, comprueba de nuevo la web en uso antes de interpretar el resultado.

Para comparar un arrastre enviado por el depurador de la WebView se puede usar `mixto-web` en la variante de desarrollo, en primer plano y con la lista de ensayo. Ese arrastre no pasa por la actividad de Android. En Android 12 o superior esta orden pide durante seis segundos la misma frecuencia que pediría un contacto físico, si la energía y el calor lo permiten. No genera toques. La solicitud se retira al parar o salir. Leer los tiempos de la ventana y de la página porque el sistema puede mantener 60 Hz. Mantener estas medidas separadas de las pasadas con el dedo y del diagnóstico de la caída a 30 Hz.

## La prueba en 90 segundos

En cada aviso «Ya», desliza por el centro de la página **tres veces a la izquierda y tres a la derecha**. Repite a unas dos pasadas por segundo, sin detenerte, durante 24 s. Evita las tiras de filtros. Vuelve a Inicio en cada descanso y mantén el mismo ritmo y brillo.

1. `sin` suspende la petición de frecuencia de Fuvy. Mantiene el desplazamiento nativo.
2. `con` activa la petición normal durante el gesto.
3. `pasivo` la mantiene y quita los dos bucles de diagnóstico, el de Android y el de JavaScript. Sirve para detectar si medir cambia el resultado.

Pega este bloque en Windows PowerShell. No hay que cambiar la política de ejecución. Al final se vuelven a mostrar los segundos 10 y 19 de cada pasada como referencia rápida.

```powershell
$adb = Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe'
$act = 'com.micartera.app.debug/com.micartera.app.MainActivity'
$cruce = $false
$modos = if ($cruce) { 'mixto-pasivo-sin','mixto-pasivo','mixto','mixto-sin' } else { 'sin','con','pasivo' }
$comparar = @()
foreach ($modo in $modos) {
    Write-Host "Vuelve a Inicio. En 4 segundos empieza la pasada $modo."
    Start-Sleep -Seconds 4
    $ok = & $adb -d shell dumpsys activity $act fuvy-fps $modo | Select-String "^\s*FUVY $modo midiendo 24 s "
    if (-not $ok) { throw 'Comprueba el cable y abre Fuvy (debug) en primer plano.' }
    if ($cruce) {
        Write-Host 'Ya. Alterna Inicio y Gastos.'
        Start-Sleep -Seconds 13
        Write-Host 'En Gastos desliza arriba y abajo. Vuelve a alternar Inicio y Gastos.'
        Start-Sleep -Seconds 11
    } else {
        Write-Host 'Ya. Desliza tres veces a cada lado sin parar.'
        Start-Sleep -Seconds 24
    }
    Write-Host 'Fin. Deja de deslizar.'
    Start-Sleep -Seconds 2
    $datos = @(& $adb -d shell dumpsys activity $act fuvy-fps leer |
        ForEach-Object { if ($_ -match '^\s*(FUVY .+?)\s*$') { $Matches[1] } })
    $datos
    if ($datos.Count -ne 26 -or $datos[0] -notmatch "^FUVY $modo segundos=24 .* carril=1 .* ventana=1 ") {
        throw 'Falta la medida. Comprueba el APK y manten la app abierta.'
    }
    if (-not ($datos | Where-Object { $_ -match '^FUVY \d+ ' -and [int]($_ -split ' ')[19] -gt 0 })) {
        throw 'Cierra la guia con Ahora no o Saltar y desliza sobre las paginas.'
    }
    if ($cruce -and -not ($datos | Where-Object { $_ -match '^FUVY 1[2-9] ' -and [int]($_ -split ' ')[25] -ge 5 })) {
        throw 'Falta el recorrido vertical de Gastos.'
    }
    $comparar += $modo, $datos[1], $datos[12], $datos[21]
}
$comparar
```

Si usas PowerShell 7 y admite scripts locales, puedes hacer las mismas tres pasadas y obtener las medianas con esta orden en lugar del bloque anterior.

```powershell
pwsh.exe -NoProfile -File .\Medir-Fuvy.ps1
```

## Los 30 segundos que reproducen la secuencia del vídeo

Opcional tras las tres pasadas. En `mixto` se usa la misma petición que en `con`. Solo en la APK de desarrollo, durante la medida, se añaden 160 renglones numerados al final de Gastos. Así hay recorrido vertical aun sin cuenta. Desaparecen al terminar, al interrumpir la medida o al salir de la actividad. No se crea ninguna operación.

Empieza en Inicio. Alterna con Gastos hasta el segundo aviso. En Gastos, desliza hacia arriba y enseguida hacia abajo. Mientras la lista frena vuelve a Inicio con el dedo hacia la derecha y sigue alternando en horizontal. Con el mismo PowerShell y USB puedes pegar este bloque.

```powershell
$adb = Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe'
$act = 'com.micartera.app.debug/com.micartera.app.MainActivity'
Write-Host 'En 4 segundos empieza la pasada mixta.'
Start-Sleep -Seconds 4
$ok = & $adb -d shell dumpsys activity $act fuvy-fps mixto | Select-String '^\s*FUVY mixto midiendo 24 s '
if (-not $ok) { throw 'Comprueba que esta abierta Fuvy (debug).' }
Write-Host 'Ya. Alterna Inicio y Gastos.'
Start-Sleep -Seconds 13
Write-Host 'En Gastos desliza arriba y abajo. Vuelve a alternar Inicio y Gastos.'
Start-Sleep -Seconds 11
Write-Host 'Fin.'
Start-Sleep -Seconds 2
& $adb -d shell dumpsys activity $act fuvy-fps leer | Select-String '^\s*FUVY '
```

Con PowerShell 7 también puedes usar `pwsh.exe -NoProfile -File .\Medir-Fuvy.ps1 -Accion mixto`. Comprueba cambios en `X`, luego varios seguidos en `Y` y de nuevo en `X`. Examina las filas 12 a 19 y en cuál de ellas cambian `win`, `win33`, `pulso` y `Hz`. Algún cambio vertical aislado puede venir de recuperar la altura de una pestaña. La lista reproduce el gesto y la inercia, con menos trabajo que una cuenta con muchos gastos.

## Aislar el efecto de medir durante el cruce de ejes

Puedes **sustituir la prueba anterior** por cuatro pasadas mixtas de 30 s si la caída solo aparece al combinar la lista y las pestañas. Las cuatro usan la misma lista temporal. Alterna Inicio y Gastos, lanza la lista al aviso del segundo 13 y vuelve a alternar. Mantén el mismo brillo y el grabador apagado.

| Orden | Petición de frecuencia de Fuvy | Bucles de pulsos y rAF |
|---|---|---|
| `mixto-pasivo-sin` | Desactivada | Apagados |
| `mixto-pasivo` | Activa durante los gestos si lo permite la energía | Apagados |
| `mixto` | Activa en las mismas condiciones | Encendidos |
| `mixto-sin` | Desactivada | Encendidos |

En PowerShell 7 usa `pwsh.exe -NoProfile -File .\Medir-Fuvy.ps1 -Accion cruce`. En Windows PowerShell, vuelve al bloque de 90 segundos y pon `$cruce = $true`. El modo sin bucles sigue contando los eventos de la ventana y de desplazamiento.

Compara las dos primeras y luego las dos últimas. Si la caída en `win` y `win33` aparece solo sin petición y hay valores positivos en `alta` o `pref` en la otra toma, hay un indicio a favor de la petición. Compara también la segunda con la tercera y la primera con la cuarta. Si la caída solo aparece con los bucles apagados, medir mediante pulsos puede estar ocultándola. Si cambia el calor o el ahorro entre pasadas o solo falla la última, deja enfriar y repite en orden inverso para separar el efecto de la duración.

## Cómo leer el resultado

`carril=1`, `ventana=1` y 24 filas indican que se abrió la ruta nueva y se registró el medidor de ventana. `carril=2` es el carrusel antiguo. `0` indica que no se detectó el carril. `inicioWebMs` indica el retardo inicial del contador web. Cada fila es un segundo, desde el cero. Compara los segundos 3–12 con los 16–22. La variante de PowerShell 7 agrupa las medianas de cada pasada al final, solo de segundos con movimientos. Si recibes el aviso de que el carrusel no se movió, comprueba antes de repetir que la guía se ha cerrado y que las pestañas cambian. Comprueba también las filas, sobre todo `move`, `perdidos`, `ahorro` y `calor`. Un valor de −1 indica que falta esa medida.

La línea final de cada pasada del script señala los **dos primeros segundos seguidos** con entre 27 y 33 frames de ventana, al menos el 80 % de sus intervalos cerca de 33 ms y ningún aviso perdido. Solo cuenta segundos con movimiento, del 1 al 22. Indica si antes hubo al menos tres segundos de 75 fps o más. La señal permite localizar las filas que conviene comparar.

| Al seguir deslizando | Qué indica y cómo contrastarlo |
|---|---|
| `modoHz` baja junto con `Hz`, `pulso` y `win` | Mira primero el modo de pantalla. Si solo baja `Hz` o el pulso, puede haber un límite por app aunque el panel siga en un modo alto. Repite con frecuencia alta y, si el sistema lo ofrece, la misma frecuencia para **Fuvy (debug)**. Restaura los ajustes al terminar. |
| Se cae en `sin` y aguanta en `con` y `pasivo` con `pref` o `alta` activos | La petición ayuda en ese aparato. Confírmalo repitiendo en orden inverso con el móvil a la misma temperatura. Si cae igual en las tres, la petición por sí sola resulta insuficiente. |
| `ahorro=1` o `calor` llega a 2 o más | Fuvy respeta el ahorro y el límite térmico. Repite tras dejar enfriar el móvil y, por separado, sin ahorro de batería. Un cero no excluye políticas propias del fabricante. |
| `win` y `win33` se mantienen cerca de 30, `perdidos=0` | Se reproduce en la ventana la regularidad del vídeo. Si `win` ronda 30 y `win33` es bajo hay huecos desiguales o pausas. Si `win` y `SF` se mantienen altos solo se descarta la caída de cadencia de la ventana en esa toma. |
| `Hz` y `pulso` altos, `win` y `SF` cerca de 30, casi sin retrasos ni avisos perdidos | La ventana se entrega con menor cadencia. Contrasta `pasivo` y la grabación apagada. Estos contadores solos no separan WebView, política del sistema y compositor. |
| `win` baja a 30 y `v30` se acerca a `vLect` | La vista también solicita unos 30 Hz. Si `vOtra` se acerca a `vPide` y ambos son positivos, la preferencia leída difiere de lo que pidió Fuvy. Compara los controles con y sin petición. La coincidencia temporal por sí sola no establece el origen. |
| `win` baja a 30 con `vAlta` cerca de `vLect` y ambos positivos | La vista mantiene la categoría alta en las lecturas. Revisa el modo de pantalla, los tiempos y la política por aplicación. El sistema decide la cadencia. |
| `win` alto y `rAF` o `X` bajos | Comprueba `JS50` y `move`. Una tarea larga puede retrasar la observación web mientras el compositor sigue desplazando. Una ventana también puede pintar el fondo sin mover el carril. |
| Suben `plazo`, `GPU`, `appTarde` o `sfTarde` | Hay frames tardíos. El primero mide el tiempo total frente al presupuesto. El segundo cuenta los que solo con GPU ya lo superan. Los dos últimos son las clasificaciones de aplicación y composición del sistema. Con `perdidos` altos, `win` es un mínimo. |
| Solo cae en `pasivo` o solo al grabar | La propia medición o la grabadora influyen. Repite la pasada `con` una vez con grabación y otra sin ella. No hace falta compartir ninguna captura. |

`win33` cuenta intervalos de ventana de 30 a 36,67 ms sin avisos perdidos, un margen de ±10 % alrededor de 33,33 ms. `uiTarde` cuenta comienzos de frame posteriores a la sincronización prevista para la interfaz de Android. En Android 16 o posterior, `appUs` y `topeUs` son el tiempo medio usado y el concedido a la app, en microsegundos, sobre los frames emparejados con tiempos válidos. Si sube el tiempo concedido, sin retrasos ni mayor tiempo de trabajo, investiga el cambio de cadencia. Si crece el tiempo usado y hay frames fuera de plazo, investiga el trabajo de la app o de la GPU.

`down` y `move` cuentan eventos Android. `Hz` es la frecuencia comunicada a la app, `modoHz` la del modo de pantalla y `pref` la petición numérica de Fuvy. `alta` indica que Fuvy solicitó categoría alta al tomar la muestra de estado del segundo. `pulso` cuenta callbacks de Choreographer. `win` cuenta frames renderizados de la ventana por instante de sincronización distinto. `SF` cuenta los frames de esa ventana que SurfaceFlinger ha clasificado y que se pudieron emparejar por ID en Android 16 o posterior. Si `superficie=0` o no llegan clasificaciones, las columnas de SurfaceFlinger no sirven para decidir. Pueden llegar tarde. `rAF` cuenta callbacks del navegador, `X` e `Y` cambios observados de posición horizontal y vertical y `JS50` tareas largas. Ningún contador aislado demuestra cuántas imágenes diferentes del contenido vio el ojo.

Desde Android 15, en cada aviso de `win` se consulta la [preferencia de la vista](https://developer.android.com/reference/android/view/View#getRequestedFrameRate()). [Chromium 149](https://raw.githubusercontent.com/chromium/chromium/149.0.7827.55/android_webview/java/src/org/chromium/android_webview/AwContents.java#L4124-L4135) puede cambiarla al dibujar. `vLect` cuenta lecturas válidas, `vAlta` las de categoría alta y `v30` las numéricas entre 29 y 31 Hz. `vHz` es la última frecuencia numérica del segundo, o −1 si no hubo ninguna. `vPide` cuenta las lecturas durante la solicitud alta de Fuvy y `vOtra` las de ese grupo con un valor distinto de la categoría alta, incluso otra frecuencia alta numérica. Con `vLect=0` no se puede evaluar. Los avisos pueden llegar con retraso. Estas muestras describen la preferencia leída al recibirlos. La frecuencia efectiva se contrasta con `win`, `win33`, `Hz` y `SF`.

## Repetir o terminar

Si solo quieres repetir una modalidad, deja su nombre en el `foreach`. Para consultar o borrar los contadores desde la misma consola, usa estas órdenes.

```powershell
$act = 'com.micartera.app.debug/com.micartera.app.MainActivity'
& $adb -d shell dumpsys activity $act fuvy-fps leer   | Select-String '^\s*FUVY '
& $adb -d shell dumpsys activity $act fuvy-fps borrar | Select-String '^\s*FUVY '
```

`parar` interrumpe la toma. La última muestra vive en la RAM de la actividad. Se reemplaza al empezar otra y desaparece al borrar o destruir la actividad. El script muestra contadores en la consola sin guardar archivos ni abrir conexiones externas. El medidor no registra coordenadas, cuentas, texto ni imágenes. Al acabar, cierra la app de pruebas y desactiva la depuración USB si la habías activado para esto.

---

# Instrumentación anterior por CDP

Solo los experimentos históricos que siguen usan depuración de la WebView.

> Estas cuatro herramientas son las que encontraron el fallo del gesto la noche del 2026-07-27.
> **No son de usar y tirar: sin ellas se mide a ciegas.** Contexto completo en
> [`docs/LAG-DESLIZAR.md`](../../docs/LAG-DESLIZAR.md) §0.

## Poner el canal (una vez)

1. `MICARTERA_WEBDEBUG=1` en `android/local.properties` (ese fichero **no va al repo**).
2. `cd android && JAVA_HOME="C:/Program Files/Android/Android Studio/jbr" ./gradlew assembleRelease --offline`
3. `adb install -r android/app/build/outputs/apk/release/app-release.apk`
   Misma firma que la suya → **conserva sus datos y el bundle OTA**.
4. Abrir la app y enchufar el puerto:

```bash
PID=$(adb shell pidof com.micartera.app | tr -d '\r')
adb forward tcp:9222 localabstract:webview_devtools_remote_$PID
curl -s http://localhost:9222/json/list
```

⚠ `WebView.setWebContentsDebuggingEnabled(true)` va **después** de `super.onCreate()`: Capacitor lo
apaga al montar el puente (`Bridge.java:599`). La APK que publica el CI nunca lleva el socket.

## Las herramientas

Todas se lanzan con `node tools/movil/<x>.mjs [segundos]` con el móvil delante y la app abierta.
No hacen falta dependencias: el `WebSocket` es el nativo de Node 22+.

| | qué mide | cuándo usarla |
|---|---|---|
| `gestos.mjs` | toques, **gestos cancelados** por el navegador y **arrastres que vuelven a la misma pestaña** | **empieza siempre por aquí** si el síntoma es «no responde» o «hay un stopper» |
| `medir-renders.mjs` | re-renders de `Expenses` al deslizar (parchea el global y remonta) | **si el lag depende del DESTINO** (Deudas→Gastos sí / →Cartera no) |
| `fluidez.mjs` | dónde está el carrusel **en cada frame**: huecos, parones y saltos, con el scroll y la barra al lado | si el síntoma es «se mueve raro» o «pierde fluidez» |
| `frames.mjs` | frames perdidos (deltas de `rAF`) con el contexto de cada uno | para descartar que el hilo principal tenga la culpa |
| `frames-ab.mjs` | A/B intercalado con el **veredicto de frames de Chromium** (`PipelineReporter`), solo en la ventana del desliz | para comparar dos variantes; edita la lista `CONF` con los parches CSS a probar |
| `huecos.mjs` | **métrica buena**: huecos entre frames *presentados* (no rAF, no `% DROPPED`) | si el síntoma es «se pierde la fluidez al soltar» |
| `banco.mjs` / `ab-waapi.mjs` | banco sintético que SÍ reproduce el judder del asentamiento + A/B de cómo asentar | iterar sin su dedo cuando el fallo es la transition CSS |
| `en-vivo.mjs` | graba SUS gestos con umbral de SU refresco (120 Hz → malo >12,5 ms, no 32) | cuando haga falta su dedo de verdad |
| `cdp-swipe.mjs` | dispara un swipe con `Input.dispatchTouchEvent` (muchos puntos intermedios, sin el ruido de `adb shell input swipe`) | cuando `adb input swipe` NO dispara el reconocedor de gestos de la app (medido 2026-08-05: con `adb input swipe` el estado de arrastre de la app nunca se activaba; con este sí) — `node tools/movil/cdp-swipe.mjs x1 y1 x2 y2 duraciónMs pasos` |
| `png-pixel.mjs` | decodifica un PNG de `Page.captureScreenshot` y lee el RGB exacto de un píxel (sin dependencias, PNG con filtros estándar) | cuando `getComputedStyle` dice que algo está bien pero hay que comprobar qué se pinta DE VERDAD (opacidad real, fugas, intensidad de un color) — `node tools/movil/png-pixel.mjs captura.png x y` |
| `season-check.mjs` / `season-hotfix.mjs` | diagnóstico y parche en caliente (sin esperar OTA) de la ambientación de temporada (destello + lluvia + barra) | plantilla para reproducir/parchear en vivo un bug de CSS visual antes de tocar `src/` |

## Las trampas, todas pagadas ya

1. **`dumpsys gfxinfo` MIENTE en una app WebView**: daba 112 fps y un frame malo en 33 s con la
   pantalla congelada. Una WebView pinta siempre su último fotograma y Android lo cuenta como bueno.
2. **Grabar una traza de Chromium provoca el tirón que buscas**: con `Tracing` puesto salen frames
   de 90 ms donde con un medidor ligero no sale ninguno. Y 9 s de traza son 100 MB. (Para atribuir
   QUÉ trabaja sí vale; para tiempos, no.)
3. **Los huecos del screencast no son parones**: si solo se mueve un `transform` (compositor), no
   se genera fotograma nuevo y parece que la pantalla está quieta.
4. **`adb shell input swipe` NO reproduce el caso del scroll+inercia.** Pero SÍ reproduce el
   judder del asentamiento CSS (34 frames perdidos clavados). El banco `banco.mjs` arranca fuera
   de la franja de Ajustes (`EDGE_OPEN`=52 px).
5. **`rAF` no ve el compositor.** El desliz va por `transform`; si el frame se cae al componer,
   rAF sigue a 8,3 ms. **`% DROPPED` tampoco**: 33 % en reposo es normal (pide 183/s, presenta 122).
6. **Umbral de 32 ms es de 60 Hz.** Su móvil va a 120 (frame = 8,3 ms). Un salto de 16,6 ms ya se ve.
7. **`adb shell input touchscreen swipe` puede NO disparar el reconocedor de gestos de la app**
   (2026-08-05: probado en Inicio, tres veces, distintos puntos — el estado de arrastre de React
   nunca se activaba, aunque el toque SÍ llegaba, `adb shell input tap` cambiaba de pestaña sin
   problema). Usa `cdp-swipe.mjs` (`Input.dispatchTouchEvent` con puntos intermedios de verdad)
   cuando necesites que la app trate el gesto como un swipe real, no solo que el dedo "llegue".
8. **`screenrecord` puede dar `Permission denied` en ROMs con capa (ColorOS/Oppo) aunque
   `/data/local/tmp` sea escribible** (confirmado con `touch`) y sobre disco de sobra. No hay
   vuelta fácil sin root: usa capturas sueltas por CDP (`Page.captureScreenshot`) en los instantes
   que te interesan en vez de vídeo continuo.
9. **`getComputedStyle` puede decir "fixed"/"opacity:1" y aun así no explicar lo que él ve.**
   Para fugas o intensidad de color, lee el PÍXEL real (`png-pixel.mjs` sobre una captura), no
   solo el CSS computado — así se encontró que el "destello" no tenía un bug de posición sino de
   intensidad (2026-08-05, ver `CHANGELOG.md` 4.15.0 punto 9).

## Y la regla que lo resume

**Si el síntoma es «no responde», mide si el gesto CUENTA.** **Si el síntoma es «se pierde la
fluidez», mide huecos entre frames presentados** (`huecos.mjs`), no rAF ni tareas largas.
