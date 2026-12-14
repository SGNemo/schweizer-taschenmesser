/**
 * The PC's notification (package 4): one per burst of arrivals from the phone, `soft` (quiet hours move it, the
 * per-hour limit folds it, game mode silences it – the calm policy applies as to every automatic extra), `local`
 * (never uploaded for Web Push). Text: counts only – never a text, a link, a file name, a size or a device name.
 * Off by default; the PC only (the phone has no system notification in v1). A click opens the page, where
 * „Alle n annehmen“ is the user's own act.
 */
import type { DueNotification, NotificationSource } from '@/core/modules/types';
import { getPlatform } from '@/core/platform';
import { getSettings } from '@/core/settings/settings';
import { loadBursts, type Burst } from './notice';
import { settings, type ExchangeSettings } from './settings';
import { tExchange } from '@/strings.exchange';

/** The words of one burst (counts only). */
export function burstText(b: Burst): { title: string; body: string } {
  const s = tExchange.notice;
  const parts: string[] = [];
  if (b.items > 0) parts.push(s.items(b.items));
  if (b.files > 0) parts.push(s.files(b.files));
  if (b.asking > 0) parts.push(tExchange.widget.asking(b.asking));
  return { title: s.title, body: parts.join(' · ') };
}

const source: NotificationSource = async (range) => {
  if (getPlatform().exchange.side !== 'pc') return [];
  const prefs = (await getSettings(
    'module.exchange',
    settings.schema,
    settings.defaults,
  )) as ExchangeSettings;
  if (!prefs.notify) return [];
  const out: DueNotification[] = [];
  for (const b of await loadBursts()) {
    if (b.at <= range.from || b.at > range.to) continue;
    out.push({
      key: `exchange-new:${b.at}`,
      at: b.at,
      ...burstText(b),
      url: '/exchange',
      soft: true,
      local: true,
    });
  }
  return out;
};

export default source;
