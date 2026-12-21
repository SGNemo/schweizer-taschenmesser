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

    fun snapshot() = TodaySnapshot.of(heading, lines.toList(), footer, empty, stamp)
}

@InvokeArg
class WeatherArgs {
    var place: String = ""
    var temp: String = ""
    var sky: String = ""
    var range: String = ""
    var hint: String = ""
    var stamp: String = ""
    var empty: String = ""
}

/**
 * The page's side of the home-screen widgets: `setToday` stores the snapshot of the widget „Heute“ (already worded by
 * the web app, cleaned again by [WidgetRules]) and redraws every placed one; `setWeather` does the same for the
 * widget „Wetter“, `setCalendar` and `setMail` for „Kalender“ and „E-Mail“ (same shape as „Heute“). The widgets
 * themselves never call back into the page; a tap only starts the app with a fixed screen name.
 */
@TauriPlugin
class HomeWidgetsPlugin(private val activity: Activity) : Plugin(activity) {
    @Command
    fun setToday(invoke: Invoke) {
        val args = invoke.parseArgs(TodayArgs::class.java)
        val context = activity.applicationContext
        TodayWidget.SPEC.save(context, args.snapshot())
        invoke.resolve()
    }

    @Command
    fun setCalendar(invoke: Invoke) {
        CalendarWidget.SPEC.save(activity.applicationContext, invoke.parseArgs(TodayArgs::class.java).snapshot())
        invoke.resolve()
    }

    @Command
    fun setMail(invoke: Invoke) {
        val context = activity.applicationContext
        ListStore.MAIL.save(context, invoke.parseArgs(TodayArgs::class.java).snapshot())
        MailWidget.redrawAll(context)
        invoke.resolve()
    }

    @Command
    fun setWeather(invoke: Invoke) {
        val a = invoke.parseArgs(WeatherArgs::class.java)
        val context = activity.applicationContext
        WeatherStore.save(context, WeatherSnapshot.of(a.place, a.temp, a.sky, a.range, a.hint, a.stamp, a.empty))
        WeatherWidget.redrawAll(context)
        invoke.resolve()
    }
}
