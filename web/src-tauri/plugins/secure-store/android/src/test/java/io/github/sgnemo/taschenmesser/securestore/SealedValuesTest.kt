package io.github.sgnemo.taschenmesser.securestore

import java.util.Base64
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertThrows
import org.junit.Test

/** The stored format with an ordinary JVM key; on the device the key comes from the Android Keystore. */
class SealedValuesTest {
    private val sealed = SealedValues(
        { Base64.getEncoder().encodeToString(it) },
        { Base64.getDecoder().decode(it) },
    )
    private val key = newKey()
    private val plain = "made-up value ✓".toByteArray()

    private fun newKey(): SecretKey = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()

    private fun seal(name: String, value: ByteArray = plain): String {
        val cipher = Cipher.getInstance(SealedValues.TRANSFORM)
        cipher.init(Cipher.ENCRYPT_MODE, key)
        return sealed.seal(cipher, name, value)
    }

    private fun open(name: String, stored: String, with: SecretKey = key): ByteArray {
        val parts = sealed.parts(stored)
        val cipher = Cipher.getInstance(SealedValues.TRANSFORM)
        cipher.init(Cipher.DECRYPT_MODE, with, GCMParameterSpec(SealedValues.TAG_BITS, parts.iv))
        return sealed.open(cipher, name, parts.ciphertext)
    }

    @Test
    fun opensWhatItSealed() {
        assertArrayEquals(plain, open("api", seal("api")))
        assertArrayEquals(ByteArray(0), open("api", seal("api", ByteArray(0))))
    }

    /** Values stored by earlier app versions (`iv:ciphertext`, name as AAD) must keep opening. */
    @Test
    fun opensTheFormatOfEarlierVersions() {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key)
        cipher.updateAAD("api".toByteArray())
        val ct = cipher.doFinal(plain)
        val encoder = Base64.getEncoder()
        val stored = "${encoder.encodeToString(cipher.iv)}:${encoder.encodeToString(ct)}"
        assertArrayEquals(plain, open("api", stored))
    }

    @Test
    fun storesNoClearTextAndNeverTheSameTextTwice() {
        val stored = seal("api")
        assertFalse(stored.contains("made-up"))
        assertFalse(String(sealed.parts(stored).ciphertext, Charsets.ISO_8859_1).contains("made-up"))
        assertNotEquals(stored, seal("api"))
    }

    @Test
    fun aValueMovedToAnotherNameDoesNotOpen() {
        val stored = seal("api")
        assertThrows(AEADBadTagException::class.java) { open("other", stored) }
    }

    @Test
    fun anotherKeyOrAChangedValueDoesNotOpen() {
        val stored = seal("api")
        assertThrows(AEADBadTagException::class.java) { open("api", stored, newKey()) }
        val parts = sealed.parts(stored)
        parts.ciphertext[0] = (parts.ciphertext[0].toInt() xor 1).toByte()
        val encoder = Base64.getEncoder()
        val changed = "${encoder.encodeToString(parts.iv)}:${encoder.encodeToString(parts.ciphertext)}"
        assertThrows(AEADBadTagException::class.java) { open("api", changed) }
    }

    @Test
    fun aDamagedTextIsAnErrorNotAValue() {
        listOf("", "no-colon", "%%:%%").forEach {
            assertThrows(it, Exception::class.java) { sealed.parts(it) }
        }
    }
}
