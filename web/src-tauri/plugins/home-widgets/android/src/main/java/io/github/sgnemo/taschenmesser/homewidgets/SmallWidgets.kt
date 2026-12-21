package io.github.sgnemo.taschenmesser.homewidgets

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.widget.RemoteViews

/**
 * „E-Mail“ (2×1): only how many inbox conversations are unread („3 ungelesen“), never a sender or a subject (the
 * home screen is seen by others; mail content stays in the app). From the snapshot the mail module last wrote; a tap
 * opens the inbox.
 */
class MailWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        draw(context, manager, ids)
    }

    companion object {
        fun redrawAll(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, MailWidget::class.java))
            if (ids.isNotEmpty()) draw(context, manager, ids)
        }

        private fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
            val views = RemoteViews(context.packageName, R.layout.nemo_widget_mail)
            val s = ListStore.MAIL.load(context)
            views.setTextViewText(
                R.id.nemo_widget_mail_heading,
                s?.heading?.ifEmpty { null } ?: context.getString(R.string.nemo_widget_mail),
            )
            val line = s?.footer?.ifEmpty { null } ?: s?.empty?.ifEmpty { null }
                ?: context.getString(R.string.nemo_widget_mail_waiting)
            views.setTextViewText(R.id.nemo_widget_mail_line, line)
            openApp(context, "mail")?.let { views.setOnClickPendingIntent(R.id.nemo_widget_mail_body, it) }
            manager.updateAppWidget(ids, views)
        }
    }
}

/** „KI-Chat“ (2×1): one button „Nemo fragen“ that opens a new chat. Holds no data. */
class ChatWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val views = RemoteViews(context.packageName, R.layout.nemo_widget_chat)
        openApp(context, "chat")?.let { views.setOnClickPendingIntent(R.id.nemo_widget_chat_body, it) }
        manager.updateAppWidget(ids, views)
    }
}
