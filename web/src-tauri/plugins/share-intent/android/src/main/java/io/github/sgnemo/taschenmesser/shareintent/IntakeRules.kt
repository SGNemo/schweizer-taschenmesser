package io.github.sgnemo.taschenmesser.shareintent

import java.io.File
import java.io.InputStream
import java.io.OutputStream

/**
 * The checks a shared bank file passes before anything of it is read (finance, package 4b;
 * CONCEPT-INTAKE §1, §3). Plain JVM, no Android type, so the unit tests run on any machine
 * (`IntakeRulesTest`). The same limits as the web app's `checkFile.ts`.
 */
internal object IntakeRules {
    /** Largest file that is copied: 5 MB. */
    const val MAX_BYTES: Long = 5L * 1024 * 1024

    /** The extensions a bank export has, also for `application/octet-stream`. */
    private val EXTENSIONS = listOf(".csv", ".xml", ".ofx", ".qif")

    /** Every application id Nemo ships under starts with this (stable and the Dev-Preview `.dev`). */
    private const val OWN_PREFIX = "io.github.sgnemo.taschenmesser"

    /**
     * Only a `content://` URI another app's provider serves. `file://` (a path any app could name,
     * maybe into Nemo's own private folder) and URIs of Nemo's own providers are dropped.
     */
    fun acceptUri(scheme: String?, authority: String?, ownPackage: String): Boolean {
        if (scheme != "content") return false
        val auth = authority?.lowercase() ?: return false
        if (auth.isBlank()) return false
        // An authority may list several, separated by ';'.
        return auth.split(';').none { a ->
            val own = ownPackage.lowercase()
            a == own || a.startsWith("$own.") || a == OWN_PREFIX || a.startsWith("$OWN_PREFIX.")
        }
    }

    /** A bank file by its name: a fitting extension after something. */
    fun fittingName(name: String?): Boolean {
        val n = name?.lowercase() ?: return false
        return EXTENSIONS.any { n.length > it.length && n.endsWith(it) }
    }

    /** What the provider says about the size: unknown passes here, the copy counts. */
    fun sizeAllowed(size: Long?): Boolean = size == null || size in 0..MAX_BYTES

    /** The shown name: the last path part only, without control characters, at most 120 chars. */
    fun cleanName(name: String?): String {
        val last = (name ?: "").substringAfterLast('/').substringAfterLast('\\')
        return last.filter { !it.isISOControl() }.take(120)
    }

    /**
     * Copies at most [max] bytes; `false` (and the caller deletes the partial copy) when the stream
     * holds more – a provider that said nothing, or the wrong size, about the file.
     */
    fun copyLimited(input: InputStream, output: OutputStream, max: Long = MAX_BYTES): Boolean {
        val buf = ByteArray(64 * 1024)
        var total = 0L
        while (true) {
            val n = input.read(buf)
            if (n < 0) return true
            total += n
            if (total > max) return false
            output.write(buf, 0, n)
        }
    }

    /** Whether [path] is a file directly inside [dir] (after resolving `..` and links). */
    fun insideDir(path: String, dir: File): Boolean {
        val file = File(path)
        val real = try {
            file.canonicalFile
        } catch (_: Exception) {
            return false
        }
        val base = try {
            dir.canonicalFile
        } catch (_: Exception) {
            return false
        }
        return real.parentFile == base
    }
}
