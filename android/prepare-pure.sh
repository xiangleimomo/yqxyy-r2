#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git clone --quiet https://github.com/yearzen1/bilibili-pure-apk.git "$tmp/upstream"
git -C "$tmp/upstream" checkout --quiet --detach d8d98dd3ea3b7b9016d8106a509ee7be6af0224f
test "$(git -C "$tmp/upstream" rev-parse HEAD)" = "d8d98dd3ea3b7b9016d8106a509ee7be6af0224f"
rm -rf pure-engine
cp -a "$tmp/upstream/app" pure-engine
python3 - <<'PY'
from pathlib import Path
p=Path('pure-engine/build.gradle.kts')
s=p.read_text().replace('com.android.application','com.android.library')
s=s.replace('    compileSdk = 34','    compileSdk = 35')
s=s.replace('        applicationId = "com.bilibili.pure"\n','').replace('        targetSdk = 34\n','')
s=s.replace('        versionCode = 10800\n        versionName = "1.8.0"','        buildConfigField("String", "VERSION_NAME", "\\"1.8.0\\"")\n        buildConfigField("int", "VERSION_CODE", "10800")\n        buildConfigField("String", "APPLICATION_ID", "\\"com.yqxyy.english\\"")')
s=s.replace('            isMinifyEnabled = true','            isMinifyEnabled = false')
p.write_text(s)
Path('pure-engine/src/main/AndroidManifest.xml').write_text('<manifest xmlns:android="http://schemas.android.com/apk/res/android" />\n')
PY
mkdir -p app/src/main/assets
cp "$tmp/upstream/LICENSE" app/src/main/assets/BILIPURE_LICENSE.txt
