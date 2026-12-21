package io.github.sgnemo.taschenmesser.homewidgets

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.view.View
import android.widget.RemoteViews

/**
 * „Heute“ (4×2): the next entries of today with their time, from the snapshot the app last wrote ([TodayStore]);
 * „Stand 14:30“ says how old it is. The widget does not refresh by itself (no alarm, no background work): it changes
 * whenever the app runs and today's entries change. A tap opens the planner's day, the „+“ opens capture.
 */
class TodayWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        draw(context, manager, ids)
    }

    companion object {
        private val LINES = intArrayOf(
            R.id.nemo_widget_today_line0,
            R.id.nemo_widget_today_line1,
            R.id.nemo_widget_today_line2,
            R.id.nemo_widget_today_line3,
        )

        /** Redraws every placed widget „Heute“ (after a new snapshot). */
        fun redrawAll(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, TodayWidget::class.java))
            if (ids.isNotEmpty()) draw(context, manager, ids)
        }

        private fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
            val views = RemoteViews(context.packageName, R.layout.nemo_widget_today)
            val snapshot = TodayStore.load(context)
            val heading = snapshot?.heading?.ifEmpty { null } ?: context.getString(R.string.nemo_widget_today_heading)
            views.setTextViewText(R.id.nemo_widget_today_heading, heading)
            val lines = snapshot?.lines ?: emptyList()
            LINES.forEachIndexed { i, id ->
                val line = lines.getOrNull(i)
                views.setViewVisibility(id, if (line == null) View.GONE else View.VISIBLE)
                views.setTextViewText(id, line ?: "")
            }
            // Before the first snapshot: ask to open the app once. Later: the page's own words for an empty day.
            val empty = when {
                snapshot == null -> context.getString(R.string.nemo_widget_today_waiting)
                lines.isEmpty() && snapshot.footer.isEmpty() -> snapshot.empty
                else -> ""
            }
            show(views, R.id.nemo_widget_today_empty, empty)
            show(views, R.id.nemo_widget_today_footer, listOfNotNull(
                snapshot?.footer?.ifEmpty { null },
                snapshot?.stamp?.ifEmpty { null },
            ).joinToString(" · "))
            openApp(context, "planner")?.let { views.setOnClickPendingIntent(R.id.nemo_widget_today_body, it) }
            openApp(context, "capture")?.let { views.setOnClickPendingIntent(R.id.nemo_widget_today_add, it) }
            manager.updateAppWidget(ids, views)
        }

        private fun show(views: RemoteViews, id: Int, text: String) {
            views.setViewVisibility(id, if (text.isEmpty()) View.GONE else View.VISIBLE)
            views.setTextViewText(id, text)
        }
    }
}
