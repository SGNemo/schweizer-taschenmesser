package io.github.sgnemo.taschenmesser.paymentnotes

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Source checks over the plugin's Kotlin (rules 1, 2, 3, 6): run with `android/` as the working directory
 * (`rules-test/build.gradle.kts` sets it).
 */
class SourceTest {
    private val dir = File("src/main/java/io/github/sgnemo/taschenmesser/paymentnotes")
    private val sources = dir.walkTopDown().filter { it.extension == "kt" }.toList()
    private fun code(f: File) = f.readText().lines().filterNot { it.trimStart().startsWith("*") || it.trimStart().startsWith("//") || it.trimStart().startsWith("/**") }.joinToString("\n")
    private val listener = File(dir, "PaymentNoteListener.kt")

    @Test
    fun thereAreSourcesToCheck() {
        assertTrue(sources.size >= 7)
        assertTrue(listener.isFile)
    }

    @Test
    fun theAllowListIsTheListenersFirstStatement() {
        val lines = listener.readLines()
        val start = lines.indexOfFirst { it.contains("override fun onNotificationPosted(") }
        assertTrue(start >= 0)
        val first = lines.drop(start + 1).first { it.isNotBlank() }.trim()
        assertTrue(first, first.startsWith("if (!Notes.allows(this, sbn?.packageName)) return"))
        // Only the one-argument callback is overridden (the two-argument one calls it).
        assertEquals(1, Regex("""override fun onNotificationPosted\(""").findAll(listener.readText()).count())
    }

    @Test
    fun noOtherCallbackReadsANotification() {
        for (f in sources) {
            val c = code(f)
            for (banned in listOf(
                "getActiveNotifications", "activeNotifications", "getSnoozedNotifications", "snoozedNotifications",
                "onNotificationRemoved", "onListenerConnected", "onNotificationRankingUpdate", "getCurrentRanking",
            )) assertFalse("${f.name}: $banned", c.contains(banned))
        }
    }

    @Test
    fun readOnlyNeverCancelSnoozeOrAnAction() {
        for (f in sources) {
            val c = code(f)
            for (banned in listOf("cancel", "snooze", "actions", "RemoteInput", "PendingIntent", ".send(", "contentIntent")) {
                assertFalse("${f.name}: $banned", c.contains(banned, ignoreCase = true))
            }
        }
    }

    @Test
    fun noLogNoPrint() {
        for (f in sources) {
            val c = code(f)
            for (banned in listOf("Log.", "android.util.Log", "println", "printStackTrace", "System.out", "System.err", "Timber")) {
                assertFalse("${f.name}: $banned", c.contains(banned))
            }
        }
    }

    @Test
    fun noNetworkCode() {
        for (f in sources) {
            val c = code(f)
            for (banned in listOf("java.net", "okhttp", "HttpURLConnection", "Socket", "URL(", "reqwest", "WebSocket")) {
                assertFalse("${f.name}: $banned", c.contains(banned, ignoreCase = true))
            }
        }
        for (f in File("../src").walkTopDown().filter { it.extension == "rs" }) {
            for (banned in listOf("reqwest", "TcpStream", "hyper", "ureq")) assertFalse("${f.name}: $banned", f.readText().contains(banned))
        }
    }

    @Test
    fun theRawTextIsNeverStoredOrHandedOver() {
        // The queue keeps the parser's values only: no field of it can hold the title or text.
        val queue = File(dir, "NoteQueue.kt").readText()
        assertFalse(queue.contains("title"))
        assertFalse(Regex("""\btext\b""").containsMatchIn(code(File(dir, "NoteQueue.kt"))))
        val plugin = code(File(dir, "PaymentNotesPlugin.kt"))
        assertFalse(plugin.contains("EXTRA_TITLE") || plugin.contains("EXTRA_TEXT") || plugin.contains("extras"))
    }

    @Test
    fun noSharedSystemPackageOnTheList() {
        val parsers = File(dir, "parsers/Parsers.kt").readText()
        val list = parsers.substringAfter("val ALL: List<AppParser> = listOf(").substringBefore(")")
        assertFalse(list.contains("com.google.android.gms"))
    }
}
