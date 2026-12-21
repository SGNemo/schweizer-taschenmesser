package io.github.sgnemo.taschenmesser.homewidgets

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.widget.RemoteViews

/**
 * „Schnellzugriff“ (4×1): Erfassen, Planer, Wetter, Suchen. Holds no data at all, so it is always current; each
 * button only starts the app with that screen open ([openApp]).
 */
class QuickWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val views = RemoteViews(context.packageName, R.layout.nemo_widget_quick)
        for ((view, target) in BUTTONS) openApp(context, target)?.let { views.setOnClickPendingIntent(view, it) }
        manager.updateAppWidget(ids, views)
    }

    private companion object {
        val BUTTONS = listOf(
            R.id.nemo_widget_quick_capture to "capture",
            R.id.nemo_widget_quick_planner to "planner",
            R.id.nemo_widget_quick_weather to "weather",
            R.id.nemo_widget_quick_search to "search",
        )
    }
}
