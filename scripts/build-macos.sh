#!/bin/sh
set -eu
CLOCK_ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
CLOCK_BUILD=${CLOCK_BUILD_ROOT:-"$CLOCK_ROOT/dist"}
CLOCK_APP="$CLOCK_BUILD/Musical Clock.app"
export CLOCK_BUILD_ROOT="$CLOCK_BUILD"
mkdir -p "$CLOCK_BUILD/tmp"
export TMPDIR=${TMPDIR:-"$CLOCK_BUILD/tmp/"}
export CLANG_MODULE_CACHE_PATH="$CLOCK_BUILD/module-cache"
mkdir -p "$CLOCK_APP/Contents/MacOS" "$CLOCK_APP/Contents/Resources" "$CLANG_MODULE_CACHE_PATH"
node --experimental-strip-types "$CLOCK_ROOT/scripts/bundle-macos.mjs" "$CLOCK_APP/Contents/Resources"
for CLOCK_ARCH in arm64 x86_64; do
 xcrun swiftc -parse-as-library -swift-version 5 -O -target "$CLOCK_ARCH-apple-macosx13.0" -module-cache-path "$CLANG_MODULE_CACHE_PATH" -framework AppKit -framework WebKit -framework SwiftUI "$CLOCK_ROOT/macos/MusicClock.swift" "$CLOCK_ROOT/macos/ClockModel.swift" -o "$CLOCK_BUILD/MusicClock-$CLOCK_ARCH"
done
lipo -create "$CLOCK_BUILD/MusicClock-arm64" "$CLOCK_BUILD/MusicClock-x86_64" -output "$CLOCK_APP/Contents/MacOS/MusicClock"
CLOCK_ICONSET="$CLOCK_BUILD/AppIcon.iconset"
mkdir -p "$CLOCK_ICONSET"
xcrun swift -module-cache-path "$CLANG_MODULE_CACHE_PATH" "$CLOCK_ROOT/macos/Icon.swift" "$CLOCK_BUILD/icon.png"
for CLOCK_SIZE in 16 32 128 256 512; do
 sips -z "$CLOCK_SIZE" "$CLOCK_SIZE" "$CLOCK_BUILD/icon.png" --out "$CLOCK_ICONSET/icon_$CLOCK_SIZE"x"$CLOCK_SIZE.png" >/dev/null
 CLOCK_RETINA=$((CLOCK_SIZE * 2))
 sips -z "$CLOCK_RETINA" "$CLOCK_RETINA" "$CLOCK_BUILD/icon.png" --out "$CLOCK_ICONSET/icon_$CLOCK_SIZE"x"$CLOCK_SIZE@2x.png" >/dev/null
done
python3 - "$CLOCK_ICONSET" "$CLOCK_APP/Contents/Resources/AppIcon.icns" <<'PYICON'
from pathlib import Path
import struct,sys
root=Path(sys.argv[1])
items=[('icp4','icon_16x16.png'),('icp5','icon_32x32.png'),('icp6','icon_32x32@2x.png'),('ic07','icon_128x128.png'),('ic08','icon_256x256.png'),('ic09','icon_512x512.png'),('ic10','icon_512x512@2x.png'),('ic11','icon_16x16@2x.png'),('ic12','icon_32x32@2x.png'),('ic13','icon_128x128@2x.png'),('ic14','icon_256x256@2x.png')]
chunks=[]
for name,file in items:
 data=(root/file).read_bytes();chunks.append(name.encode()+struct.pack('>I',len(data)+8)+data)
body=b''.join(chunks)
Path(sys.argv[2]).write_bytes(b'icns'+struct.pack('>I',len(body)+8)+body)
PYICON
python3 - "$CLOCK_APP/Contents/Info.plist" <<'PY'
import plistlib,sys
with open(sys.argv[1],'wb') as f:
 plistlib.dump({'CFBundleExecutable':'MusicClock','CFBundleIconFile':'AppIcon','CFBundleIdentifier':'dev.ryder.musicclock.desktop','CFBundleName':'Musical Clock','CFBundleDisplayName':'Musical Clock','CFBundlePackageType':'APPL','CFBundleShortVersionString':'1.3.0','CFBundleVersion':'4','LSMinimumSystemVersion':'13.0','LSUIElement':True,'NSHighResolutionCapable':True},f)
PY
if [ -n "${CLOCK_SIGN_IDENTITY:-}" ]; then
 codesign --force --options runtime --timestamp --sign "$CLOCK_SIGN_IDENTITY" "$CLOCK_APP"
else
 codesign --force --sign - "$CLOCK_APP"
fi
codesign --verify --strict "$CLOCK_APP"
echo "$CLOCK_APP"
