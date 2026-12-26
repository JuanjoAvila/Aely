# La app de mentira, sin gradle y con firma de usar y tirar. Uso: apks.sh <carpeta con las fuentes> <salida>
set -euo pipefail
F="$1"; O="$2"; T="$(ls -d "$ANDROID_HOME"/build-tools/36.* | sort -V | tail -1)"; J="$ANDROID_HOME/platforms/android-36/android.jar"; W="$(mktemp -d)"
[ -f "$J" ] || (yes || true) | "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" "platforms;android-36" >/dev/null
mkdir "$W/c"; javac --release 11 -classpath "$J" -d "$W/c" "$F/Pantalla.java"; "$T/d8" --lib "$J" --min-api 26 --output "$W" $(find "$W/c" -name '*.class')
keytool -genkeypair -keystore "$W/k" -storepass ficticio -keypass ficticio -alias k -keyalg RSA -validity 30 -dname "CN=Ficticio" 2>/dev/null
"$T/aapt2" link -I "$J" --manifest "$F/banco/AndroidManifest.xml" -o "$W/banco.apk"; (cd "$W" && zip -q banco.apk classes.dex); "$T/zipalign" -f 4 "$W/banco.apk" "$O/banco.apk"
"$T/apksigner" sign --ks "$W/k" --ks-pass pass:ficticio --key-pass pass:ficticio "$O/banco.apk"; "$T/apksigner" verify "$O/banco.apk"
