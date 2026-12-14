package io.github.sgnemo.taschenmesser.paymentnotes.parsers

/** What a parser takes out of a notification: the amount (cents), its currency and the merchant. */
data class Parsed(val amountMinor: Long, val currency: String, val merchant: String)

/**
 * One app of Nemo's list: its id (as the web app names it), the package that posts its payment
 * notifications, and the one function that reads title and text. `null` when the text is not exactly
 * one of the app's known payment texts – never a guess.
 */
interface AppParser {
    val app: String
    val pkg: String
    fun parse(title: String, text: String): Parsed?
}

/**
 * The usual shape: one pattern for the title and one for the text, matched in full (`matchEntire`),
 * with named groups `amount` and `merchant` in either of them. The amount must be written exactly as
 * `12,90` or `1.234,56` (German) – or `12.90` / `1,234.56` with [decimalComma] false – and the
 * currency must be the one the pattern names; anything else yields nothing.
 */
class PatternParser(
    override val app: String,
    override val pkg: String,
    private val title: Regex,
    private val text: Regex,
    private val currency: String,
    private val decimalComma: Boolean = true,
) : AppParser {
    override fun parse(title: String, text: String): Parsed? {
        val t = this.title.matchEntire(title.trim()) ?: return null
        val x = this.text.matchEntire(text.trim()) ?: return null
        val amount = group(t, x, "amount") ?: return null
        val merchant = group(t, x, "merchant") ?: return null
        val minor = amountMinor(amount, decimalComma) ?: return null
        if (minor <= 0) return null
        return Parsed(minor, currency, merchant)
    }

    private fun group(a: MatchResult, b: MatchResult, name: String): String? =
        runCatching { a.groups[name]?.value }.getOrNull()
            ?: runCatching { b.groups[name]?.value }.getOrNull()

    companion object {
        private val COMMA = Regex("""\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2}""")
        private val POINT = Regex("""\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2}""")

        /** "1.234,56" → 123456; anything not written exactly so → `null`. */
        fun amountMinor(s: String, decimalComma: Boolean = true): Long? {
            val pattern = if (decimalComma) COMMA else POINT
            if (!pattern.matches(s)) return null
            val digits = s.filter { it.isDigit() }
            if (digits.length > 12) return null
            return digits.toLongOrNull()
        }
    }
}
