// The payment-notes plugin's pure rules (allow-list, parsers, queue) and source checks on a plain JVM: no
// Android SDK needed, so CI (job "Native shell") and any machine with Gradle run them. The Android build
// ignores this folder.
rootProject.name = "payment-notes-rules"
