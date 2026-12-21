package io.github.sgnemo.taschenmesser.homewidgets

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class WidgetRulesTest {
    @Test
    fun keepsAPlainLine() {
        assertEquals("09:00 · Arzt", WidgetRules.clean("09:00 · Arzt"))
    }

    @Test
    fun oneLineWithoutControlOrDirectionCharacters() {
        assertEquals("Steuer abgeben", WidgetRules.clean("  Steuer\nab\u202Egeben\t"))
        assertEquals("", WidgetRules.clean(null))
    }

    @Test
    fun cutsLongTextWithAnEllipsis() {
        val out = WidgetRules.clean("a".repeat(200))
        assertEquals(WidgetRules.MAX_CHARS, out.length)
        assertTrue(out.endsWith("…"))
    }

    @Test
    fun neverEndsOnHalfAnEmoji() {
        val text = "a".repeat(WidgetRules.MAX_CHARS - 2) + "\uD83D\uDE00" + "bbbb"
        val out = WidgetRules.clean(text)
        assertTrue(out.endsWith("…"))
        assertTrue(!Character.isHighSurrogate(out[out.length - 2]))
    }

    @Test
    fun atMostFourLinesAndNoBlankOnes() {
        val out = WidgetRules.lines(listOf("eins", " ", "zwei", "drei", "vier", "fünf"))
        assertEquals(listOf("eins", "zwei", "drei", "vier"), out)
        assertEquals(emptyList<String>(), WidgetRules.lines(null))
    }

    @Test
    fun onlyTheFixedScreensHaveARequestCode() {
        assertEquals(0, WidgetRules.requestCode("capture"))
        assertEquals(3, WidgetRules.requestCode("search"))
        assertEquals(-1, WidgetRules.requestCode("https://example.org"))
        assertEquals(-1, WidgetRules.requestCode("today"))
    }

    @Test
    fun theSnapshotIsCleanedFieldByField() {
        val s = TodaySnapshot.of("Heute\n", listOf("x".repeat(99)), null, "Nichts mehr", "Stand 08:00")
        assertEquals("Heute", s.heading)
        assertEquals(WidgetRules.MAX_CHARS, s.lines.single().length)
        assertEquals("", s.footer)
    }
}
