package io.github.sgnemo.taschenmesser.paymentnotes

import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import android.service.notification.NotificationListenerService
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import io.github.sgnemo.taschenmesser.paymentnotes.parsers.Parsers

@InvokeArg
class AppsArgs {
    var ids: Array<String> = arrayOf()
}

@InvokeArg
class AppArgs {
    lateinit var id: String
}

/**
 * The web app's side of the payment notes: the access state, the ticked apps (only apps of
 * [Parsers.ALL] that are installed), the system page, and the private queue the web app drains with
 * `takePending`. The queue holds amount, currency, merchant, day and app id – no text of a
 * notification. Nothing is logged; no network.
 */
@TauriPlugin
class PaymentNotesPlugin(private val activity: Activity) : Plugin(activity) {
    private fun installed(pkg: String): Boolean =
        try {
            @Suppress("DEPRECATION")
            activity.packageManager.getPackageInfo(pkg, 0)
            true
        } catch (_: PackageManager.NameNotFoundException) {
            false
        }

    @Command
    fun status(invoke: Invoke) {
        val ticked = Notes.ticked(activity)
        val apps = JSArray()
        val still = mutableSetOf<String>()
        for (p in Parsers.ALL) {
            val has = installed(p.pkg)
            val on = has && p.app in ticked
            if (on) still.add(p.app)
            apps.put(JSObject().apply {
                put("id", p.app)
                put("installed", has)
                put("ticked", on)
            })
        }
        // An app uninstalled meanwhile is unticked, and its waiting suggestions go.
        if (still != ticked) {
            for (gone in ticked - still) Notes.queue(activity).clearApp(gone)
            Notes.setTicked(activity, still)
        }
        invoke.resolve(JSObject().apply {
            put("granted", Notes.granted(activity))
            put("apps", apps)
        })
    }

    @Command
    fun setApps(invoke: Invoke) {
        val args = invoke.parseArgs(AppsArgs::class.java)
        val ids = args.ids.filter { id -> Parsers.byId(id)?.let { installed(it.pkg) } == true }.toSet()
        val before = Notes.ticked(activity)
        for (gone in before - ids) Notes.queue(activity).clearApp(gone)
        Notes.setTicked(activity, ids)
        if (ids.isNotEmpty() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            NotificationListenerService.requestRebind(Notes.component(activity))
        }
        if (ids.isEmpty()) PaymentNoteListener.current?.stop()
        invoke.resolve()
    }

    @Command
    fun openAccessSettings(invoke: Invoke) {
        val detail = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
        val intent = if (detail) {
            Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(
                Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
                Notes.component(activity).flattenToString(),
            )
        } else {
            Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
        }
        try {
            activity.startActivity(intent)
        } catch (_: RuntimeException) {
            // Some devices have no detail page: the list of all listeners instead.
            activity.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
        }
        invoke.resolve()
    }

    @Command
    fun takePending(invoke: Invoke) {
        val notes = JSArray()
        for (e in Notes.queue(activity).take(NoteRules.dayOf(System.currentTimeMillis()))) {
            notes.put(JSObject().apply {
                put("app", e.app)
                put("amountMinor", e.amountMinor)
                put("currency", e.currency)
                put("merchant", e.merchant)
                put("day", e.day)
                if (e.maybeSame) put("maybeSame", true)
            })
        }
        invoke.resolve(JSObject().apply { put("notes", notes) })
    }

    @Command
    fun clearApp(invoke: Invoke) {
        val args = invoke.parseArgs(AppArgs::class.java)
        Notes.queue(activity).clearApp(args.id)
        invoke.resolve()
    }

    @Command
    fun switchOff(invoke: Invoke) {
        Notes.setTicked(activity, emptySet())
        Notes.queue(activity).clear()
        PaymentNoteListener.current?.stop()
        invoke.resolve()
    }
}
