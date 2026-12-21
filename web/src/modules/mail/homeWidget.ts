/**
 * The Android home-screen widget „E-Mail“: only how many inbox conversations are unread, read from the saved headers'
 * plain `unread`/`inbox` flags (nothing is unsealed, no request is made). Never a sender, a subject or a snippet: the
 * home screen is seen by others and mail content stays in the app (manifest: no `aiSchema`, no data API). Runs as part
 * of the module's services, so a module that is off sends nothing; the demo mailbox counts only while no real one
 * is connected (as on the overview's card).
 */
import { liveQuery } from 'dexie';
import { onLangChange } from '@/core/i18n/lang';
import { getPlatform } from '@/core/platform';
import type { WidgetToday } from '@/core/platform/types';
import { tHomeWidgets } from '@/strings.homeWidgets';
import { DEMO_ACCOUNT } from './cache';
import { threadRepo } from './repo';

/** The unread inbox conversations of the saved headers (demo only while no real mailbox is saved). */
export async function unreadInbox(): Promise<number> {
  const rows = await threadRepo.active().toArray();
  const real = rows.some((r) => r.accountKey !== DEMO_ACCOUNT);
  return rows.filter((r) => r.inbox && r.unread && (!real || r.accountKey !== DEMO_ACCOUNT)).length;
}

/** The snapshot: a heading and the count in `footer` (the widget's one line). */
export function widgetMail(unread: number): WidgetToday {
  const s = tHomeWidgets.get().mail;
  return {
    heading: s.heading,
    lines: [],
    footer: unread > 0 ? s.unread(unread) : '',
    empty: s.allRead,
    stamp: '',
  };
}

/** Keeps „E-Mail“ current while the module runs (Android only); returns a stop function. */
export function startMailWidget(): () => void {
  const widgets = getPlatform().homeWidgets;
  if (!widgets) return () => undefined;
  let last = -1;
  let stopped = false;
  const push = (n: number, force = false) => {
    if (stopped || (!force && n === last)) return;
    last = n;
    void widgets.setMail(widgetMail(n)).catch(() => undefined);
  };
  const sub = liveQuery(unreadInbox).subscribe({ next: (n) => push(n), error: () => undefined });
  const stopLang = onLangChange(
    () =>
      void unreadInbox().then(
        (n) => push(n, true),
        () => undefined,
      ),
  );
  return () => {
    stopped = true;
    sub.unsubscribe();
    stopLang();
  };
}
