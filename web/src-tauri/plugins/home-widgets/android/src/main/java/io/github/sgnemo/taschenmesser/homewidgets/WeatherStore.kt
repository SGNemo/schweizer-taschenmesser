package io.github.sgnemo.taschenmesser.homewidgets

import android.content.Context

/**
 * The snapshot of the widget „Wetter“ in the app's private preferences, in a file of its own (each `save` replaces
 * its file as a whole, so the two widgets never clear each other). Before the first snapshot there is none and the
 * widget asks to open Nemo once.
 */
internal object WeatherStore {
    private const val FILE = "nemo_home_widgets_weather"
    private const val KEY_SET = "weather.set"
    private val FIELDS = listOf("place", "temp", "sky", "range", "hint", "stamp", "empty")

    fun save(context: Context, s: WeatherSnapshot) {
        val values = listOf(s.place, s.temp, s.sky, s.range, s.hint, s.stamp, s.empty)
        val edit = context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit().clear()
        edit.putBoolean(KEY_SET, true)
        FIELDS.zip(values).forEach { (key, value) -> edit.putString("weather.$key", value) }
        edit.apply()
    }

    fun load(context: Context): WeatherSnapshot? {
        val prefs = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
        if (!prefs.getBoolean(KEY_SET, false)) return null
        val v = FIELDS.map { prefs.getString("weather.$it", null) }
        return WeatherSnapshot.of(v[0], v[1], v[2], v[3], v[4], v[5], v[6])
    }
}
