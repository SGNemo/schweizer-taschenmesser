package io.github.sgnemo.taschenmesser.paymentnotes

import io.github.sgnemo.taschenmesser.paymentnotes.parsers.PatternParser

/**
 * An invented app for the rule tests: no real app's wording (those come with the maintainer's samples,
 * CONCEPT-INTAKE §4.5). Every merchant, amount and name here is made up.
 */
object Fixtures {
    const val PKG = "com.example.wallet"
    const val OTHER_PKG = "com.example.pay"

    val demo = PatternParser(
        app = "demo",
        pkg = PKG,
        title = Regex("""(?<merchant>.+)"""),
        text = Regex("""(?<amount>[\d.,]+) € mit Karte ••\d{4} bezahlt"""),
        currency = "EUR",
    )

    val other = PatternParser(
        app = "other",
        pkg = OTHER_PKG,
        title = Regex("""Zahlung gesendet"""),
        text = Regex("""Du hast (?<amount>[\d.,]+) € an (?<merchant>.+) gesendet\."""),
        currency = "EUR",
    )

    val parsers = listOf(demo, other)

    /** Thursday 2026-11-12, 10:00 in the JVM's zone. */
    fun at(hour: Int, minute: Int = 0, day: Int = 12): Long {
        val c = java.util.Calendar.getInstance()
        c.clear()
        c.set(2026, 10, day, hour, minute)
        return c.timeInMillis
    }

    const val TODAY = "2026-11-12"
}
