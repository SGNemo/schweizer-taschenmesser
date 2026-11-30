import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { today } from '@/core/time/now';
import { useMinuteNow } from '@/core/time/useMinuteNow';
import type { PartyVars } from '@/ui/scene/spots/party';
import { birthdaysSoon, daysUntil } from './logic';
import { personRepo } from './repo';
import type { Person } from './schema';

/**
 * The lampions' variables (pictures round 2, handoff 3 §1): `soon` = birthdays within the next 30 days, capped at six
 * (one lampion each), `days` to the nearest next birthday (`nextBirthday`; today = 0), `null` when nobody has one.
 * Two numbers: whose birthday, the age and the date never reach the picture.
 */
export function partyVars(people: readonly Pick<Person, 'birthday'>[], day: string): PartyVars {
  let days: number | null = null;
  for (const p of people) {
    if (!p.birthday) continue;
    const d = daysUntil(p.birthday, day);
    if (days === null || d < days) days = d;
  }
  return { soon: Math.min(6, birthdaysSoon(people, day)), days };
}

/** The birthday widget's picture vars (`picture.vars`): re-read at the minute tick, so the lampions light at midnight. */
export default function usePartyVars(): PartyVars | undefined {
  const people = useLiveQuery(() => personRepo.active().toArray(), []);
  useMinuteNow();
  const day = today();
  return useMemo(() => (people ? partyVars(people, day) : undefined), [people, day]);
}
