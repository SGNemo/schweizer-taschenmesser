package io.github.sgnemo.taschenmesser.apkinstaller

import java.net.URI

/**
 * Where the self-update may download from: the start address must be a release asset of this
 * repository (the same rule as `src/validate.rs`, checked again here), and every redirect may only
 * lead to GitHub's release download hosts, always over https. No other host is ever contacted.
 */
internal object ReleaseHosts {
    private const val RELEASE_PREFIX = "/SGNemo/schweizer-taschenmesser/releases/download/"

    /** Hosts GitHub hands a release asset over to (a redirect from github.com). */
    private val ASSET_HOSTS = setOf(
        "objects.githubusercontent.com",
        "release-assets.githubusercontent.com",
        "github-releases.githubusercontent.com",
    )

    /** Most redirects one download follows (GitHub sends one). */
    const val MAX_REDIRECTS = 3

    private fun parse(url: String): URI? = try {
        URI(url)
    } catch (ignored: Exception) {
        null
    }

    /** https, no user info, default port. */
    private fun plain(uri: URI): Boolean =
        uri.scheme == "https" && uri.rawUserInfo == null && (uri.port == -1 || uri.port == 443) && uri.host != null

    /** `https://github.com/SGNemo/schweizer-taschenmesser/releases/download/<tag>/<name>.apk`. */
    fun isReleaseAsset(url: String): Boolean {
        val uri = parse(url) ?: return false
        if (!plain(uri) || uri.host.lowercase() != "github.com") return false
        if (uri.rawQuery != null || uri.rawFragment != null) return false
        val path = uri.rawPath ?: return false
        if (!path.startsWith(RELEASE_PREFIX) || path.contains('%')) return false
        val segments = path.removePrefix(RELEASE_PREFIX).split('/')
        return segments.size == 2 &&
            segments.none { it.isEmpty() || it == "." || it == ".." } &&
            segments[1].endsWith(".apk") && segments[1] != ".apk"
    }

    /** A redirect target the download may follow (resolved against [current]). */
    fun nextHop(current: String, location: String?): String? {
        if (location.isNullOrBlank()) return null
        val next = try {
            URI(current).resolve(location.trim())
        } catch (ignored: Exception) {
            return null
        }
        if (!plain(next) || next.host.lowercase() !in ASSET_HOSTS) return null
        return next.toString()
    }
}
