# Conservative first pass: shrink and optimize, but preserve class names.
-dontobfuscate
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
# Keep model/reflection rules from the pinned Pure engine via build.gradle.
