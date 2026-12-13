package io.github.sgnemo.taschenmesser.clipclear

/**
 * When the alarm may clear the clipboard – Android-free, so `rules-test/` pins it on a plain JVM.
 *
 *  - more than [LATE_MS] after the due time: never (by then the clip may well be the user's own);
 *  - the clip is readable (Nemo in front, or Android 8/9 where reading needs no focus): only while
 *    it still carries the timestamp of Nemo's copy (which travels with the alarm); an unknown stamp
 *    (0) clears nothing;
 *  - unreadable (Android 10+ in the background, where reading needs the focus and writing does
 *    not): clear without looking – on time only. An empty clipboard has no description either and
 *    counts as unreadable on purpose: clearing it changes nothing.
 */
object ClearRules {
    const val LATE_MS = 2 * 60 * 1000L

    fun shouldClear(nowElapsed: Long, due: Long, readable: Boolean, own: Long, stamp: Long): Boolean {
        if (due <= 0 || nowElapsed - due > LATE_MS) return false
        if (!readable) return true
        return own != 0L && stamp == own
    }
}
