// The apk-installer plugin's rules (ReleaseHosts.kt, UpdateRules.kt) on a plain JVM: no Android SDK needed, so CI
// (job "Native shell") and any machine with Gradle run them. The Android build ignores this folder.
rootProject.name = "apk-installer-rules"
