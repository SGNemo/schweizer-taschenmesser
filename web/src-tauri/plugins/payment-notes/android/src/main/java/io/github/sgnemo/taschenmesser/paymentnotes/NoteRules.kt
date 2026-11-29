package io.github.sgnemo.taschenmesser.paymentnotes

import io.github.sgnemo.taschenmesser.paymentnotes.parsers.AppParser
import io.github.sgnemo.taschenmesser.paymentnotes.parsers.Parsers
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * The pure rules of the payment notes (docs/rules/payment-notifications.md), without Android: the
 * allow-list check, the cleaning of a merchant name and the day of a notification. Run on a plain
 * JVM by `rules-test/` (CI job "Native shell").
 */
object NoteRules {
    /** A merchant name is cut to this many characters (after cleaning). */
    const val MERCHANT_MAX = 60

    /**
     * Rule 1. `true` only when `pkg` is the posting package of an app the user ticked, and that app has a
     * parser. A shared system package is never allowed, whatever the list says.
     */
    fun allowed(pkg: String?, ticked: Set<String>, parsers: List<AppParser> = Parsers.ALL): Boolean {
        if (pkg == null || ticked.isEmpty() || pkg in Parsers.SHARED_SYSTEM) return false
        return parsers.any { it.pkg == pkg && it.app in ticked }
    }

    /** The parser of an allowed package (call only after [allowed]). */
    fun parserFor(pkg: String, parsers: List<AppParser> = Parsers.ALL): AppParser? =
        parsers.firstOrNull { it.pkg == pkg }

    /**
     * Rule 2. Control characters and Unicode format characters (bidi overrides and isolates, zero-width
     * marks) are removed, runs of white space become one space, and the name is cut to 60 characters
     * (by code point, never inside a pair). Empty when nothing is left.
     */
    fun cleanMerchant(raw: String): String {
        val out = StringBuilder()
        var space = false
        var i = 0
        while (i < raw.length) {
            val cp = raw.codePointAt(i)
            i += Character.charCount(cp)
            val type = Character.getType(cp)
            if (type == Character.CONTROL.toInt() && !Character.isWhitespace(cp)) continue
            if (type == Character.FORMAT.toInt()) continue
            if (Character.isWhitespace(cp) || Character.isSpaceChar(cp)) {
                space = out.isNotEmpty()
                continue
            }
            if (space) out.append(' ')
            space = false
            out.appendCodePoint(cp)
        }
        val text = out.toString()
        val n = text.codePointCount(0, text.length)
        return if (n <= MERCHANT_MAX) text else text.substring(0, text.offsetByCodePoints(0, MERCHANT_MAX)).trimEnd()
    }

    /** The local day (`YYYY-MM-DD`) of a moment in milliseconds. */
    fun dayOf(ms: Long, zone: TimeZone = TimeZone.getDefault()): String =
        SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).apply { timeZone = zone }.format(Date(ms))
}
