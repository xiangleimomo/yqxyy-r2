#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/build-android-slim.cjs
bash android/prepare-pure.sh
cd android
gradle --no-daemon --stacktrace assembleSlim -PbuildSha="$(git rev-parse HEAD)"
python3 apk-size-audit.py app/build/outputs/apk/slim/app-slim.apk "$@"
