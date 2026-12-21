package io.github.sgnemo.taschenmesser.homewidgets

import android.app.Activity
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.Plugin

@InvokeArg
class TodayArgs {
    var heading: String = ""
    var lines: Array<String> = arrayOf()
    var footer: String = ""
    var empty: String = ""
    var stamp: String = ""
}

/**
 * The page's side of the home-screen widgets: `setToday` stores the snapshot of the widget „Heute“ (already worded by
 * the web app, cleaned again by [WidgetRules]) and redraws every placed one. The widgets themselves ([TodayWidget],
 * [QuickWidget]) never call back into the page; a tap only starts the app with a fixed screen name.
 */
@TauriPlugin
class HomeWidgetsPlugin(private val activity: Activity) : Plugin(activity) {
    @Command
    fun setToday(invoke: Invoke) {
        val args = invoke.parseArgs(TodayArgs::class.java)
        val context = activity.applicationContext
        TodayStore.save(
            context,
            TodaySnapshot.of(args.heading, args.lines.toList(), args.footer, args.empty, args.stamp),
        )
        TodayWidget.redrawAll(context)
        invoke.resolve()
    }
}
