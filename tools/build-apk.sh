#!/usr/bin/env bash
# Manual local Android SDK build of this no-dependency app.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${BUILD_TOOLS:?Set BUILD_TOOLS to the Android 35 build-tools directory}" "${ANDROID_JAR:?Set ANDROID_JAR to API 35 android.jar}"
out="${OUT_DIR:-build/manual}"; mkdir -p "$out"/{classes,dex}
a=app/src/main
sed 's/<manifest /<manifest package="ru.nazavtra.study.community" /' "$a/AndroidManifest.xml" > "$out/AndroidManifest.xml"
"$BUILD_TOOLS/aapt2" compile --dir "$a/res" -o "$out/res.zip"
assets=$(mktemp -d "$out/assets.XXXXXX")
for file in "$a"/assets/*; do
  case "${file##*/}" in orbit-uhd.mp4|orbit-hd.mp4|orbit-uhd.webp|blackhole.webp) continue;; esac
  cp -R "$file" "$assets/"
done
"$BUILD_TOOLS/aapt2" link -I "$ANDROID_JAR" --manifest "$out/AndroidManifest.xml" --min-sdk-version 26 --target-sdk-version 35 -A "$assets" -o "$out/resources.apk" "$out/res.zip"
if [[ -n "${ECJ_JAR:-}" ]];then java -jar "$ECJ_JAR" -1.8 -nowarn -proc:none -cp "$ANDROID_JAR" -d "$out/classes" "$a"/java/ru/nazavtra/study/*.java
else javac --release 8 -cp "$ANDROID_JAR" -d "$out/classes" "$a"/java/ru/nazavtra/study/*.java;fi
out=$(cd "$out" && pwd)
(cd "$out/classes" && zip -q -r "$out/classes.zip" .)
"$BUILD_TOOLS/d8" --min-api 26 --lib "$ANDROID_JAR" --output "$out/dex" "$out/classes.zip"
cp "$out/resources.apk" "$out/base.apk"; (cd "$out/dex" && zip -q "$out/base.apk" classes.dex)
"$BUILD_TOOLS/zipalign" -f -p 4 "$out/base.apk" "$out/aligned.apk"
: "${SIGNING_KEYSTORE:?Set SIGNING_KEYSTORE to your local keystore}"
if [[ -n "${SIGNING_PASSWORD_FILE:-}" ]];then pass="file:$SIGNING_PASSWORD_FILE"; else : "${SIGNING_PASSWORD:?Set SIGNING_PASSWORD or SIGNING_PASSWORD_FILE locally}"; pass="env:SIGNING_PASSWORD"; fi
"$BUILD_TOOLS/apksigner" sign --ks "$SIGNING_KEYSTORE" --ks-pass "$pass" --out "$out/NaZavtra-0.2.8.apk" "$out/aligned.apk"
"$BUILD_TOOLS/apksigner" verify --verbose "$out/NaZavtra-0.2.8.apk"
