package io.github.sgnemo.taschenmesser.apkinstaller

import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.security.MessageDigest

/**
 * What a downloaded update must pass before it is kept and before it reaches the system installer.
 * Android-free, so `rules-test` runs it on a plain JVM. A refusal is the error text of the command.
 */
internal object UpdateRules {
    const val MAX_APK_BYTES = 300L * 1024 * 1024

    class Copied(val size: Long, val sha256: String)

    /** Copies [input] to [output] and hashes it on the way; stops as soon as more than [max] bytes came. */
    fun copyHashed(
        input: InputStream,
        output: OutputStream,
        max: Long = MAX_APK_BYTES,
        onProgress: (Long) -> Unit = {},
    ): Copied {
        val digest = MessageDigest.getInstance("SHA-256")
        val buffer = ByteArray(64 * 1024)
        var size = 0L
        while (true) {
            val read = input.read(buffer)
            if (read < 0) break
            size += read
            if (size > max) throw IllegalStateException("file too large")
            digest.update(buffer, 0, read)
            output.write(buffer, 0, read)
            onProgress(size)
        }
        return Copied(size, digest.digest().joinToString("") { "%02x".format(it) })
    }

    /** Null when the file is the expected one. Without an expected checksum nothing is ever accepted. */
    fun checksumProblem(expected: String?, actual: String): String? {
        val wanted = expected?.trim()?.lowercase()
        return when {
            wanted.isNullOrEmpty() -> "sha256-missing"
            wanted != actual -> "sha256-mismatch"
            else -> null
        }
    }

    /** Only a file inside [updatesDir] (links and `..` resolved) may be installed. */
    fun isUpdateFile(file: File, updatesDir: File): Boolean =
        file.canonicalPath.startsWith(updatesDir.canonicalPath + File.separator) && file.isFile

    /** Null when the APK carries exactly this app's package name ([archive] is null for an unreadable file). */
    fun packageProblem(archive: String?, own: String): String? =
        if (archive == own) null else "wrong-app: ${archive ?: "unreadable"}"
}
