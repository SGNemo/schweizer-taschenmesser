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
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin

private const val EXTRA_DUE = "due"
private const val EXTRA_STAMP = "stamp"

@InvokeArg
class ScheduleArgs {
    var delayMs: Long = 0
}

/**
 * Backstop for the web app's clipboard timer: Android 12+ freezes the timers of an app in the
 * background, so a password copied in Nemo could stay on the clipboard until Nemo is opened
 * again. `schedule` sets an exact alarm that clears the clipboard at the due time even then;
 * `cancel` drops it once the web app has decided by itself.
 *
 * The alarm carries two times – when it is due and when Nemo's clip landed on the clipboard –
 * never the secret or anything derived from it. Exact alarms are granted without a prompt
 * (`USE_EXACT_ALARM` on Android 13+, `SCHEDULE_EXACT_ALARM` on 12); where they are refused
 * anyway, nothing is set: a late alarm would clear nothing ([ClearRules.LATE_MS]).
 */
@TauriPlugin
class ClipClearPlugin(private val activity: Activity) : Plugin(activity) {
    @Command
    fun schedule(invoke: Invoke) {
        val args = invoke.parseArgs(ScheduleArgs::class.java)
        // Below Android 8 a clip has no timestamp and stays readable in the background: the receiver
        // could never tell Nemo's clip from the user's, so it would never clear. Set nothing.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            resolveSet(invoke, false)
            return
        }
        val context = activity.applicationContext
        val alarms = context.getSystemService(AlarmManager::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !alarms.canScheduleExactAlarms()) {
            dropAlarm(context) // none left from an earlier copy either
            resolveSet(invoke, false)
            return
        }
        val due = SystemClock.elapsedRealtime() + args.delayMs.coerceAtLeast(0)
        // Called right after the copy, while Nemo has the focus: the clip's description is readable.
        val intent = Intent(context, ClipClearReceiver::class.java)
            .putExtra(EXTRA_DUE, due)
            .putExtra(EXTRA_STAMP, clipStamp(context))
        val pending = PendingIntent.getBroadcast(
            context,
            0,
            intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val set = try {
            alarms.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, due, pending)
            true
        } catch (_: SecurityException) {
            // exact alarms were taken away between the check and the call: no alarm, and none left
            // from an earlier copy carrying this copy's times
            alarms.cancel(pending)
            pending.cancel()
            false
        }
        resolveSet(invoke, set)
    }

    /** Tells the page whether an alarm is really set: only then does it narrow its own blind wipe. */
    private fun resolveSet(invoke: Invoke, set: Boolean) {
        val ret = JSObject()
        ret.put("set", set)
        invoke.resolve(ret)
    }

    @Command
    fun cancel(invoke: Invoke) {
        dropAlarm(activity.applicationContext)
        invoke.resolve()
    }

    private fun dropAlarm(context: Context) {
        PendingIntent.getBroadcast(
            context,
            0,
            Intent(context, ClipClearReceiver::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_NO_CREATE,
        )?.let {
            context.getSystemService(AlarmManager::class.java).cancel(it)
            it.cancel()
        }
    }

    private fun clipStamp(context: Context): Long {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return 0
        return try {
            context.getSystemService(ClipboardManager::class.java).primaryClipDescription?.timestamp ?: 0
        } catch (_: Exception) {
            0
        }
    }
}

/** Clears the clipboard when the alarm goes off, by [ClearRules]. Nothing is logged. */
class ClipClearReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val due = intent.getLongExtra(EXTRA_DUE, 0)
        val own = intent.getLongExtra(EXTRA_STAMP, 0)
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
