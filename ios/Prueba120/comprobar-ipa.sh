#!/bin/bash
# comprobar-ipa.sh <fichero.ipa> normal|prueba
# Mira dentro del .ipa ya hecho, no del código: el normal no puede llevar NADA de la prueba de
# 120 Hz (usa una preferencia privada de WebKit y Apple lo rechazaría) y el de prueba tiene que
# llevarlo todo.
set -euo pipefail
export LC_ALL=C
IPA=$1
MODO=$2
case "$MODO" in normal|prueba) ;; *) echo "modo desconocido: $MODO"; exit 2 ;; esac
DIR=$(mktemp -d)
trap 'rm -rf "$DIR"' EXIT
unzip -q "$IPA" -d "$DIR"
APP="$DIR/Payload/App.app"
# Control: si ni siquiera se encuentra lo que siempre está, un «no aparece» no significa nada.
grep -qaF MiCarteraPlugin "$APP/App" || { echo "No se puede leer el binario de $IPA"; exit 1; }
FALLO=0
for CADENA in PreferPageRenderingUpdatesNear60FPS _setEnabled:forFeature: fuvyPruebaLimite60 FUVY_PRUEBA; do
  DONDE=$(grep -rlaF -- "$CADENA" "$APP" || true)
  if [ "$MODO" = normal ] && [ -n "$DONDE" ]; then
    echo "$CADENA no puede ir en el .ipa normal:"; echo "$DONDE"; FALLO=1
  elif [ "$MODO" = prueba ] && ! grep -qaF -- "$CADENA" "$APP/App"; then
    echo "Falta $CADENA en el binario de prueba"; FALLO=1
  fi
done
if [ "$MODO" = normal ] && [ -e "$APP/Settings.bundle" ]; then echo "Settings.bundle no puede ir en el .ipa normal"; FALLO=1; fi
if [ "$MODO" = prueba ] && [ ! -f "$APP/Settings.bundle/Root.plist" ]; then echo "Falta Settings.bundle"; FALLO=1; fi
[ "$FALLO" = 0 ] && echo "$(basename "$IPA"): correcto como .ipa $MODO"
exit $FALLO
