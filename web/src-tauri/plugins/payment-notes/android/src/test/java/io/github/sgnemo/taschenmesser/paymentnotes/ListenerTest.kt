package io.github.sgnemo.taschenmesser.paymentnotes

import io.github.sgnemo.taschenmesser.paymentnotes.Fixtures.PKG
import io.github.sgnemo.taschenmesser.paymentnotes.Fixtures.TODAY
import io.github.sgnemo.taschenmesser.paymentnotes.Fixtures.at
import io.github.sgnemo.taschenmesser.paymentnotes.parsers.Parsers
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Rule 1: the allow-list first; rule 2: an unknown text yields nothing. */
class ListenerTest {
    private var stored: String? = null
    private val queue = NoteQueue({ stored }, { stored = it })
    private var ticked = setOf("demo")
    private val intake = NoteIntake({ ticked }, queue, Fixtures.parsers)

    @Test
    fun foreignPackageYieldsNothing() {
        // A chat app whose text looks exactly like a payment: not on the list, so it is never read.
        assertFalse(intake.posted("com.example.chat", "Bäckerei Beispiel", "12,90 € mit Karte ••1234 bezahlt", at(10), TODAY))
        assertFalse(intake.posted(null, "Bäckerei Beispiel", "12,90 € mit Karte ••1234 bezahlt", at(10), TODAY))
        assertTrue(queue.peek().isEmpty())
    }

    @Test
    fun aListedButUntickedAppYieldsNothing() {
        assertFalse(intake.posted(Fixtures.OTHER_PKG, "Zahlung gesendet", "Du hast 5,00 € an Kiosk Ecke gesendet.", at(10), TODAY))
        assertTrue(queue.peek().isEmpty())
    }

    @Test
    fun nothingIsTickedByDefault() {
        ticked = emptySet()
        assertFalse(intake.posted(PKG, "Bäckerei Beispiel", "12,90 € mit Karte ••1234 bezahlt", at(10), TODAY))
        assertTrue(queue.peek().isEmpty())
    }

    @Test
    fun aSharedSystemPackageIsNeverAllowed() {
        val viaPlay = io.github.sgnemo.taschenmesser.paymentnotes.parsers.PatternParser(
            "play", "com.google.android.gms", Regex("(?<merchant>.+)"), Regex("(?<amount>[\\d.,]+) €"), "EUR",
        )
        assertFalse(NoteRules.allowed("com.google.android.gms", setOf("play"), listOf(viaPlay)))
        for (shared in Parsers.SHARED_SYSTEM) assertTrue(Parsers.ALL.none { it.pkg == shared })
    }

    @Test
    fun aTickedAppsPaymentBecomesThreeValues() {
        assertTrue(intake.posted(PKG, "Bäckerei Beispiel", "12,90 € mit Karte ••1234 bezahlt", at(10), TODAY))
        assertEquals(listOf(NoteEntry("demo", 1290, "EUR", "Bäckerei Beispiel", TODAY)), queue.peek())
    }

    @Test
    fun anUnmatchedTextOfATickedAppYieldsNothing() {
        for (text in listOf(
            "Du hast 12,90 € erhalten",
            "12,90 € mit Karte ••1234 bezahlt. Jetzt Punkte sammeln!",
            "12,9 € mit Karte ••1234 bezahlt",
            "12,90 USD mit Karte ••1234 bezahlt",
            "",
        )) {
            assertFalse(text, intake.posted(PKG, "Bäckerei Beispiel", text, at(10), TODAY))
        }
        assertTrue(queue.peek().isEmpty())
    }
}
