package io.github.sgnemo.taschenmesser.clipclear

import android.app.Activity
import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.SystemClock
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.Plugin

/**
 * Only if exact alarms are refused after all (the manifest asks for `USE_EXACT_ALARM`, granted at install
 * on Android 13+, and `SCHEDULE_EXACT_ALARM` on 12): the system's minimum window on Android 12+. A clear
 * that lands more than [ClearRules.LATE_MS] late still does nothing.
 */
private const val WINDOW_MS = 10 * 60 * 1000L

private const val EXTRA_DUE = "due"

@InvokeArg
class ScheduleArgs {
    var delayMs: Long = 0
}

/**
 * Backstop for the web app's clipboard timer: Android 12+ freezes the timers of an app in the
 * background, so a password copied in Nemo could stay on the clipboard until Nemo is opened
 * again. `schedule` sets an alarm that clears the clipboard at the due time even then; `cancel`
 * drops it once the web app has decided by itself.
 *
 * Only the due time travels with the alarm – never the secret or anything derived from it.
 */
@TauriPlugin
class ClipClearPlugin(private val activity: Activity) : Plugin(activity) {
    @Command
    fun schedule(invoke: Invoke) {
        val args = invoke.parseArgs(ScheduleArgs::class.java)
        // Below Android 8 a clip has no timestamp and stays readable in the background: the receiver
        // could never tell Nemo's clip from the user's, so it would never clear. Set nothing.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            invoke.resolve()
            return
        }
        val context = activity.applicationContext
        // Called right after the copy, while Nemo has the focus: the clip's description is readable.
        ownStamp = clipStamp(context)
        val due = SystemClock.elapsedRealtime() + args.delayMs.coerceAtLeast(0)
        val alarms = context.getSystemService(AlarmManager::class.java)
        val pending = pendingIntent(context, due)
        try {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms()) {
                alarms.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, due, pending)
            } else {
                alarms.setWindow(AlarmManager.ELAPSED_REALTIME_WAKEUP, due, WINDOW_MS, pending)
            }
        } catch (_: SecurityException) {
            // the permission went away between the check and the call
            alarms.setWindow(AlarmManager.ELAPSED_REALTIME_WAKEUP, due, WINDOW_MS, pending)
        }
        invoke.resolve()
    }

    @Command
    fun cancel(invoke: Invoke) {
        val context = activity.applicationContext
        val intent = Intent(context, ClipClearReceiver::class.java)
        PendingIntent.getBroadcast(
            context,
            0,
            intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_NO_CREATE,
        )?.let {
            context.getSystemService(AlarmManager::class.java).cancel(it)
            it.cancel()
        }
        ownStamp = 0
        invoke.resolve()
    }

    companion object {
        /** When the copied secret landed on the clipboard (memory only: 0 after the process was ended). */
        @Volatile
        internal var ownStamp = 0L

        internal fun clipStamp(context: Context): Long {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return 0
            return try {
                context.getSystemService(ClipboardManager::class.java)
                    .primaryClipDescription?.timestamp ?: 0
            } catch (_: Exception) {
                0
            }
        }

        private fun pendingIntent(context: Context, due: Long): PendingIntent {
            val intent = Intent(context, ClipClearReceiver::class.java).putExtra(EXTRA_DUE, due)
            return PendingIntent.getBroadcast(
                context,
                0,
                intent,
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            )
        }
    }
}

/** Clears the clipboard when the alarm goes off, by [ClearRules]. Nothing is logged. */
class ClipClearReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val due = intent.getLongExtra(EXTRA_DUE, 0)
        val own = ClipClearPlugin.ownStamp
        ClipClearPlugin.ownStamp = 0
        try {
            val clipboard = context.getSystemService(ClipboardManager::class.java)
            val description = clipboard.primaryClipDescription
            val stamp = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) description?.timestamp ?: 0 else 0
            val now = SystemClock.elapsedRealtime()
            if (!ClearRules.shouldClear(now, due, description != null, own, stamp)) return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                clipboard.clearPrimaryClip()
            } else {
                clipboard.setPrimaryClip(ClipData.newPlainText("", ""))
            }
        } catch (_: Exception) {
            // clipboard service unavailable: nothing more to do, and nothing is logged
        }
    }
}
