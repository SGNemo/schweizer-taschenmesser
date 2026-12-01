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

    /** Files one share may hand to the device exchange (package 3); more are left out and said so. */
    const val MAX_EXCHANGE = 20

    /** Largest single file the exchange sends (the wire's offer limit, 4 GB). */
    const val MAX_EXCHANGE_FILE: Long = 4L * 1024 * 1024 * 1024

    /** The types the bank intake owns as before package 3 (`text/plain` is read as text or a bank file). */
    private val BANK_TYPES = setOf(
        "text/plain",
        "text/csv",
        "text/comma-separated-values",
        "application/xml",
        "text/xml",
        "application/x-ofx",
        "application/octet-stream",
    )

    /**
     * A single `ACTION_SEND` stream of this type goes to the device exchange (package 3): images and every
     * other file type, but not the types a bank file or a text share comes as – those stay with the bank
     * intake and the text share as built. `ACTION_SEND_MULTIPLE` always goes to the exchange.
     */
    fun forExchange(type: String?): Boolean {
        val t = type?.lowercase()?.substringBefore(';')?.trim() ?: return true
        return t !in BANK_TYPES
    }

    /** Types any app may send any file as, a bank export among them (package 4). */
    private val GENERIC_TYPES = setOf("application/octet-stream", "application/xml", "text/xml")

    /** Whether a single shared stream has one of the [GENERIC_TYPES] (its name decides where it goes). */
    fun genericType(type: String?): Boolean =
        type?.lowercase()?.substringBefore(';')?.trim() in GENERIC_TYPES

    /**
     * A single shared file of a generic type whose name is no bank export (package 4): it goes to the device
     * exchange instead of the bank intake's „kenne ich nicht“ line. A fitting name stays with the bank intake,
     * every other type as built.
     */
    fun exchangeInstead(type: String?, name: String?): Boolean = genericType(type) && !fittingName(name)

    /** The name kept beside an exchange copy: no control characters, at most 255 bytes UTF-8, never half a character. */
    fun fitName(name: String?): String {
        val clean = (name ?: "").filter { !it.isISOControl() }
        val out = StringBuilder()
        var bytes = 0
        var i = 0
        while (i < clean.length) {
            val cp = clean.codePointAt(i)
            val n = String(Character.toChars(cp)).toByteArray(Charsets.UTF_8).size
            if (bytes + n > 255) break
            out.appendCodePoint(cp)
            bytes += n
            i += Character.charCount(cp)
        }
        return out.toString()
    }

    /** Whether [file] lies inside [root] (canonical, links resolved), never [root] itself. */
    fun insideTree(file: File, root: File): Boolean {
        val f = try {
            file.canonicalPath
        } catch (_: Exception) {
            return false
        }
        val r = try {
            root.canonicalPath
        } catch (_: Exception) {
            return false
        }
        return f.startsWith(r + File.separator)
    }

    /** The folder Rust names for exchange copies: `exchange-out` inside the app's cache, nothing else. */
    fun exchangeDir(dir: File, cache: File): Boolean {
        if (dir.name != "exchange-out" || !insideTree(dir, cache)) return false
        return try {
            dir.canonicalFile.parentFile == cache.canonicalFile
        } catch (_: Exception) {
            false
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
