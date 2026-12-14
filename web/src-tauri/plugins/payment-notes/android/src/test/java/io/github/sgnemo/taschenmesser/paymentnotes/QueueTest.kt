package io.github.sgnemo.taschenmesser.paymentnotes

import io.github.sgnemo.taschenmesser.paymentnotes.Fixtures.TODAY
import io.github.sgnemo.taschenmesser.paymentnotes.Fixtures.at
import io.github.sgnemo.taschenmesser.paymentnotes.parsers.Parsed
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Rules 5 and 8: at most 50, 14 days, emptied on switch-off; the same payment once. */
class QueueTest {
    private var stored: String? = null
    private val queue = NoteQueue({ stored }, { stored = it })
    private val coffee = Parsed(1290, "EUR", "Bäckerei Beispiel")

    @Test
    fun theSamePaymentFromTwoAppsWithinTenMinutesIsOne() {
        assertTrue(queue.offer("demo", coffee, coffee.merchant, at(10, 0), TODAY, TODAY))
        assertFalse(queue.offer("other", coffee, coffee.merchant, at(10, 4), TODAY, TODAY))
        assertEquals(1, queue.peek().size)
    }

    @Test
    fun laterItStaysSeparateAndMaybeTheSame() {
        queue.offer("demo", coffee, coffee.merchant, at(10, 0), TODAY, TODAY)
        assertTrue(queue.offer("other", coffee, coffee.merchant, at(10, 30), TODAY, TODAY))
        val list = queue.peek()
        assertEquals(2, list.size)
        assertFalse(list[0].maybeSame)
        assertTrue(list[1].maybeSame)
    }

    @Test
    fun twoCoffeesFromTheSameAppAreTwo() {
        queue.offer("demo", coffee, coffee.merchant, at(10, 0), TODAY, TODAY)
        assertTrue(queue.offer("demo", coffee, coffee.merchant, at(10, 2), TODAY, TODAY))
        assertEquals(listOf(false, false), queue.peek().map { it.maybeSame })
    }

    @Test
    fun atMostFiftyTheOldestGo() {
        for (i in 1..55) queue.offer("demo", Parsed(i.toLong(), "EUR", "Laden $i"), "Laden $i", at(8) + i * 60_000L, TODAY, TODAY)
        val list = queue.peek()
        assertEquals(50, list.size)
        assertEquals("Laden 6", list.first().merchant)
        assertEquals("Laden 55", list.last().merchant)
    }

    @Test
    fun anEntryOf15DaysIsDropped() {
        queue.offer("demo", coffee, coffee.merchant, at(10, day = 1), "2026-11-01", "2026-11-01")
        queue.offer("demo", Parsed(500, "EUR", "Kiosk Ecke"), "Kiosk Ecke", at(10, day = 2), "2026-11-02", "2026-11-02")
        // 2026-11-16: the 1st is 15 days ago, the 2nd 14.
        assertEquals(listOf("Kiosk Ecke"), queue.take("2026-11-16").map { it.merchant })
    }

    @Test
    fun takeEmptiesAndSwitchOffEmpties() {
        queue.offer("demo", coffee, coffee.merchant, at(10), TODAY, TODAY)
        assertEquals(1, queue.take(TODAY).size)
        assertTrue(queue.take(TODAY).isEmpty())
        queue.offer("demo", coffee, coffee.merchant, at(11), TODAY, TODAY)
        queue.clear()
        assertTrue(queue.peek().isEmpty())
        assertEquals("", stored)
    }

    @Test
    fun clearAppDropsOnlyThatApp() {
        queue.offer("demo", coffee, coffee.merchant, at(10), TODAY, TODAY)
        queue.offer("other", Parsed(500, "EUR", "Kiosk Ecke"), "Kiosk Ecke", at(12), TODAY, TODAY)
        queue.clearApp("demo")
        assertEquals(listOf("other"), queue.peek().map { it.app })
    }

    @Test
    fun theStoredFormHoldsOnlyTheValuesAndTheApp() {
        queue.offer("demo", coffee, coffee.merchant, at(10), TODAY, TODAY)
        val fields = stored!!.split("\u001F")
        assertEquals(listOf("demo", "1290", "EUR", "Bäckerei Beispiel", TODAY, "0"), fields)
    }

    @Test
    fun daysBeforeCountsTheCalendar() {
        assertEquals("2026-11-02", NoteQueue.daysBefore("2026-11-16", 14))
        assertEquals("2026-02-28", NoteQueue.daysBefore("2026-03-14", 14))
    }
}
