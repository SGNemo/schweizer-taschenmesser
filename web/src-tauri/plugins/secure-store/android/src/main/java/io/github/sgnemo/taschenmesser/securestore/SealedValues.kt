package io.github.sgnemo.taschenmesser.securestore

import javax.crypto.Cipher

/**
 * How a secret is stored: `<iv>:<ciphertext>`, both Base64, encrypted with AES-GCM and bound to its
 * name (the name is authenticated, so a value moved to another name does not open). The caller brings
 * the initialised cipher, because the key lives in the Android Keystore and may need a biometric first.
 * Android-free, so `rules-test` runs it on a plain JVM; Base64 comes from outside (`java.util.Base64`
 * needs a newer Android than the app supports).
 */
internal class SealedValues(
    private val encode: (ByteArray) -> String,
    private val decode: (String) -> ByteArray,
) {
    class Parts(val iv: ByteArray, val ciphertext: ByteArray)

    /** Encrypts with a [cipher] in encrypt mode and returns the text to store. */
    fun seal(cipher: Cipher, name: String, plain: ByteArray): String {
        cipher.updateAAD(name.toByteArray())
        val ciphertext = cipher.doFinal(plain)
        return "${encode(cipher.iv)}:${encode(ciphertext)}"
    }

    /** Splits a stored text; the IV is needed to initialise the cipher for [open]. */
    fun parts(stored: String): Parts {
        val (iv, ciphertext) = stored.split(":", limit = 2).map(decode)
        return Parts(iv, ciphertext)
    }

    /** Decrypts with a [cipher] in decrypt mode; throws `AEADBadTagException` for another key, name or value. */
    fun open(cipher: Cipher, name: String, ciphertext: ByteArray): ByteArray {
        cipher.updateAAD(name.toByteArray())
        return cipher.doFinal(ciphertext)
    }

    companion object {
        const val TRANSFORM = "AES/GCM/NoPadding"
        const val TAG_BITS = 128
    }
}
