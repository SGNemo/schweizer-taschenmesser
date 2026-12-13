package io.github.sgnemo.taschenmesser.clipclear

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ClearRulesTest {
    private val due = 1_000_000L
    private val late = ClearRules.LATE_MS

    @Test
    fun backgroundClearsOnTimeWithoutLooking() {
        assertTrue(ClearRules.shouldClear(due, due, readable = false, own = 0, stamp = 0))
        assertTrue(ClearRules.shouldClear(due + late, due, readable = false, own = 42, stamp = 0))
    }

    @Test
    fun tooLateClearsNothing() {
        assertFalse(ClearRules.shouldClear(due + late + 1, due, readable = false, own = 42, stamp = 0))
        assertFalse(ClearRules.shouldClear(due + late + 1, due, readable = true, own = 42, stamp = 42))
    }

    @Test
    fun readableClipIsClearedOnlyWhileItIsNemos() {
        assertTrue(ClearRules.shouldClear(due, due, readable = true, own = 42, stamp = 42))
        // the user copied something else meanwhile
        assertFalse(ClearRules.shouldClear(due, due, readable = true, own = 42, stamp = 43))
        // the process was ended: Nemo's stamp is gone, so it cannot tell
        assertFalse(ClearRules.shouldClear(due, due, readable = true, own = 0, stamp = 42))
        assertFalse(ClearRules.shouldClear(due, due, readable = true, own = 0, stamp = 0))
    }

    @Test
    fun missingDueClearsNothing() {
        assertFalse(ClearRules.shouldClear(due, 0, readable = false, own = 0, stamp = 0))
    }
}
