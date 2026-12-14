/**
 * Cancellation deadlines as a source of the planner (`contributions.plannable`, docs/design/plan/CONCEPT.md §4):
 * „<Abo> kündigen“, 15 minutes, priority 3, the last day of the notice period (`core/deadline/notice.ts`
 * through `cancelDeadlinesInRange`) as a hard due. Since planner hub S2 (docs/design/planner-hub/CONCEPT-SOURCES.md
 * §3.2 row 4) the end of a trial („<Abo>: Probezeit endet“, its last day = the last day to cancel) is a deadline
 * too, and a deadline that has just passed (`missedDeadline`, the module's own „verpasst“, and a trial end, each for
 * `MISSED_RECENT_DAYS`) is still handed over with its date in the past, so the planner can say „Frist vorbei“
 * (P86). Only the NEXT of these per subscription, only for active subscriptions that are not cancelled already.
 * No write-back: cancelling stays in this module – the row gets `action` „Kündigen …“ instead, a route that opens
 * the subscription (CONCEPT-LINKS §2 L7; the page treats `?do=cancel` as untrusted and writes nothing).
 * A deadline the user let pass with „Läuft weiter“ (`keptDeadline`, package 4b) is not listed; the next one is.
 * Switch: `showInPlan`. A deadline asked into the plan from the page („In den Plan“, `plannedDeadline`, still the next one)
 * is listed regardless of that switch and of the horizon: the person asked for it (`planDeadline.ts`).
 */
import type { PlannableItem, PlannableSource } from '@/core/modules/types';
import { getSettings } from '@/core/settings/settings';
import { addDaysStr } from '@/core/time/dates';
import {
  cancelDeadlinesInRange,
  missedDeadline,
  MISSED_RECENT_DAYS,
  nextCancelDeadline,
} from './logic';
import { subscriptionRepo } from './repo';
import { settings } from './settings';
import { tSubscriptions } from '@/strings.subscriptions';

export const CANCEL_MINUTES = 15;
export const CANCEL_PRIORITY = 3;

/** The route of the plan row's „Kündigen …“: opens the subscription; the page reads `do` as untrusted. */
export const cancelRoute = (id: string): string =>
  `/subscriptions?open=${encodeURIComponent(id)}&do=cancel`;

type Deadline = { date: string; trial: boolean };

const source: PlannableSource = {
  async list(ctx) {
    const prefs = await getSettings('module.subscriptions', settings.schema, settings.defaults);
    const subs = (await subscriptionRepo.active().toArray()).filter(
      (s) => s.active && !s.recurrence.until,
    );
    const items: PlannableItem[] = [];
    for (const s of subs) {
      const candidates: Deadline[] = [];
      // Asked into the plan from the page: that deadline while it is the next one, or just passed (then the planner
      // says „Frist vorbei“, as for the automatic row); an older mark means nothing.
      const recentMissed = missedDeadline(s, ctx.today);
      const asked =
        s.plannedDeadline &&
        (nextCancelDeadline(s, ctx.today)?.deadline === s.plannedDeadline ||
          (recentMissed?.deadline === s.plannedDeadline &&
            recentMissed.deadline >= addDaysStr(ctx.today, -MISSED_RECENT_DAYS)))
          ? s.plannedDeadline
          : undefined;
      // „Läuft weiter“ decided this deadline: it is no thing to do any more (the next period's comes as usual).
      const open = (d: Deadline) => d.date !== s.keptDeadline;
      if (!prefs.showInPlan) {
        if (asked && open({ date: asked, trial: false }))
          items.push(item(s, { date: asked, trial: false }));
        continue;
      }
      if (asked) candidates.push({ date: asked, trial: false });
      // A passed deadline only while it is recent: for quarterly or longer cycles `missedDeadline` has no lower
      // limit, and a months-old row would hide the next real deadline (a trial end, say).
      const recent = addDaysStr(ctx.today, -MISSED_RECENT_DAYS);
      const missed = missedDeadline(s, ctx.today);
      if (missed && missed.deadline >= recent)
        candidates.push({ date: missed.deadline, trial: false });
      // The first deadline in range that is not decided already: after „Läuft weiter“ the next period's.
      const next = cancelDeadlinesInRange(s, ctx.today, ctx.until)
        .map((d) => d.deadline)
        .filter((d) => d !== s.keptDeadline)
        .sort()[0];
      if (next) candidates.push({ date: next, trial: false });
      const trial = s.trialEndsOn;
      if (trial && trial <= ctx.until && trial >= recent)
        candidates.push({ date: trial, trial: true });
      // One row per subscription: the earliest (a passed deadline first – it is the one at stake).
      const first = candidates.filter(open).sort((a, b) => a.date.localeCompare(b.date))[0];
      if (!first) continue;
      items.push(item(s, first));
    }
    return items;
  },
};

function item(s: { id: string; name: string; createdAt: number }, first: Deadline): PlannableItem {
  return {
    // The deadline is part of the id: the next period is a new thing to plan.
    id: first.trial ? `${s.id}:trial:${first.date}` : `${s.id}:${first.date}`,
    // The row is one deadline of the subscription: a link from or to it stores the subscription.
    entityId: s.id,
    kind: 'cancel',
    title: first.trial ? tSubscriptions.planTrialTitle(s.name) : tSubscriptions.planTitle(s.name),
    to: `/subscriptions?open=${encodeURIComponent(s.id)}`,
    durationMin: CANCEL_MINUTES,
    priority: CANCEL_PRIORITY,
    // A passed deadline keeps its date: the planner reads it as „Frist vorbei“, it is never moved forward.
    due: { date: first.date, hard: true },
    action: { label: tSubscriptions.planAction, to: cancelRoute(s.id) },
    createdAt: s.createdAt,
  };
}

export default source;
