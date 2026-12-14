package io.github.sgnemo.taschenmesser.paymentnotes.parsers

/**
 * Nemo's list of apps whose payment notifications can become suggestions. An app is listed only with
 * three sample texts from the maintainer (merchant, amount, card digits and names replaced by
 * invented ones; the originals never enter a repository) and the package that posts them
 * (CONCEPT-INTAKE §4.5). Each entry gets its own `<App>Parser.kt`, fixtures of invented texts in
 * `ParsersTest`, its package in the plugin's `<queries>` and in `web/scripts/lib/apkManifest.ts`.
 *
 * Empty until the samples are there: Google Wallet and PayPal wait for theirs.
 */
object Parsers {
    val ALL: List<AppParser> = listOf()

    /**
     * Packages shared by many apps or by the system: never on the list, whatever posts through them
     * (a wallet whose notifications come from Google Play services stays off the list).
     */
    val SHARED_SYSTEM: Set<String> = setOf(
        "com.google.android.gms",
        "com.google.android.gsf",
        "android",
        "com.android.systemui",
        "com.android.phone",
        "com.android.shell",
    )

    fun byId(id: String): AppParser? = ALL.firstOrNull { it.app == id }
}
