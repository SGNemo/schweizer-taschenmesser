import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { today } from '@/core/time/now';
import { useMinuteNow } from '@/core/time/useMinuteNow';
import type { PartyVars } from '@/ui/scene/spots/party';
import { daysUntil } from './logic';
import { personRepo } from './repo';
import type { Person } from './schema';

/**
 * The lampions' variables (living scenes, package 7, modules/extras.md): the days to the nearest next birthday
 * (`nextBirthday`; today = 0), `{ days: null }` when nobody has one – the plain cabin. Whose birthday, the age and how
 * many never reach the picture.
 */
export function partyVars(people: readonly Pick<Person, 'birthday'>[], day: string): PartyVars {
  let days: number | null = null;
  for (const p of people) {
    if (!p.birthday) continue;
    const d = daysUntil(p.birthday, day);
    if (days === null || d < days) days = d;
  }
  return { days };
}

/** The birthday widget's picture vars (`picture.vars`): re-read at the minute tick, so the lampions light at midnight. */
export default function usePartyVars(): PartyVars | undefined {
  const people = useLiveQuery(() => personRepo.active().toArray(), []);
  useMinuteNow();
  const day = today();
  return useMemo(() => (people ? partyVars(people, day) : undefined), [people, day]);
}
