package io.github.sgnemo.taschenmesser.paymentnotes

import io.github.sgnemo.taschenmesser.paymentnotes.parsers.Parsed

/** One waiting suggestion: the three values, the currency and the source app. Never any text of the notification. */
data class NoteEntry(
    val app: String,
    val amountMinor: Long,
    val currency: String,
    val merchant: String,
    /** `YYYY-MM-DD`, local. */
    val day: String,
    val maybeSame: Boolean = false,
)

/**
 * The plugin's small private queue (rules 5 and 8), without Android: [load] and [save] are the
 * plugin-private preferences on the phone and a variable in the tests. At most [MAX] entries (the
 * oldest go first), none older than [KEEP_DAYS] days; emptied on switch-off.
 *
 * Rule 8 in memory only: a payment of the same amount on the same day from another app within
 * [SAME_MS] is the same payment and is dropped; a later one stays and is marked `maybeSame`.
 */
class NoteQueue(private val load: () -> String?, private val save: (String) -> Unit) {
    private class Seen(val app: String, val amountMinor: Long, val day: String, val at: Long)

    private val lock = Any()
    private val seen = ArrayList<Seen>()

    /** Adds a parsed payment; `false` when it was the same payment as one just seen from another app. */
    fun offer(app: String, parsed: Parsed, merchant: String, postedAt: Long, day: String, today: String): Boolean =
        synchronized(lock) {
            seen.removeAll { postedAt - it.at > DAY_MS || it.at - postedAt > DAY_MS }
            val twins = seen.filter { it.app != app && it.amountMinor == parsed.amountMinor && it.day == day }
            if (twins.any { kotlin.math.abs(postedAt - it.at) <= SAME_MS }) return false
            seen.add(Seen(app, parsed.amountMinor, day, postedAt))
            val entry = NoteEntry(app, parsed.amountMinor, parsed.currency, merchant, day, twins.isNotEmpty())
            val kept = fresh(read(), today) + entry
            write(kept.takeLast(MAX))
            true
        }

    /** Every waiting entry (not older than 14 days), and the queue is empty afterwards. */
    fun take(today: String): List<NoteEntry> = synchronized(lock) {
        val out = fresh(read(), today)
        write(emptyList())
        out
    }

    /** Drops the waiting entries of one app (unticked). */
    fun clearApp(app: String) = synchronized(lock) {
        write(read().filter { it.app != app })
        seen.removeAll { it.app == app }
    }

    /** Switch-off: nothing is left. */
    fun clear() = synchronized(lock) {
        write(emptyList())
        seen.clear()
    }

    /** The stored entries (for the tests: the stored form holds only these fields). */
    fun peek(): List<NoteEntry> = synchronized(lock) { read() }

    private fun fresh(list: List<NoteEntry>, today: String): List<NoteEntry> {
        val oldest = daysBefore(today, KEEP_DAYS)
        return list.filter { it.day >= oldest && it.day <= today }
    }

    private fun read(): List<NoteEntry> =
        (load() ?: "").split(REC).filter { it.isNotEmpty() }.mapNotNull(::decode)

    private fun write(list: List<NoteEntry>) = save(list.joinToString(REC) { encode(it) })

    companion object {
        const val MAX = 50
        const val KEEP_DAYS = 14
        const val SAME_MS = 10L * 60 * 1000
        private const val DAY_MS = 24L * 60 * 60 * 1000

        // Separators no stored value can hold: the merchant is cleaned of control characters, the rest are ids,
        // digits and dates.
        private const val REC = "\u001E"
        private const val UNIT = "\u001F"

        private fun encode(e: NoteEntry) =
            listOf(e.app, e.amountMinor.toString(), e.currency, e.merchant, e.day, if (e.maybeSame) "1" else "0")
                .joinToString(UNIT)

        private fun decode(s: String): NoteEntry? {
            val f = s.split(UNIT)
            if (f.size != 6) return null
            val amount = f[1].toLongOrNull() ?: return null
            if (!Regex("""\d{4}-\d{2}-\d{2}""").matches(f[4])) return null
            return NoteEntry(f[0], amount, f[2], f[3], f[4], f[5] == "1")
        }

        /** `YYYY-MM-DD` minus `n` days (calendar arithmetic in UTC, independent of the zone). */
        fun daysBefore(day: String, n: Int): String {
            val c = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("UTC"))
            c.clear()
            val (y, m, d) = day.split("-").map { it.toInt() }
            c.set(y, m - 1, d)
            c.add(java.util.Calendar.DAY_OF_MONTH, -n)
            return "%04d-%02d-%02d".format(
                java.util.Locale.ROOT,
                c.get(java.util.Calendar.YEAR),
                c.get(java.util.Calendar.MONTH) + 1,
                c.get(java.util.Calendar.DAY_OF_MONTH),
            )
        }
    }
}
