// The share plugin's pure file checks (IntakeRules.kt) on a plain JVM: no Android SDK needed, so CI
// (job "Native shell") and any machine with Gradle run them. The Android build ignores this folder.
rootProject.name = "share-intent-rules"
