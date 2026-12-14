import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    kotlin("jvm") version "2.2.20"
}

// One bytecode level for Java and Kotlin, whatever JDK runs Gradle (the CI runner's is newer than Kotlin knows).
java {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
    }
}

repositories {
    mavenCentral()
}

dependencies {
    testImplementation("junit:junit:4.13.2")
}

val pkg = "io/github/sgnemo/taschenmesser/paymentnotes"

sourceSets {
    main {
        // Only the Android-free files; the listener and the plugin need the SDK.
        kotlin.setSrcDirs(emptyList<String>())
        kotlin.srcDir(layout.buildDirectory.dir("rules-src"))
    }
    test {
        kotlin.setSrcDirs(listOf("../src/test/java"))
    }
}

val copyRules by tasks.registering(Copy::class) {
    from("../src/main/java/$pkg") {
        include("NoteRules.kt", "NoteQueue.kt", "NoteIntake.kt", "parsers/**")
    }
    into(layout.buildDirectory.dir("rules-src/$pkg"))
}
tasks.named("compileKotlin") { dependsOn(copyRules) }

tasks.test {
    // The source test reads the plugin's Kotlin files relative to `android/`.
    workingDir = file("..")
}
