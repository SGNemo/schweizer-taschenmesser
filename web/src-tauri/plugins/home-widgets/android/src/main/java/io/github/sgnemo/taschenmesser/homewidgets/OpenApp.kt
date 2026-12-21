package io.github.sgnemo.taschenmesser.homewidgets

import android.app.PendingIntent
import android.content.Context
import android.content.Intent

/**
 * The extra the `share-intent` plugin reads to open a screen (its `EXTRA_OPEN`; the launcher shortcuts and the
 * quick-settings tile use it too). It checks the value against its own fixed list before the page sees it.
 */
internal const val EXTRA_OPEN = "io.github.sgnemo.taschenmesser.shareintent.OPEN"

/**
 * A tap that starts Nemo (or brings it forward: the activity is singleTask) with one fixed screen open. The intent is
 * the app's own launcher intent, so it names no class of the app; it carries the screen's name only.
 */
internal fun openApp(context: Context, target: String): PendingIntent? {
    val code = WidgetRules.requestCode(target)
    if (code < 0) return null
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
    launch.putExtra(EXTRA_OPEN, target)
    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    // One request code per screen: the extras alone would not tell two PendingIntents apart.
    return PendingIntent.getActivity(
        context,
        code,
        launch,
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
}
