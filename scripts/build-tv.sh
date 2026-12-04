#!/bin/sh
set -eu
CLOCK_ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
CLOCK_SDK=${ANDROID_SDK_ROOT:-"$HOME/Library/Android/sdk"}
CLOCK_JAVA=${CLOCK_JAVA_HOME:-$(/usr/libexec/java_home -v 21)}
CLOCK_BUILD=${CLOCK_TV_BUILD_ROOT:-"$CLOCK_ROOT/dist/android-tv"}
CLOCK_TOOLS="$CLOCK_SDK/build-tools/35.0.0"
CLOCK_ANDROID="$CLOCK_SDK/platforms/android-35/android.jar"
mkdir -p "$CLOCK_BUILD/tmp"
export TMPDIR=${TMPDIR:-"$CLOCK_BUILD/tmp/"}
export JAVA_HOME="$CLOCK_JAVA"
mkdir -p "$CLOCK_BUILD/classes" "$CLOCK_BUILD/dex"
"$CLOCK_TOOLS/aapt2" compile --dir "$CLOCK_ROOT/android-tv/res" -o "$CLOCK_BUILD/resources.zip"
"$CLOCK_TOOLS/aapt2" link -I "$CLOCK_ANDROID" --manifest "$CLOCK_ROOT/android-tv/AndroidManifest.xml" -o "$CLOCK_BUILD/base.apk" "$CLOCK_BUILD/resources.zip"
"$CLOCK_JAVA/bin/javac" -source 8 -target 8 -Xlint:-options -classpath "$CLOCK_ANDROID" -d "$CLOCK_BUILD/classes" "$CLOCK_ROOT/android-tv/src/dev/ryder/musicclock/MainActivity.java"
"$CLOCK_JAVA/bin/jar" cf "$CLOCK_BUILD/classes.jar" -C "$CLOCK_BUILD/classes" .
"$CLOCK_TOOLS/d8" --lib "$CLOCK_ANDROID" --min-api 26 --output "$CLOCK_BUILD/dex" "$CLOCK_BUILD/classes.jar"
cp "$CLOCK_BUILD/base.apk" "$CLOCK_BUILD/unsigned.apk"
(cd "$CLOCK_BUILD/dex" && zip -q "$CLOCK_BUILD/unsigned.apk" classes.dex)
"$CLOCK_TOOLS/zipalign" -f 4 "$CLOCK_BUILD/unsigned.apk" "$CLOCK_BUILD/aligned.apk"
"$CLOCK_TOOLS/apksigner" sign --ks "$HOME/.android/debug.keystore" --ks-key-alias androiddebugkey --ks-pass pass:android --key-pass pass:android --out "$CLOCK_BUILD/music-clock-tv.apk" "$CLOCK_BUILD/aligned.apk"
"$CLOCK_TOOLS/apksigner" verify "$CLOCK_BUILD/music-clock-tv.apk"
echo "$CLOCK_BUILD/music-clock-tv.apk"
