package io.github.sgnemo.taschenmesser.apkinstaller

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ReleaseHostsTest {
    private val base = "https://github.com/SGNemo/schweizer-taschenmesser/releases/download"
    private val asset = "$base/v1.2.0/Nemo.apk"

    @Test
    fun acceptsAReleaseAssetOfThisRepository() {
        assertTrue(ReleaseHosts.isReleaseAsset(asset))
    }

    @Test
    fun refusesEveryOtherStart() {
        listOf(
            "http://github.com/SGNemo/schweizer-taschenmesser/releases/download/v1/Nemo.apk",
            "https://github.com.evil.example/SGNemo/schweizer-taschenmesser/releases/download/v1/Nemo.apk",
            "https://user@github.com/SGNemo/schweizer-taschenmesser/releases/download/v1/Nemo.apk",
            "https://github.com:8443/SGNemo/schweizer-taschenmesser/releases/download/v1/Nemo.apk",
            "https://github.com/other/repo/releases/download/v1/Nemo.apk",
            "$base/v1/../Nemo.apk",
            "$base/v1/%2e%2e.apk",
            "$base/v1/sub/Nemo.apk",
            "$base/v1/.apk",
            "$base/v1/Nemo.exe",
            "$asset?x=1",
            "$asset#x",
            "not a url",
            "",
        ).forEach { assertFalse(it, ReleaseHosts.isReleaseAsset(it)) }
    }

    @Test
    fun followsARedirectOnlyToGitHubsDownloadHosts() {
        val target = "https://release-assets.githubusercontent.com/file?sig=abc"
        assertEquals(target, ReleaseHosts.nextHop(asset, target))
        listOf(
            null,
            "",
            "http://release-assets.githubusercontent.com/file",
            "https://evil.example/file",
            "https://release-assets.githubusercontent.com.evil.example/file",
            "https://user@objects.githubusercontent.com/file",
            // relative: stays on github.com, which hands out no file itself
            "/login",
        ).forEach { assertNull(it, ReleaseHosts.nextHop(asset, it)) }
    }
}
