package io.github.sgnemo.taschenmesser.homewidgets

import android.content.Context

/**
 * The snapshots of the list widgets („Heute“, „Kalender“, „E-Mail“) in the app's private preferences (the app's
 * `allowBackup` is off, so they never leave the phone). One file per widget, replaced as a whole by every send, so
 * the widgets never clear each other. Before the first snapshot there is none and the widget asks to open Nemo once.
 */
internal class ListStore(private val file: String) {
    fun save(context: Context, snapshot: TodaySnapshot) {
        val edit = context.getSharedPreferences(file, Context.MODE_PRIVATE).edit().clear()
        edit.putBoolean(KEY_SET, true)
        edit.putString("today.heading", snapshot.heading)
        snapshot.lines.forEachIndexed { i, line -> edit.putString("today.line$i", line) }
        edit.putString("today.footer", snapshot.footer)
        edit.putString("today.empty", snapshot.empty)
        edit.putString("today.stamp", snapshot.stamp)
        edit.apply()
    }

    fun load(context: Context): TodaySnapshot? {
        val prefs = context.getSharedPreferences(file, Context.MODE_PRIVATE)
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

    companion object {
        private const val KEY_SET = "today.set"
        /** „Heute“ keeps the file name of its first version. */
        val TODAY = ListStore("nemo_home_widgets")
        val CALENDAR = ListStore("nemo_home_widgets_calendar")
        val MAIL = ListStore("nemo_home_widgets_mail")
    }
}
