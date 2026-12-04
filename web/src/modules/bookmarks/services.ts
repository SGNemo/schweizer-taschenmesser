import { bus } from '@/core/events';
import { dateTimeFormat } from '@/core/i18n/format';
import { parseDate } from '@/core/time/dates';
import { today } from '@/core/time/now';
import { undoable, undoEntry } from '@/core/undo';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { findDuplicate, normalizeUrl } from './logic';
import { fetchPreviewFor, previewEnabled } from './preview';
import { itemRepo } from './repo';
import { KINDS, type Kind } from './schema';
import { getThinkLength, thinkUntilFrom } from './thinkLength';
import { tBookmarks } from '@/strings.bookmarks';

/** "Do., 19. Nov." – the day a Bedenkzeit ends, in toasts and row meta. */
export const thinkDay = (d: string): string =>
  dateTimeFormat({ weekday: 'short', day: 'numeric', month: 'short' }).format(parseDate(d));

/** Opens an in-app route from outside React (the router follows `popstate`). */
function openRoute(route: string): void {
  history.pushState(null, '', route);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

const kindOf = (kind: string | undefined, fallback: Kind): Kind =>
  (KINDS as readonly string[]).includes(kind ?? '') ? (kind as Kind) : fallback;

/**
 * Stores a requested item once: a link by its address (same address = same entry); without a link ("Geht das?" →
 * "Auf die Bedenkzeit-Liste", finance & saving package 2) by its title, as a thing to buy with its price and a
 * Bedenkzeit from the kept length. The Merkliste created it, so it shows the toast ("Ansehen · Rückgängig").
 */
export async function addRequested(req: {
  title: string;
  url?: string;
  note?: string;
  kind?: string;
  tags?: string[];
  priceCents?: number;
  thinkUntil?: string;
}): Promise<void> {
  const tags = [...new Set((req.tags ?? []).map((x) => x.trim()).filter(Boolean))].slice(0, 10);
  const existing = await itemRepo.active().toArray();
  if (!req.url) {
    const title = req.title.trim();
    if (!title) return;
    const same = findDuplicate(existing, { title });
    if (same) {
      // Already on the list: say where, change nothing.
      if (same.thinkUntil && !same.done)
        useUiStore
          .getState()
          .toast(tBookmarks.think.toast(thinkDay(same.thinkUntil)), undefined, 'check', {
            label: tBookmarks.think.view,
            run: () => openRoute('/bookmarks'),
          });
      return;
    }
    const price =
      Number.isInteger(req.priceCents) && (req.priceCents ?? 0) >= 1 ? req.priceCents : undefined;
    const thinkUntil = req.thinkUntil ?? thinkUntilFrom(today(), await getThinkLength());
    const { entry } = await undoable(tBookmarks.think.group, () =>
      itemRepo.create({
        title,
        kind: kindOf(req.kind, 'buy'),
        tags,
        note: req.note,
        done: false,
        started: false,
        ...(price ? { priceCents: price } : {}),
        ...(thinkUntil ? { thinkUntil } : {}),
      }),
    );
    const { toast } = useUiStore.getState();
    toast(
      thinkUntil ? tBookmarks.think.toast(thinkDay(thinkUntil)) : tBookmarks.think.group,
      entry
        ? {
            label: t.ui.undo,
            // "Rückgängig" removes the item it created.
            run: () => void undoEntry(entry.id).then((ok) => !ok && toast(t.ui.undoFailed)),
          }
        : undefined,
      'check',
      { label: tBookmarks.think.view, run: () => openRoute('/bookmarks') },
    );
    return;
  }
  const url = normalizeUrl(req.url);
  if (!url) return;
  if (findDuplicate(existing, { title: req.title, url })) return;
  const created = await itemRepo.create({
    title: req.title.trim() || url,
    url,
    kind: kindOf(req.kind, 'read'),
    tags,
    note: req.note,
    done: false,
    started: false,
  });
  if (await previewEnabled()) void fetchPreviewFor(created.id, url);
}

/** Runs while the bookmarks module is enabled: reacts to `bookmark.requested`. */
export default function start(): () => void {
  return bus.on('bookmark.requested', (req) => addRequested(req));
}
