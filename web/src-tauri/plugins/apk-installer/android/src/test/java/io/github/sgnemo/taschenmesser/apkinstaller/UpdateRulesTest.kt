package io.github.sgnemo.taschenmesser.apkinstaller

import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.file.Files
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class UpdateRulesTest {
    @get:Rule
    val tmp = TemporaryFolder()

    /** SHA-256 of "abc" (FIPS 180-2 example). */
    private val abc = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"

    @Test
    fun copiesAndHashesTheWholeFile() {
        val out = ByteArrayOutputStream()
        val copied = UpdateRules.copyHashed(ByteArrayInputStream("abc".toByteArray()), out)
        assertEquals(abc, copied.sha256)
        assertEquals(3L, copied.size)

        val big = ByteArray(200_000) { it.toByte() }
        val bigOut = ByteArrayOutputStream()
        val progress = mutableListOf<Long>()
        UpdateRules.copyHashed(ByteArrayInputStream(big), bigOut) { progress += it }
        assertArrayEquals(big, bigOut.toByteArray())
        assertEquals(200_000L, progress.last())
        assertEquals(progress.sorted(), progress)
    }

    @Test
    fun stopsAtTheSizeLimitWithoutWritingMore() {
        val out = ByteArrayOutputStream()
        UpdateRules.copyHashed(ByteArrayInputStream(ByteArray(10)), out, max = 10)
        val tooBig = ByteArrayOutputStream()
        val error = assertThrows(IllegalStateException::class.java) {
            UpdateRules.copyHashed(ByteArrayInputStream(ByteArray(11)), tooBig, max = 10)
        }
        assertEquals("file too large", error.message)
        assertEquals(0, tooBig.size())
    }

    @Test
    fun acceptsOnlyTheExpectedChecksum() {
        assertNull(UpdateRules.checksumProblem(abc, abc))
        assertNull(UpdateRules.checksumProblem(" ${abc.uppercase()}\n", abc))
        assertEquals("sha256-mismatch", UpdateRules.checksumProblem("0".repeat(64), abc))
        assertEquals("sha256-mismatch", UpdateRules.checksumProblem(abc.dropLast(1), abc))
        listOf(null, "", "  ").forEach {
            assertEquals("sha256-missing", UpdateRules.checksumProblem(it, abc))
        }
    }

    @Test
    fun installsOnlyFilesFromTheUpdatesFolder() {
        val updates = tmp.newFolder("updates")
        val good = File(updates, "update.apk").apply { writeText("x") }
        val outside = tmp.newFile("other.apk")
        // a folder whose name merely starts the same way
        val sibling = File(tmp.newFolder("updates-evil"), "update.apk").apply { writeText("x") }
        val link = File(updates, "link.apk")
        Files.createSymbolicLink(link.toPath(), outside.toPath())

        assertTrue(UpdateRules.isUpdateFile(good, updates))
        listOf(
            outside,
            sibling,
            link,
            File(updates, "../other.apk"),
            File(updates, "missing.apk"),
            updates,
        ).forEach { assertFalse(it.path, UpdateRules.isUpdateFile(it, updates)) }
    }

    @Test
    fun installsOnlyThisApp() {
        val own = "io.github.sgnemo.taschenmesser"
        assertNull(UpdateRules.packageProblem(own, own))
        assertEquals("wrong-app: $own.dev", UpdateRules.packageProblem("$own.dev", own))
        assertEquals("wrong-app: unreadable", UpdateRules.packageProblem(null, own))
    }
}
