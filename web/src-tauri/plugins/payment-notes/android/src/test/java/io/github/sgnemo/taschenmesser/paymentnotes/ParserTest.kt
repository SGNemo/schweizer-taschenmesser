package io.github.sgnemo.taschenmesser.paymentnotes

import io.github.sgnemo.taschenmesser.paymentnotes.parsers.Parsed
import io.github.sgnemo.taschenmesser.paymentnotes.parsers.PatternParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Rule 2 with invented texts: exact pattern or nothing; the merchant cleaned and cut. */
class ParserTest {
    private val p = Fixtures.demo

    @Test
    fun threeInventedTextsGiveTheValues() {
        assertEquals(Parsed(1290, "EUR", "Bäckerei Beispiel"), p.parse("Bäckerei Beispiel", "12,90 € mit Karte ••1234 bezahlt"))
        assertEquals(Parsed(1699, "EUR", "Buchladen Seitenweise"), p.parse("Buchladen Seitenweise", "16,99 € mit Karte ••9876 bezahlt"))
        assertEquals(Parsed(123456, "EUR", "Radladen Kette & Co"), p.parse("Radladen Kette & Co", "1.234,56 € mit Karte ••0001 bezahlt"))
        assertEquals(Parsed(500, "EUR", "Kiosk Ecke"), Fixtures.other.parse("Zahlung gesendet", "Du hast 5,00 € an Kiosk Ecke gesendet."))
    }

    @Test
    fun anAlteredTextIsNull() {
        assertNull(p.parse("Bäckerei Beispiel", "12,90 € mit Karte bezahlt"))
        assertNull(p.parse("Bäckerei Beispiel", "Erstattung: 12,90 € mit Karte ••1234 bezahlt"))
        assertNull(p.parse("Bäckerei Beispiel", "1234,5 € mit Karte ••1234 bezahlt"))
        assertNull(p.parse("Bäckerei Beispiel", "12.345,6 € mit Karte ••1234 bezahlt"))
        assertNull(p.parse("Bäckerei Beispiel", "0,00 € mit Karte ••1234 bezahlt"))
        assertNull(Fixtures.other.parse("Zahlung erhalten", "Du hast 5,00 € an Kiosk Ecke gesendet."))
    }

    @Test
    fun amountsAreIntegerCents() {
        assertEquals(1290L, PatternParser.amountMinor("12,90"))
        assertEquals(123456L, PatternParser.amountMinor("1.234,56"))
        assertEquals(123456L, PatternParser.amountMinor("1234,56"))
        assertNull(PatternParser.amountMinor("12,9"))
        assertNull(PatternParser.amountMinor("1.23,45"))
        assertEquals(1290L, PatternParser.amountMinor("12.90", decimalComma = false))
        assertNull(PatternParser.amountMinor("12,90", decimalComma = false))
    }

    @Test
    fun aLongMerchantIsCutTo60() {
        val long = "Feinkost und Feinbäckerei am Marktplatz der schönen Musterstadt Nord GmbH" + "x".repeat(10)
        val clean = NoteRules.cleanMerchant(long)
        assertEquals(60, clean.codePointCount(0, clean.length))
        assertEquals(long.take(60).trimEnd(), clean)
    }

    @Test
    fun controlAndBidiCharactersAreRemoved() {
        assertEquals("Bäckerei Beispiel", NoteRules.cleanMerchant("Bäcker\u0007ei Beispiel"))
        // An override that would show "Beispiel" reversed, and isolates around a name.
        assertEquals("Bäckerei Beispiel", NoteRules.cleanMerchant("Bäckerei \u202EBeispiel\u202C"))
        assertEquals("Kiosk Ecke", NoteRules.cleanMerchant("\u2066Kiosk\u2069 \u200BEcke\u200F"))
        assertEquals("Kiosk Ecke", NoteRules.cleanMerchant("  Kiosk\n\tEcke  "))
        assertEquals("", NoteRules.cleanMerchant("\u202E\u2066\u0000"))
    }

    @Test
    fun aMerchantMadeOfFormatCharactersIsNoSuggestion() {
        var stored: String? = null
        val queue = NoteQueue({ stored }, { stored = it })
        val intake = NoteIntake({ setOf("demo") }, queue, Fixtures.parsers)
        intake.posted(Fixtures.PKG, "\u202E\u2066", "12,90 € mit Karte ••1234 bezahlt", Fixtures.at(10), Fixtures.TODAY)
        assertEquals(emptyList<NoteEntry>(), queue.peek())
        intake.posted(Fixtures.PKG, "Bäckerei \u202EBeispiel", "12,90 € mit Karte ••1234 bezahlt", Fixtures.at(10), Fixtures.TODAY)
        assertEquals("Bäckerei Beispiel", queue.peek().single().merchant)
    }
}
