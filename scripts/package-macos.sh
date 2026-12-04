#!/bin/sh
set -eu
CLOCK_ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
CLOCK_BUILD=${CLOCK_BUILD_ROOT:-"$CLOCK_ROOT/dist"}
CLOCK_APP="$CLOCK_BUILD/Musical Clock.app"
CLOCK_STAGE="$CLOCK_BUILD/installer"
CLOCK_DMG="$CLOCK_BUILD/Musical-Clock-1.3.0-universal.dmg"
export CLOCK_BUILD_ROOT="$CLOCK_BUILD"
mkdir -p "$CLOCK_BUILD/tmp"
export TMPDIR=${TMPDIR:-"$CLOCK_BUILD/tmp/"}
"$CLOCK_ROOT/scripts/build-macos.sh"
mkdir -p "$CLOCK_STAGE"
ditto "$CLOCK_APP" "$CLOCK_STAGE/Musical Clock.app"
ln -sfn /Applications "$CLOCK_STAGE/Applications"
cat > "$CLOCK_STAGE/Read Me.txt" <<'TEXT'
Musical Clock

Drag Musical Clock to Applications, then open it.
Right-click the circular clock or use its menu-bar icon for Settings & Demos.
Settings update the clock immediately. Demo buttons play on this app only.

The clock and its settings are bundled in the app. No Node, local server,
Tailscale, checkout or external drive is required after installation.
YouTube playback needs internet access. The clock itself works offline.

This local build is ad-hoc signed unless a Developer ID was supplied.
Public distribution without Gatekeeper warnings requires Apple notarization.
TEXT
hdiutil create -ov -volname 'Musical Clock' -srcfolder "$CLOCK_STAGE" -fs HFS+ -format UDZO "$CLOCK_DMG"
hdiutil verify "$CLOCK_DMG"
if [ -n "${CLOCK_SIGN_IDENTITY:-}" ]; then
 codesign --force --timestamp --sign "$CLOCK_SIGN_IDENTITY" "$CLOCK_DMG"
fi
if [ -n "${CLOCK_NOTARY_PROFILE:-}" ]; then
 [ -n "${CLOCK_SIGN_IDENTITY:-}" ] || { echo 'Notarization requires CLOCK_SIGN_IDENTITY.' >&2; exit 1; }
 xcrun notarytool submit "$CLOCK_DMG" --keychain-profile "$CLOCK_NOTARY_PROFILE" --wait
 xcrun stapler staple "$CLOCK_DMG"
 xcrun stapler validate "$CLOCK_DMG"
fi
ditto -c -k --sequesterRsrc --keepParent "$CLOCK_APP" "$CLOCK_BUILD/Musical-Clock-1.3.0-universal.zip"
echo "$CLOCK_DMG"
