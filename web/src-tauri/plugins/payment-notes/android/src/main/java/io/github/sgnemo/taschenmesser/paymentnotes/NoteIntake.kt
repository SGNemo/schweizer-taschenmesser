package io.github.sgnemo.taschenmesser.paymentnotes

import io.github.sgnemo.taschenmesser.paymentnotes.parsers.AppParser
import io.github.sgnemo.taschenmesser.paymentnotes.parsers.Parsers

/**
 * What the listener does with one notification, without Android (rules 1, 2 and 8). The allow-list
 * check comes first; only for a ticked app the parser reads title and text, which go nowhere else:
 * they are not stored, not logged and not returned. Only the parser's three values reach the queue.
 */
class NoteIntake(
    private val ticked: () -> Set<String>,
    private val queue: NoteQueue,
    private val parsers: List<AppParser> = Parsers.ALL,
) {
    /** `true` when a suggestion was queued. */
    fun posted(pkg: String?, title: CharSequence?, text: CharSequence?, postedAt: Long, today: String): Boolean {
        if (!NoteRules.allowed(pkg, ticked(), parsers)) return false
        val parser = NoteRules.parserFor(pkg!!, parsers) ?: return false
        val parsed = parser.parse(title?.toString() ?: "", text?.toString() ?: "") ?: return false
        val merchant = NoteRules.cleanMerchant(parsed.merchant)
        if (merchant.isEmpty()) return false
        val day = NoteRules.dayOf(postedAt)
        // A notification of a day in the future (a wrong clock) or older than the queue keeps is no suggestion.
        if (day > today || day < NoteQueue.daysBefore(today, NoteQueue.KEEP_DAYS)) return false
        return queue.offer(parser.app, parsed, merchant, postedAt, day, today)
    }
}
