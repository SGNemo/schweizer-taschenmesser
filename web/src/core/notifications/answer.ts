/**
 * The two answers to a reminder, one rule for the in-app card and the notification centre. „Erledigt“ acknowledges
 * the reminder (its repeats end on every device); „Später“ writes a snooze entry and acknowledges the original. A
 * reminder whose source answers itself (`ownAnswer`, a planner time) hears the answer as the event
 * `reminder.answered` instead of a snooze entry: the source ticks the thing or moves its time, so the plan and the
 * reminder never disagree.
 */
import type { DueNotification } from '@/core/modules/types';
import { bus } from '@/core/events';
import { now } from '@/core/time/now';
import { ackNotification } from './ack';
import { baseKey } from './keys';
import { snoozeNotification, snoozeUntil, type SnoozeOption } from './snooze';

type Answered = Pick<DueNotification, 'key' | 'ownAnswer'>;

export async function answerDone(n: Answered): Promise<void> {
  const key = baseKey(n.key);
  await ackNotification(key);
  if (n.ownAnswer) await bus.emit('reminder.answered', { key, answer: 'done' });
}

export async function answerLater(
  n: Answered & Pick<DueNotification, 'title' | 'baseTitle' | 'body' | 'url'>,
  option: SnoozeOption,
  at: number = now(),
): Promise<void> {
  const key = baseKey(n.key);
  if (n.ownAnswer) {
    await ackNotification(key);
    await bus.emit('reminder.answered', { key, answer: 'later', until: snoozeUntil(option, at) });
    return;
  }
  await snoozeNotification({ ...n, title: n.baseTitle ?? n.title }, option, at);
  // "Später" ends the repeats of the original on every device, like "Erledigt".
  await ackNotification(key);
}
