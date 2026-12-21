package io.github.sgnemo.taschenmesser.homewidgets

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.view.View
import android.widget.RemoteViews

/**
 * „Heute“ (4×2): the next entries of today with their time, from the snapshot the app last wrote; „Stand 14:30“ says
 * how old it is. A tap opens the planner's day, the „+“ opens capture. No refresh by itself (no alarm, no background
 * work): it changes whenever the app runs and today's entries change. Drawn by [ListWidget].
 */
class TodayWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        SPEC.draw(context, manager, ids)
    }

    companion object {
        val SPEC = ListWidget(
            TodayWidget::class.java, ListStore.TODAY, "planner", R.string.nemo_widget_today_heading,
            R.string.nemo_widget_today_waiting,
        )
    }
}

/**
 * „Kalender“ (4×2): the next appointments of the coming days („Mo 09:00 · Zahnarzt“), drawn like [TodayWidget] from
 * its own snapshot. A tap opens the calendar, the „+“ opens capture.
 */
class CalendarWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        SPEC.draw(context, manager, ids)
    }

    companion object {
        val SPEC = ListWidget(
            CalendarWidget::class.java, ListStore.CALENDAR, "calendar", R.string.nemo_widget_calendar,
            R.string.nemo_widget_calendar_waiting,
        )
    }
}

/** How a list widget („Heute“, „Kalender“) draws: the shared layout, its own snapshot, its own tap target. */
class ListWidget internal constructor(
    private val provider: Class<out AppWidgetProvider>,
    private val store: ListStore,
    private val target: String,
    private val heading: Int,
    private val waiting: Int,
) {
    /** Redraws every placed widget of this kind (after a new snapshot). */
    fun redrawAll(context: Context) {
        val manager = AppWidgetManager.getInstance(context)
        val ids = manager.getAppWidgetIds(ComponentName(context, provider))
        if (ids.isNotEmpty()) draw(context, manager, ids)
    }

    internal fun save(context: Context, snapshot: TodaySnapshot) {
        store.save(context, snapshot)
        redrawAll(context)
    }

    fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val views = RemoteViews(context.packageName, R.layout.nemo_widget_today)
        val snapshot = store.load(context)
        views.setTextViewText(
            R.id.nemo_widget_today_heading,
            snapshot?.heading?.ifEmpty { null } ?: context.getString(heading),
        )
        val lines = snapshot?.lines ?: emptyList()
        LINES.forEachIndexed { i, id ->
            val line = lines.getOrNull(i)
            views.setViewVisibility(id, if (line == null) View.GONE else View.VISIBLE)
            views.setTextViewText(id, line ?: "")
        }
        // Before the first snapshot: ask to open the app once. Later: the page's own words for an empty list.
        val empty = when {
            snapshot == null -> context.getString(waiting)
            lines.isEmpty() && snapshot.footer.isEmpty() -> snapshot.empty
            else -> ""
        }
        show(views, R.id.nemo_widget_today_empty, empty)
        show(
            views,
            R.id.nemo_widget_today_footer,
            listOfNotNull(snapshot?.footer?.ifEmpty { null }, snapshot?.stamp?.ifEmpty { null }).joinToString(" · "),
        )
        openApp(context, target)?.let { views.setOnClickPendingIntent(R.id.nemo_widget_today_body, it) }
        openApp(context, "capture")?.let { views.setOnClickPendingIntent(R.id.nemo_widget_today_add, it) }
        manager.updateAppWidget(ids, views)
    }

    private companion object {
        val LINES = intArrayOf(
            R.id.nemo_widget_today_line0,
            R.id.nemo_widget_today_line1,
            R.id.nemo_widget_today_line2,
            R.id.nemo_widget_today_line3,
        )
    }
}

internal fun show(views: RemoteViews, id: Int, text: String) {
    views.setViewVisibility(id, if (text.isEmpty()) View.GONE else View.VISIBLE)
    views.setTextViewText(id, text)
}
