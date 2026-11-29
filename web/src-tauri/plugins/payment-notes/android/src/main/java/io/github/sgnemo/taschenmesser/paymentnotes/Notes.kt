package io.github.sgnemo.taschenmesser.paymentnotes

import android.content.ComponentName
import android.content.Context
import android.provider.Settings

/**
 * The Android glue shared by the listener and the plugin: the allow-list and the queue live in the
 * plugin's private preferences (one process, so both see the same values; the app's backup is off).
 * Nothing here is synced, logged or sent anywhere.
 */
internal object Notes {
    private const val PREFS = "nemo_payment_notes"
    private const val APPS = "apps"
    private const val QUEUE = "queue"

    @Volatile private var queue: NoteQueue? = null

    private fun prefs(ctx: Context) = ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** The ticked app ids (empty by default: then the listener reads nothing). */
    fun ticked(ctx: Context): Set<String> = prefs(ctx).getStringSet(APPS, emptySet())?.toSet() ?: emptySet()

    fun setTicked(ctx: Context, ids: Set<String>) {
        prefs(ctx).edit().putStringSet(APPS, ids).apply()
    }

    /** Rule 1 for the listener: the posting package is that of a ticked app. */
    fun allows(ctx: Context, pkg: String?): Boolean = NoteRules.allowed(pkg, ticked(ctx))

    fun queue(ctx: Context): NoteQueue {
        queue?.let { return it }
        synchronized(this) {
            queue?.let { return it }
            val p = prefs(ctx)
            return NoteQueue({ p.getString(QUEUE, null) }, { p.edit().putString(QUEUE, it).commit() })
                .also { queue = it }
        }
    }

    fun intake(ctx: Context) = NoteIntake({ ticked(ctx) }, queue(ctx))

    fun component(ctx: Context) = ComponentName(ctx, PaymentNoteListener::class.java)

    /** Whether Android lists the listener as granted (the user's own tap on the system page). */
    fun granted(ctx: Context): Boolean {
        val flat = Settings.Secure.getString(ctx.contentResolver, "enabled_notification_listeners") ?: return false
        val own = component(ctx)
        return flat.split(':').mapNotNull { ComponentName.unflattenFromString(it) }.any { it == own }
    }
}
