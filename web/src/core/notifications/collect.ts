/**
 * Everything that wants to notify, in one place: the modules' sources plus the app's own ("Später",
 * end of a focus round), passed through the calm policy (quiet hours, limit per hour). All channels
 * (in-app scheduler, Android schedule, Web Push upload) call this, so they agree.
 */
import { automationDue } from '@/core/automation/notices';
import { focusEndDue } from '@/core/focus/notify';
import { collectNotifications } from '@/core/modules/contributions';
import type { DueNotification, ModuleManifest } from '@/core/modules/types';
import { getPlatform } from '@/core/platform';
import { getFocusSettings } from '@/core/settings/focus';
import { t } from '@/strings';
import { getGameSettings, quietChannelWanted } from './gameMode';
import { getMute } from './mute';
import { manifestsForChannel, type Channel } from './channels';
import { applyPolicy, quietSpan } from './policy';
import { getSnoozed, snoozedDue } from './snooze';
import { noteSource } from './source';

/**
 * `channel` limits the module sources to those not switched off for it in Settings → Benachrichtigungen
 * (the app's own "Später" and focus-round notices always pass); without it every source counts.
 */
export async function collectDue(
  range: { from: number; to: number },
  manifests: readonly ModuleManifest[],
  channel?: Channel,
): Promise<DueNotification[]> {
  const settings = await getFocusSettings();
  const quiet = settings.quietHours
    ? { from: settings.quietFrom, to: settings.quietTo }
    : undefined;
  // Quiet hours and a pause move automatic extras to their end: the query starts as far back as
  // they reach, so an extra moved into the range is found however long the quiet time is.
  const quietBack = quiet ? quietSpan(quiet) : 0;
  // A pause that already ended still covers the repeats that fell inside it.
  const mute = getMute(range.from - quietBack);
  const back = Math.max(quietBack, mute ? range.from - mute.from : 0);
  const wide = { from: range.from - back, to: range.to };
  const [fromModules, snoozed, focus, rules] = await Promise.all([
    collectNotifications(wide, manifestsForChannel(manifests, settings.notifyChannels, channel)),
    getSnoozed(range.from).catch(() => []),
    focusEndDue().catch(() => []),
    automationDue(wide).catch(() => []),
  ]);
  // A second "Später" on a snoozed reminder keeps its module.
  for (const e of snoozed) if (e.source) noteSource(`snooze:${e.id}`, e.source);
  const active = new Set(manifests.map((m) => m.id));
  const own = [...snoozedDue(snoozed, wide, getPlatform().kind, active), ...focus, ...rules];
  const adjusted = applyPolicy(
    [...fromModules, ...own],
    {
      quiet,
      maxPerHour: settings.maxPerHour,
      mute,
      quietAll: quietChannelWanted(getPlatform().kind, getGameSettings()),
    },
    t.notifications.summary,
  );
  return adjusted.filter((n) => n.at > range.from && n.at <= range.to);
}
