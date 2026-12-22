#!/bin/bash
# Build and sign a release: scripts/sign-release.sh [abi,abi]
#
# FinX up to 1.1.0 was signed with the public Expo debug key. This signs with a private key and adds
# the "lineage", a proof made with the old key, so Android 9 and newer accept it as a normal update
# and afterwards refuse the old key. Android 7 and 8 cannot change keys and still get the old one.
# Every later release needs the same key and lineage. If they are lost, nobody can update any more.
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
"$SIGN" sign --out "$OUT" --lineage "$KEYS/lineage" --rotation-min-sdk-version 28 --v4-signing-enabled false \
  --ks android/app/debug.keystore --ks-pass pass:android \
  --next-signer --ks "$KEYS/finx.p12" --ks-pass env:FINX_KEY_PASS \
  android/app/build/outputs/apk/release/app-release.apk
"$SIGN" verify --min-sdk-version 28 --print-certs "$OUT" | grep -q 'CN=FinX' || { echo 'Not signed with the private key'; exit 1; }
echo "Signed: $OUT"
