import { currencyOf, formatMoney } from '@/core/money';
import type { CalendarItem, CalendarSource } from '@/core/modules/types';
import { today } from '@/core/time/dates';
import { tDeadline } from '@/strings.deadline';
import { cancelDeadlinesInRange, chargesInRange, missedDeadline } from './logic';
import { subscriptionRepo } from './repo';
import { t } from '@/strings';
import { tSubscriptions } from '@/strings.subscriptions';

/** Charges and cancellation deadlines of active subscriptions. */
const source: CalendarSource = async (range) => {
  const subs = (await subscriptionRepo.active().toArray()).filter((s) => s.active);
  const items: CalendarItem[] = [];
  const day = today();
  for (const s of subs) {
    for (const date of chargesInRange(s, range.from, range.to)) {
      items.push({
        id: `${s.id}:charge:${date}`,
        source: 'subscriptions',
        kind: 'subscription',
        title: `${s.name} · ${formatMoney(s.amountMinor, currencyOf(s))}`,
        date,
        allDay: true,
        to: '/subscriptions',
      });
    }
    if (s.trialEndsOn && s.trialEndsOn >= range.from && s.trialEndsOn <= range.to)
      items.push({
        id: `${s.id}:trial:${s.trialEndsOn}`,
        source: 'subscriptions',
        kind: 'trial',
        title: t.subscriptions.ext.trial.calendar(s.name),
        date: s.trialEndsOn,
        allDay: true,
        to: '/subscriptions',
      });
    // Cancelled "zum" a date (`until`): no deadlines left, only the remaining charges.
    if (s.recurrence.until) continue;
    const missed = missedDeadline(s, day);
    for (const d of cancelDeadlinesInRange(s, range.from, range.to)) {
      const passed = missed?.deadline === d.deadline;
      items.push({
        id: `${s.id}:cancel:${d.deadline}`,
        source: 'subscriptions',
        kind: 'cancel',
        title: passed
          ? tDeadline.get().missedCalendar(s.name)
          : tSubscriptions.cancelCalendar(s.name),
        date: d.deadline,
        allDay: true,
        to: '/subscriptions',
      });
    }
  }
  return items;
};

export default source;
