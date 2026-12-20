#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
family="${1:?Specify iPhone or iPad}"
[[ "$family" == "iPhone" || "$family" == "iPad" ]]
deviceID=$(xcrun simctl list devices available -j | python3 -c '
import json, sys
devices = json.load(sys.stdin)["devices"]
print(next(d["udid"] for key in reversed(sorted(devices)) if "iOS-" in key
           for d in devices[key] if d["name"].startswith(sys.argv[1])))' "$family")
echo "Starting $family simulator"
test -f ios/build/YQXYY-Simulator.app.zip
dir=$(mktemp -d)
ditto -x -k ios/build/YQXYY-Simulator.app.zip "$dir"
trap 'xcrun simctl shutdown "$deviceID" >/dev/null 2>&1 || true' EXIT
xcrun simctl bootstatus "$deviceID" -b
xcrun simctl install "$deviceID" "$dir/YQXYY.app"
bundle=com.yqxyy.english
xcrun simctl launch "$deviceID" "$bundle" -AppleLanguages '(zh-Hans)' -AppleLocale zh_CN
sleep 12
xcrun simctl spawn "$deviceID" launchctl list | grep -F "$bundle" | grep -E '^[[:space:]]*[0-9]+'
xcrun simctl io "$deviceID" screenshot "ios/build/$family.png"
if [[ "${CHECK_LESSON:-0}" == 1 ]]; then
  result="$(xcrun simctl get_app_container "$deviceID" "$bundle" data)/tmp/lesson-check.txt"
  xcrun simctl launch --terminate-running-process "$deviceID" "$bundle" -YQXYYCheckLesson
  previous=""
  for ((i=0; i<90; i++)); do
    state=$(cat "$result" 2>/dev/null || true)
    if [[ "$state" != "$previous" ]]; then
      echo "$state"
      previous="$state"
    fi
    if [[ "$state" == PASS* ]]; then echo "$state" > ios/build/playback-test.txt; exit 0; fi
    if [[ "$state" == FAIL* ]]; then exit 1; fi
    sleep 2
  done
  echo "Guest lesson playback did not finish in time."
  exit 1
fi
