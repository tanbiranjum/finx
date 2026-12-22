#!/bin/bash
# Build and sign a release: scripts/sign-release.sh [abi,abi]
#
# Signed only with the private key. Every later release needs the same key: if it or its password is
# lost, nobody can update any more.
set -euo pipefail
cd "$(dirname "$0")/.."
KEYS="${FINX_KEYS:-$HOME/.finx-signing}"
export ANDROID_HOME="${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}"
FINX_KEY_PASS="${FINX_KEY_PASS:-$(security find-generic-password -s finx-signing -w)}"
export FINX_KEY_PASS
SIGN="$ANDROID_HOME/build-tools/36.0.0/apksigner"

bunx expo prebuild --platform android --no-install
(cd android && NODE_ENV=production ./gradlew :app:assembleRelease --max-workers=4 \
  ${1:+-PreactNativeArchitectures=$1})

mkdir -p dist
OUT="dist/finx-$(bun -p 'require("./app.json").expo.version').apk"
"$SIGN" sign --out "$OUT" --v4-signing-enabled false --ks "$KEYS/finx.p12" --ks-pass env:FINX_KEY_PASS \
  android/app/build/outputs/apk/release/app-release.apk
CERTS=$("$SIGN" verify --min-sdk-version 24 --print-certs "$OUT")
if ! grep -q 'CN=FinX' <<<"$CERTS" || grep -q 'Android Debug' <<<"$CERTS"; then
  echo 'Not signed with only the private key'
  exit 1
fi
echo "Signed: $OUT"
