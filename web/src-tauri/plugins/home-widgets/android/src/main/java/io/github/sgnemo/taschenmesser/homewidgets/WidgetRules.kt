package io.github.sgnemo.taschenmesser.homewidgets

/**
 * What the widgets show and open – Android-free, so `rules-test/` pins it on a plain JVM.
 *
 * The web app words and cuts the snapshot already (`core/platform/tauri/widgetSnapshot.ts`); this side cuts again,
 * because whatever reaches the preferences is drawn on the home screen: no control or direction characters, one line
 * each, at most [MAX_CHARS] characters, at most [MAX_LINES] lines. A tap opens one of [TARGETS] only – the fixed
 * screen names the `share-intent` plugin accepts (`OPEN_TARGETS` there).
 */
object WidgetRules {
    const val MAX_LINES = 4
    const val MAX_CHARS = 60

    /** Screens a widget button may open, in this order (the index is the PendingIntent's request code). */
    val TARGETS = listOf("capture", "planner", "weather", "search", "calendar", "mail", "chat")

    /** Control characters (line breaks included) become spaces; bidi controls that could reorder a line are dropped. */
    private val CONTROL = Regex("\\p{Cc}")
    private val DIRECTION = Regex("[\\u200E\\u200F\\u202A-\\u202E\\u2066-\\u2069]")
    private val SPACES = Regex("\\s+")

    /** One line of text: unsafe characters out, spaces collapsed, cut with „…“. */
    fun clean(text: String?): String {
        val one = (text ?: "").replace(DIRECTION, "").replace(CONTROL, " ").replace(SPACES, " ").trim()
        if (one.length <= MAX_CHARS) return one
        var cut = one.substring(0, MAX_CHARS - 1)
        // never end on the first half of a surrogate pair
        if (cut.isNotEmpty() && Character.isHighSurrogate(cut.last())) cut = cut.dropLast(1)
        return cut.trimEnd() + "…"
    }

    /** The lines to draw: cleaned, blank ones dropped, at most [MAX_LINES]. */
    fun lines(list: List<String>?): List<String> =
        (list ?: emptyList()).asSequence().map(::clean).filter { it.isNotEmpty() }.take(MAX_LINES).toList()

    /** The request code of a target's PendingIntent, or -1 for a name that is not on the list. */
    fun requestCode(target: String): Int = TARGETS.indexOf(target)
}

/** The snapshot of the widget „Heute“ as stored (every field already [WidgetRules.clean]ed). */
data class TodaySnapshot(
    val heading: String,
    val lines: List<String>,
    val footer: String,
    val empty: String,
    val stamp: String,
) {
    companion object {
        fun of(heading: String?, lines: List<String>?, footer: String?, empty: String?, stamp: String?) =
            TodaySnapshot(
                WidgetRules.clean(heading),
                WidgetRules.lines(lines),
                WidgetRules.clean(footer),
                WidgetRules.clean(empty),
                WidgetRules.clean(stamp),
            )
    }
}

/** The snapshot of the widget „Wetter“ as stored (every field already [WidgetRules.clean]ed). */
data class WeatherSnapshot(
    val place: String,
    val temp: String,
    val sky: String,
    val range: String,
    val hint: String,
    val stamp: String,
    val empty: String,
) {
    /** No forecast to show (no place, weather off): the widget shows [empty] alone. */
    val blank: Boolean get() = temp.isEmpty()

    companion object {
        fun of(
            place: String?,
            temp: String?,
            sky: String?,
            range: String?,
            hint: String?,
            stamp: String?,
            empty: String?,
        ) = WeatherSnapshot(
            WidgetRules.clean(place),
            WidgetRules.clean(temp),
            WidgetRules.clean(sky),
            WidgetRules.clean(range),
            WidgetRules.clean(hint),
            WidgetRules.clean(stamp),
            WidgetRules.clean(empty),
        )
    }
}
