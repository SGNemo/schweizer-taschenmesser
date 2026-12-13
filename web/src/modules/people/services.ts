import { bus } from '@/core/events';
import { carryOverSettings as carryOver } from '@/core/settings/carryOver';
import { addIdea } from './inbox';
import { safeHttpUrl } from '@/core/net/safeUrl';

/** The birthday reminder settings of the retired `birthdays` module, while people has no settings yet. */
export const carryOverSettings = (): Promise<void> =>
  carryOver({
    from: 'birthdays',
    to: 'people',
    fields: {
      remindDaysBefore: ['remindDaysBefore', 'number'],
      remindTime: ['remindTime', 'string'],
    },
    onlyIntoEmpty: true,
  });

export default function start(): () => void {
  void carryOverSettings();
  // Only http(s) links are kept; the title is trimmed to what a gift title can hold.
  return bus.on('gift.requested', (req) => {
    const title = req.title.trim().slice(0, 200);
    if (!title) return;
    const url = req.url ? safeHttpUrl(req.url, { guessScheme: true }) : undefined;
    return addIdea({
      title,
      ...(url ? { url } : {}),
      ...(req.priceCents !== undefined ? { priceCents: req.priceCents } : {}),
    });
  });
}
