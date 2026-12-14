import { bus } from '@/core/events';
import { carryOverSettings as carryOver } from '@/core/settings/carryOver';
import { moveEventDay } from './moveRequest';

/** The retired `reminders` module's default time, unless `defaultReminderTime` was already chosen here. */
export const carryOverSettings = (): Promise<void> =>
  carryOver({
    from: 'reminders',
    to: 'calendar',
    fields: { defaultReminderTime: ['defaultTime', 'string'] },
  });

export default function start(): () => void {
  void carryOverSettings();
  // The planner's „Verschieben …“ of an appointment (QA 7 P28): only own single events, read and written here.
  return bus.on('calendar.moveRequested', async ({ eventId, from, to }) => {
    await moveEventDay(eventId, from, to);
  });
}
