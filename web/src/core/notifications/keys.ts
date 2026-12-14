/**
 * Notification keys: repeats, stages and the OS tag. No imports, so the service worker (`sw.ts`) can use
 * the same rules as the app.
 */

/** `…:r3` = third repeat of an unanswered reminder ("Ruhige Erinnerungen"). */
const REPEAT_RE = /:r\d+$/;
export const isRepeatKey = (key: string): boolean => REPEAT_RE.test(key);

/** The reminder an extra notification (`…:s60` stage, `…:f` old follow-up, `…:r2` repeat) belongs to. */
export const baseKey = (key: string): string => key.replace(/:(s\d+|f|r\d+)$/, '');

/**
 * The OS tag of a notification: a repeat replaces the earlier popup of its reminder instead of piling
 * up. The one rule for every channel that shows popups (local scheduler, Web Push in `sw.ts`), so a
 * notification shown by two of them appears only once.
 */
export const notificationTag = (key: string): string => (isRepeatKey(key) ? baseKey(key) : key);
