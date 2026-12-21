#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${YQXYY_ANDROID_RELEASE_PKCS12_B64:?Permanent Android keystore secret is required}"
: "${YQXYY_ANDROID_RELEASE_PASSWORD:?Permanent Android keystore password is required}"
umask 077
scratch="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/yqxyy-sign.XXXXXXXX")"
trap 'rm -rf -- "$scratch"' EXIT
export YQXYY_RELEASE_STORE="$scratch/yqxyy-release.p12"
export YQXYY_RELEASE_PASSWORD="$YQXYY_ANDROID_RELEASE_PASSWORD"
printf '%s' "$YQXYY_ANDROID_RELEASE_PKCS12_B64" | base64 --decode > "$YQXYY_RELEASE_STORE"
unset YQXYY_ANDROID_RELEASE_PKCS12_B64 YQXYY_ANDROID_RELEASE_PASSWORD
keytool -exportcert -storetype PKCS12 -keystore "$YQXYY_RELEASE_STORE" -storepass:env YQXYY_RELEASE_PASSWORD -alias yqxyy-release > "$scratch/cert.der"
expected="$(tr -d '\r\n' < android/release-cert.sha256)"
actual="$(sha256sum "$scratch/cert.der" | cut -d' ' -f1)"
[[ "$expected" =~ ^[a-f0-9]{64}$ && "$actual" == "$expected" ]] || {
  echo 'The GitHub secret does not match the pinned Android signing certificate.' >&2
  exit 1
}
bash android/build-slim.sh "$@"
