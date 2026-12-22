#!/usr/bin/env bash
# Instala el APK en el emulador que ha arrancado .github/workflows/android-capturas.yml y lo captura.
# Las imágenes van a capturas/; lo que se lee en cada pantalla, a textos/, que no se sube: es lo que
# `pantalla.py comprobar` mira antes de dejar salir nada.
set -euo pipefail
APK=$1
PANTALLA="$(dirname "$0")/pantalla.py"
mkdir -p capturas/arranque textos

AAPT=$(ls -d "$ANDROID_HOME"/build-tools/*/aapt2 | sort -V | tail -n 1)
FICHA=$("$AAPT" dump badging "$APK")
PKG=$(sed -n "s/^package: name='\([^']*\)'.*/\1/p" <<<"$FICHA")
# El nombre de la actividad y no el de la aplicación: el lanzador enseña ese, y en la versión de pruebas no
# son el mismo («Fuvy» y «Fuvy (debug)»).
NOMBRE=$(sed -n "s/^launchable-activity: .*label='\([^']*\)'.*/\1/p" <<<"$FICHA" | head -n 1)
[ -n "$NOMBRE" ] || { echo "::error::El APK no dice cómo se llama la app en el lanzador"; exit 1; }
LANZADOR=$(adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME | tail -n 1 | cut -d/ -f1)
read -r ANCHO ALTO < <(adb shell wm size | sed -n 's/^Physical size: \([0-9]*\)x\([0-9]*\).*/\1 \2/p')
echo "$NOMBRE ($PKG) · lanzador $LANZADOR · pantalla ${ANCHO}x$ALTO"

# Sin artefacto cuando algo falla, el registro es la única pista: qué había en pantalla y si la app se cayó.
pistas() {
  echo "--- lo último que se leyó"
  python3 "$PANTALLA" textos "$(ls -t textos/*.xml | head -n 1)" || true
  adb logcat -d -t 4000 | grep -E 'AndroidRuntime|ANR in|Displayed' | tail -n 25 || true
}
trap '[ $? = 0 ] || pistas' EXIT

delante() {
  local foco
  foco=$(adb shell dumpsys window | grep 'mCurrentFocus=' || true)
  grep -q " $1/" <<<"$foco" || { echo "::error::Delante no está $1, sino: ${foco:-nada}"; return 1; }
}

# uiautomator se niega a leer mientras algo se mueve («could not get idle state»): por eso insiste.
lee() {
  for _ in 1 2 3; do
    adb shell 'rm -f /sdcard/ui.xml; uiautomator dump /sdcard/ui.xml' > /dev/null 2>&1 || true
    adb pull /sdcard/ui.xml "textos/$1.xml" > /dev/null 2>&1 && return 0
  done
  return 1
}

# Se mira quién está delante antes y después: un aviso del sistema encima, o la app cerrada, y la foto no vale.
foto() {
  delante "$2"
  adb exec-out screencap -p > "capturas/$1.png"
  lee "$1"
  delante "$2"
}

# Deja a la vista la página del escritorio donde está el icono y apunta su caja.
al_icono() {
  adb shell input keyevent KEYCODE_HOME
  for _ in 1 2 3 4 5 6; do
    sleep 3
    if lee escritorio && CAJA=$(python3 "$PANTALLA" caja textos/escritorio.xml "$NOMBRE" "$LANZADOR"); then return 0; fi
    adb shell input swipe $((ANCHO * 8 / 10)) $((ALTO / 2)) $((ANCHO * 2 / 10)) $((ALTO / 2)) 250
  done
  echo "::error::No hay icono de $NOMBRE en el escritorio"
  return 1
}

toca_icono() {
  local x1 y1 x2 y2
  read -r x1 y1 x2 y2 <<<"$CAJA"
  adb shell input tap $(((x1 + x2) / 2)) $(((y1 + y2) / 2))
}

# La WebView no da su texto hasta un rato después de que alguien se lo pida: la primera lectura de cada
# arranque sale vacía aunque la pantalla ya esté pintada. Por eso se insiste.
espera_bienvenida() {
  for _ in $(seq 30); do
    sleep 2
    if lee "$1" && python3 "$PANTALLA" bienvenida "textos/$1.xml"; then return 0; fi
  done
  echo "::error::La app no llega a la bienvenida ($1)"
  return 1
}

# Motivo 4 = «la ha instalado la persona»: así el lanzador pone el icono en el escritorio, como al bajarla de la
# tienda. Los permisos van dados (-g) porque el cuadro del sistema que pide el de avisos taparía la bienvenida.
adb push "$APK" /data/local/tmp/app.apk > /dev/null
adb shell pm install -g --install-reason 4 /data/local/tmp/app.apk
sleep 10

al_icono
foto 1-escritorio "$LANZADOR"
adb shell input swipe $((ANCHO / 2)) $((ALTO * 8 / 10)) $((ANCHO / 2)) $((ALTO * 2 / 10)) 250
sleep 3
foto 2-cajon "$LANZADOR"
python3 "$PANTALLA" caja textos/2-cajon.xml "$NOMBRE" "$LANZADOR" > /dev/null || { echo "::error::El icono no se ve en el cajón"; false; }
adb shell input keyevent KEYCODE_BACK
sleep 2

# El arranque desde el icono y no con `am start`: solo si sale del lanzador enseña Android su pantalla de arranque.
al_icono
toca_icono
espera_bienvenida 3-bienvenida
sleep 8
foto 3-bienvenida "$PKG"

# Se graba el segundo arranque, también en frío: el primero de todos carga además la WebView recién estrenada
# del emulador y dura mucho más que el de cualquier día.
adb shell am force-stop "$PKG"
al_icono
adb shell screenrecord --size 720x1600 --bit-rate 12000000 --time-limit 20 /sdcard/arranque.mp4 &
GRABACION=$!
sleep 3
toca_icono
wait "$GRABACION"
delante "$PKG"
espera_bienvenida 4-arranque
delante "$PKG"
adb pull /sdcard/arranque.mp4 capturas/arranque.mp4 > /dev/null

# Un PNG por cada cambio en pantalla, con su milisegundo del vídeo en el nombre.
ffmpeg -v error -i capturas/arranque.mp4 -vf 'mpdecimate,settb=1/1000' -fps_mode passthrough \
  -enc_time_base 1/1000 -frame_pts 1 'capturas/arranque/%05d.png'
python3 "$PANTALLA" lamina "$NOMBRE" "$LANZADOR"
