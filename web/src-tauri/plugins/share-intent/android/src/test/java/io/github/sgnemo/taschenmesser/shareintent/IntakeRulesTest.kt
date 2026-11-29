package io.github.sgnemo.taschenmesser.shareintent

import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.file.Files
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class IntakeRulesTest {
    private val own = "io.github.sgnemo.taschenmesser"

    @Test
    fun fileUrisAreDropped() {
        assertFalse(IntakeRules.acceptUri("file", null, own))
        assertFalse(IntakeRules.acceptUri("file", "", own))
        assertFalse(IntakeRules.acceptUri(null, "com.example.bank.files", own))
        assertFalse(IntakeRules.acceptUri("http", "example.com", own))
    }

    @Test
    fun ownAuthorityIsDropped() {
        assertFalse(IntakeRules.acceptUri("content", "io.github.sgnemo.taschenmesser.fileprovider", own))
        assertFalse(IntakeRules.acceptUri("content", "io.github.sgnemo.taschenmesser", own))
        // The Dev-Preview flavour, from either app.
        assertFalse(IntakeRules.acceptUri("content", "io.github.sgnemo.taschenmesser.dev.fileprovider", own))
        assertFalse(
            IntakeRules.acceptUri("content", "io.github.sgnemo.taschenmesser.fileprovider", "$own.dev"),
        )
        assertFalse(IntakeRules.acceptUri("content", "IO.GITHUB.SGNEMO.TASCHENMESSER.provider", own))
        // One of several listed authorities is Nemo's own.
        assertFalse(
            IntakeRules.acceptUri("content", "com.example.bank;io.github.sgnemo.taschenmesser.x", own),
        )
        assertFalse(IntakeRules.acceptUri("content", null, own))
    }

    @Test
    fun aForeignProviderIsAccepted() {
        assertTrue(IntakeRules.acceptUri("content", "com.android.providers.downloads.documents", own))
        assertTrue(IntakeRules.acceptUri("content", "com.example.bank.files", own))
        // A look-alike that only starts with the same letters is someone else's.
        assertTrue(IntakeRules.acceptUri("content", "io.github.sgnemo.taschenmesserfake", own))
    }

    @Test
    fun onlyFittingExtensionsAlsoForOctetStream() {
        for (ok in listOf("umsaetze.csv", "Konto.CSV", "camt.053.xml", "a.ofx", "b.qif")) {
            assertTrue(ok, IntakeRules.fittingName(ok))
        }
        for (bad in listOf("auszug.pdf", "bild.jpg", ".csv", "csv", "a.csv.exe", null, "")) {
            assertFalse("$bad", IntakeRules.fittingName(bad))
        }
    }

    @Test
    fun sizeHeaderOverFiveMbIsRefusedBeforeCopying() {
        assertFalse(IntakeRules.sizeAllowed(6L * 1024 * 1024))
        assertFalse(IntakeRules.sizeAllowed(IntakeRules.MAX_BYTES + 1))
        assertTrue(IntakeRules.sizeAllowed(IntakeRules.MAX_BYTES))
        assertTrue(IntakeRules.sizeAllowed(null))
        assertFalse(IntakeRules.sizeAllowed(-1))
    }

    @Test
    fun copyStopsAtTheLimit() {
        val out = ByteArrayOutputStream()
        assertTrue(IntakeRules.copyLimited(ByteArrayInputStream(ByteArray(10)), out, max = 10))
        assertEquals(10, out.size())
        val over = ByteArrayOutputStream()
        assertFalse(IntakeRules.copyLimited(ByteArrayInputStream(ByteArray(11)), over, max = 10))
    }

    @Test
    fun namesAreCleaned() {
        assertEquals("x.csv", IntakeRules.cleanName("../../x.csv"))
        assertEquals("x.csv", IntakeRules.cleanName("a\\b\\x.csv"))
        assertEquals("ab.csv", IntakeRules.cleanName("a\u0000b.csv"))
        assertEquals("", IntakeRules.cleanName(null))
    }

    @Test
    fun releaseOnlyInsideTheIntakeFolder() {
        val root = Files.createTempDirectory("intake-test").toFile()
        try {
            val intake = File(root, "intake").apply { mkdirs() }
            val held = File(intake, "abc").apply { writeText("x") }
            val outside = File(root, "secret").apply { writeText("x") }
            assertTrue(IntakeRules.insideDir(held.path, intake))
            assertFalse(IntakeRules.insideDir(outside.path, intake))
            assertFalse(IntakeRules.insideDir("${intake.path}/../secret", intake))
            assertFalse(IntakeRules.insideDir(intake.path, intake))
            assertFalse(IntakeRules.insideDir("/data/data/other/files/x", intake))
        } finally {
            root.deleteRecursively()
        }
    }

    /** The plugin has no network code (CONCEPT-INTAKE §4.3 rule 6 applies to 4b too). */
    @Test
    fun noNetworkCode() {
        val dir = File("src/main/java/io/github/sgnemo/taschenmesser/shareintent")
        val sources = dir.listFiles { f -> f.name.endsWith(".kt") }.orEmpty()
        assertTrue(sources.isNotEmpty())
        for (f in sources) {
            val text = f.readText()
            for (word in listOf("java.net", "okhttp", "HttpURLConnection", "Socket(")) {
                assertFalse("${f.name}: $word", text.contains(word))
            }
        }
    }
}
