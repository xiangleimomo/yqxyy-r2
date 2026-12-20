#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
out="${RUNNER_TEMP:-${TMPDIR:-/tmp}}/YQXYY-$(date +%s)-$$"
mkdir -p "$out" ios/build
echo "Output: $out"
xcodebuild -version
plutil -lint ios/English/Info.plist ios/YQXYY.xcodeproj/project.pbxproj
node --check ios/English/StudyBridge.js
xcrun swiftc ios/English/Lesson.swift ios/Tests/LessonTests.swift -o "$out/LessonTests"
"$out/LessonTests"
args=(-project ios/YQXYY.xcodeproj -scheme YQXYY -derivedDataPath "$out/derived")
xcodebuild "${args[@]}" -configuration Debug -destination 'generic/platform=iOS Simulator' \
    ARCHS="$(uname -m)" ONLY_ACTIVE_ARCH=YES -quiet build
xcodebuild "${args[@]}" -configuration Release -destination 'generic/platform=iOS' \
    CODE_SIGNING_ALLOWED=NO -quiet build
products="$out/derived/Build/Products"
sim="$products/Debug-iphonesimulator/YQXYY.app"
device="$products/Release-iphoneos/YQXYY.app"
for app in "$sim" "$device"; do
  test -f "$app/Assets.car"
  test -s "$app/StudyBridge.js"
  test -x "$app/YQXYY"
  test "$(plutil -extract CFBundleShortVersionString raw "$app/Info.plist")" = '1.0.0'
  file "$app/YQXYY"
done
ditto -c -k --keepParent "$sim" ios/build/YQXYY-Simulator.app.zip
ditto -c -k --keepParent "$device" ios/build/YQXYY-unsigned-iphoneos.app.zip
if [[ "${RUN_SIMULATORS:-0}" == 1 ]]; then
  for family in iPhone iPad; do
    deviceID=$(xcrun simctl list devices available -j | python3 -c '
import json, sys
devices = json.load(sys.stdin)["devices"]
print(next(d["udid"] for key in reversed(sorted(devices)) if "iOS-" in key
           for d in devices[key] if d["name"].startswith(sys.argv[1])))' "$family")
    echo "Starting $family simulator"
    xcrun simctl bootstatus "$deviceID" -b
    xcrun simctl install "$deviceID" "$sim"
    xcrun simctl launch "$deviceID" com.yqxyy.english
    sleep 12
    xcrun simctl spawn "$deviceID" launchctl list | grep -F 'com.yqxyy.english' | grep -E '^[0-9]+'
    xcrun simctl io "$deviceID" screenshot "ios/build/$family.png"
    xcrun simctl shutdown "$deviceID"
  done
fi
