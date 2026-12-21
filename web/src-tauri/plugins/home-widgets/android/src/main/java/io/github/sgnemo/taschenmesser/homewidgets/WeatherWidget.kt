package io.github.sgnemo.taschenmesser.homewidgets

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.view.View
import android.widget.RemoteViews

/**
 * „Wetter“ (2×2): place, temperature, the sky's word, today's highest/lowest, the rain hint and „Stand 14:30“, from
 * the snapshot the app last wrote ([WeatherStore]). No request of its own and no refresh by itself: it changes when
 * the app has a new forecast. A tap opens the weather page.
 */
class WeatherWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        draw(context, manager, ids)
    }

    companion object {
        /** Redraws every placed widget „Wetter“ (after a new snapshot). */
        fun redrawAll(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, WeatherWidget::class.java))
            if (ids.isNotEmpty()) draw(context, manager, ids)
        }

        private fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
            val views = RemoteViews(context.packageName, R.layout.nemo_widget_weather)
            val s = WeatherStore.load(context)
            val full = s != null && !s.blank
            show(views, R.id.nemo_widget_weather_place, if (full) s!!.place else "")
            show(views, R.id.nemo_widget_weather_temp, if (full) s!!.temp else "")
            show(views, R.id.nemo_widget_weather_sky, if (full) s!!.sky else "")
            show(views, R.id.nemo_widget_weather_range, if (full) s!!.range else "")
            show(views, R.id.nemo_widget_weather_hint, if (full) s!!.hint else "")
            show(views, R.id.nemo_widget_weather_stamp, if (full) s!!.stamp else "")
            val empty = when {
                s == null -> context.getString(R.string.nemo_widget_weather_waiting)
                full -> ""
                else -> s.empty.ifEmpty { context.getString(R.string.nemo_widget_weather_waiting) }
            }
            show(views, R.id.nemo_widget_weather_empty, empty)
            openApp(context, "weather")?.let { views.setOnClickPendingIntent(R.id.nemo_widget_weather_body, it) }
            manager.updateAppWidget(ids, views)
        }

        private fun show(views: RemoteViews, id: Int, text: String) {
            views.setViewVisibility(id, if (text.isEmpty()) View.GONE else View.VISIBLE)
            views.setTextViewText(id, text)
        }
    }
}
