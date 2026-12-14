package io.github.sgnemo.taschenmesser.paymentnotes

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/**
 * Reads payment notifications of the apps the user ticked (docs/rules/payment-notifications.md).
 *
 * Rule 1: the first statement of [onNotificationPosted] is the allow-list check; any other app returns
 * at once, and with no app ticked the listener asks Android to unbind it. No other callback reads a
 * notification: the active, snoozed and removed ones and the connect callback are not overridden.
 * Rule 2: only title and text go to the app's parser ([NoteIntake]); they are not kept.
 * Rule 3: read-only – nothing here dismisses, snoozes or answers a notification or starts its actions.
 */
class PaymentNoteListener : NotificationListenerService() {
    override fun onCreate() {
        super.onCreate()
        current = this
    }

    override fun onDestroy() {
        if (current === this) current = null
        super.onDestroy()
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (!Notes.allows(this, sbn?.packageName)) return unbindWhenOff()
        val note = sbn ?: return
        val extras = note.notification?.extras ?: return
        Notes.intake(this).posted(
            note.packageName,
            extras.getCharSequence(Notification.EXTRA_TITLE),
            extras.getCharSequence(Notification.EXTRA_TEXT),
            note.postTime,
            NoteRules.dayOf(System.currentTimeMillis()),
        )
    }

    /** With no app ticked the listener is not needed: Android may drop the binding (the grant itself stays). */
    private fun unbindWhenOff() {
        if (Notes.ticked(this).isEmpty()) stop()
    }

    internal fun stop() {
        try {
            requestUnbind()
        } catch (_: RuntimeException) {
            // Not bound right now: nothing to unbind.
        }
    }

    companion object {
        /** The running listener, so switching off can unbind it at once. */
        @Volatile internal var current: PaymentNoteListener? = null
    }
}
