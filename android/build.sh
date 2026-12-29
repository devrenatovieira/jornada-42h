#!/usr/bin/env bash
# Gera o APK do Zire Timer sem Gradle nem dependências.
#   android/build.sh                      → downloads/zire-timer.apk, assinado para distribuir
#   android/build.sh --debug URL SAIDA    → APK de teste apontando para URL (ex.: http://localhost:4173/)
# Requer JDK 17+ e o SDK do Android (platforms;android-35 e build-tools;35.0.0).
set -euo pipefail
cd "$(dirname "$0")"

VERSION_CODE=4
VERSION_NAME=1.1.0 # a mesma em src/services/widget.js e vercel.json (tests/unit/apk-version.test.js confere)
APP_URL=https://jornada-42h.vercel.app/
OUT=../downloads/zire-timer.apk
DEBUG=()
if [[ "${1:-}" == --debug ]]; then
  APP_URL=$2
  OUT=$3
  DEBUG=(--debug-mode)
fi

SDK=${ANDROID_HOME:-$HOME/Android/Sdk}
export JAVA_HOME=${JAVA_HOME:-$HOME/Android/jdk-21}
export PATH="$JAVA_HOME/bin:$SDK/build-tools/35.0.0:$PATH"
PLATFORM=$SDK/platforms/android-35/android.jar
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK"/{gen/app/zire/timer,classes,test,dex}

# Assinatura: a MESMA chave é obrigatória para atualizar o app em quem já instalou. Fica fora do git; faça backup.
KEYSTORE=${ZIRE_KEYSTORE:-$HOME/.android/zire-timer.jks}
PASSFILE=${ZIRE_KEYSTORE_PASS_FILE:-$HOME/.android/zire-timer.pass}
if [[ ! -f $KEYSTORE ]]; then
  [[ "${1:-}" == --debug || "${1:-}" == --new-key ]] || { echo "Chave não encontrada: $KEYSTORE (use --new-key para criar)" >&2; exit 1; }
  (umask 077; head -c 24 /dev/urandom | base64 | tr -d '\n' > "$PASSFILE"
   keytool -genkeypair -keystore "$KEYSTORE" -storepass:file "$PASSFILE" -alias zire -keyalg RSA -keysize 3072 -validity 10950 -dname "CN=Zire Timer")
fi

javac -d "$WORK/test" java/app/zire/timer/Shift.java test/ShiftTest.java
java -cp "$WORK/test" app.zire.timer.ShiftTest

MANIFEST=AndroidManifest.xml
if (( ${#DEBUG[@]} )); then
  sed 's/usesCleartextTraffic="false"/usesCleartextTraffic="true"/' AndroidManifest.xml > "$WORK/AndroidManifest.xml"
  MANIFEST=$WORK/AndroidManifest.xml
fi
aapt2 compile --dir res -o "$WORK/res.zip"
aapt2 link -o "$WORK/base.apk" -I "$PLATFORM" --manifest "$MANIFEST" --java "$WORK/gen" "${DEBUG[@]}" \
  --min-sdk-version 26 --target-sdk-version 34 --version-code $VERSION_CODE --version-name $VERSION_NAME "$WORK/res.zip"
printf 'package app.zire.timer;\n\nfinal class Config {\n    static final String APP_URL = "%s";\n    static final String VERSION = "%s";\n}\n' "$APP_URL" "$VERSION_NAME" > "$WORK/gen/app/zire/timer/Config.java"

javac -Xlint:all,-options,-processing -source 11 -target 11 -classpath "$PLATFORM" -d "$WORK/classes" $(find java "$WORK/gen" -name '*.java')
d8 --release --min-api 26 --lib "$PLATFORM" --output "$WORK/dex" $(find "$WORK/classes" -name '*.class')
(cd "$WORK/dex" && jar uf ../base.apk classes.dex)
mkdir -p "$(dirname "$OUT")"
zipalign -f -P 16 4 "$WORK/base.apk" "$WORK/aligned.apk"
apksigner sign --ks "$KEYSTORE" --ks-pass "file:$PASSFILE" --out "$OUT" "$WORK/aligned.apk"
rm -f "$OUT.idsig"
apksigner verify --min-sdk-version 26 "$OUT"
echo "gerado $(realpath "$OUT") ($(du -k "$OUT" | cut -f1) KB)"
