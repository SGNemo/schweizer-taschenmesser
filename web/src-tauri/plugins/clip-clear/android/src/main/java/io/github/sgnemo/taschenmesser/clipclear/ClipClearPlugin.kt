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

/** A clear that comes later than this after its due time does nothing: by then the clip may be the user's own. */
private const val LATE_MS = 2 * 60 * 1000L

/** Without the exact-alarm permission the system may move the alarm within this window (its minimum on Android 12+). */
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
        context.getSystemService(AlarmManager::class.java).cancel(pendingIntent(context, 0))
        ownStamp = 0
        invoke.resolve()
    }

    companion object {
        /** When the copied secret landed on the clipboard (memory only; 0 = unknown). */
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

/**
 * Clears the clipboard when the alarm goes off – only on time, and never a clip that is visibly
 * someone else's:
 *  - more than [LATE_MS] after the due time: nothing (the user may have copied their own text);
 *  - Nemo in front (the clip's description is readable): only if it is still the clip Nemo
 *    copied (same timestamp); the web app's own timer runs there anyway;
 *  - Nemo in the background (description unreadable): clear. Writing the clipboard needs no
 *    focus on Android, reading it does.
 */
class ClipClearReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val due = intent.getLongExtra(EXTRA_DUE, 0)
        val own = ClipClearPlugin.ownStamp
        ClipClearPlugin.ownStamp = 0
        if (due <= 0 || SystemClock.elapsedRealtime() - due > LATE_MS) return
        try {
            val clipboard = context.getSystemService(ClipboardManager::class.java)
            if (clipboard.primaryClipDescription != null) {
                val stamp = ClipClearPlugin.clipStamp(context)
                if (own == 0L || stamp != own) return
            }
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
