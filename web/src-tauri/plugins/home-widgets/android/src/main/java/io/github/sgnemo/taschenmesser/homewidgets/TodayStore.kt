package io.github.sgnemo.taschenmesser.homewidgets

import android.content.Context

/**
 * The snapshot of the widget „Heute“ in the app's private preferences (the app's `allowBackup` is off, so it never
 * leaves the phone). One file, a handful of short texts; replaced as a whole by every `setToday`. Before the first
 * snapshot there is none and the widget asks to open Nemo once.
 */
internal object TodayStore {
    private const val FILE = "nemo_home_widgets"
    private const val KEY_SET = "today.set"

    fun save(context: Context, snapshot: TodaySnapshot) {
        val edit = context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit().clear()
        edit.putBoolean(KEY_SET, true)
        edit.putString("today.heading", snapshot.heading)
        snapshot.lines.forEachIndexed { i, line -> edit.putString("today.line$i", line) }
        edit.putString("today.footer", snapshot.footer)
        edit.putString("today.empty", snapshot.empty)
        edit.putString("today.stamp", snapshot.stamp)
        edit.apply()
    }

    fun load(context: Context): TodaySnapshot? {
        val prefs = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
        if (!prefs.getBoolean(KEY_SET, false)) return null
        val lines = (0 until WidgetRules.MAX_LINES).mapNotNull { prefs.getString("today.line$it", null) }
        return TodaySnapshot.of(
            prefs.getString("today.heading", null),
            lines,
            prefs.getString("today.footer", null),
            prefs.getString("today.empty", null),
            prefs.getString("today.stamp", null),
        )
    }
}
