#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
test -n "${YQXYY_RELEASE_STORE:-}" && test -s "$YQXYY_RELEASE_STORE" && test -n "${YQXYY_RELEASE_PASSWORD:-}" || {
  echo 'Official APK builds require the permanent signing key; debug fallback is disabled.' >&2
  exit 1
}
node scripts/build-android-slim.cjs
python3 android/optimize-bundled-artwork.py android/app/src/main/assets/site
cd android
gradle --no-daemon --stacktrace assembleSlim -PbuildSha="$(git rev-parse HEAD)"
apk=app/build/outputs/apk/slim/app-slim.apk
expected=$(tr -d '\r\n' < release-cert.sha256)
[[ "$expected" =~ ^[a-f0-9]{64}$ ]]
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}/build-tools/35.0.0"
actual=$("$sdk/apksigner" verify --print-certs "$apk" | awk '/^Signer #[0-9]+ certificate SHA-256 digest: /{print $NF}')
[[ "$actual" == "$expected" ]] || { echo 'Official APK signing certificate mismatch.' >&2; exit 1; }
python3 apk-size-audit.py app/build/outputs/apk/slim/app-slim.apk "$@"
