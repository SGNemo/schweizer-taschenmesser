/**
 * "Bedenkzeit vorbei" (CONCEPT §5, COPY §5): a soft reminder, only with the switch on (off by default). One per item
 * the morning after its Bedenkzeit, never a follow-up; several ending together come as one. Quiet hours, the
 * per-hour limit and "Später" are the calm policy's (`core/notifications/collect.ts`); `soft` lets the quiet hours
 * move it. Nothing happens to the item by itself.
 */
import { getHideValues } from '@/core/focus/hideValues';
import type { DueNotification, NotificationSource } from '@/core/modules/types';
import { getSettings } from '@/core/settings/settings';
import { addDaysStr, toEpoch } from '@/core/time/dates';
import { thinkGroup } from './logic';
import { itemRepo } from './repo';
import { settings, settingsSchema, type BookmarksSettings } from './settings';
import { tBookmarks } from '@/strings.bookmarks';

/** The morning after the last day of the Bedenkzeit. */
export const THINK_REMINDER_TIME = '09:00';

const source: NotificationSource = async ({ from, to }) => {
  const prefs = await getSettings(
    'module.bookmarks',
    settingsSchema,
    settings.defaults as BookmarksSettings,
  );
  if (!prefs.thinkReminder) return [];
  const due = new Map<number, { id: string; title: string }[]>();
  for (const i of thinkGroup(await itemRepo.active().toArray())) {
    const at = toEpoch(addDaysStr(i.thinkUntil!, 1), THINK_REMINDER_TIME);
    if (at <= from || at > to) continue;
    due.set(at, [...(due.get(at) ?? []), { id: i.id, title: i.title }]);
  }
  if (due.size === 0) return [];
  const hide = await getHideValues();
  const out: DueNotification[] = [];
  for (const [at, list] of due) {
    const one = list.length === 1 ? list[0]! : undefined;
    out.push({
      // Stable per item and Bedenkzeit: the same item never reminds twice for one Bedenkzeit.
      key: one
        ? `bookmarks:think:${one.id}:${at}`
        : `bookmarks:think:${at}:${list.map((x) => x.id).join(',')}`,
      at,
      title: one
        ? hide
          ? tBookmarks.think.notifyHidden
          : tBookmarks.think.notifyTitle(one.title)
        : tBookmarks.think.notifyTitleMany(list.length),
      body: tBookmarks.think.notifyBody,
      url: '/bookmarks',
      soft: true,
    });
  }
  return out;
};

export default source;
