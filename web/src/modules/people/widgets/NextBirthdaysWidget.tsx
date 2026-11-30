import { useLiveQuery } from 'dexie-react-hooks';
import { today } from '@/core/time/dates';
import { dueState } from '@/core/time/due';
import { t } from '@/strings';
import { DueList } from '@/ui';
import { CardPicture } from '@/ui/scene';
import { birthdaysSoon, nextBirthday, sortByNext } from '../logic';
import { giftRepo, personRepo } from '../repo';

/** Birthdays count as "soon" two weeks ahead, longer than a due date. */
const SOON_DAYS = 14;

/**
 * The next birthdays. The summary counts the birthdays within 30 days (the lampions' number, as text); the last line
 * says how many gifts are still open (pictures round 2, handoff 3 §2).
 */
export default function NextBirthdaysWidget() {
  const data = useLiveQuery(async () => {
    const [people, gifts] = await Promise.all([
      personRepo.active().toArray(),
      giftRepo.active().toArray(),
    ]);
    return { people, open: gifts.filter((g) => g.status !== 'given').length };
  }, []);
  const day = today();
  const soon = data ? birthdaysSoon(data.people, day) : 0;
  return (
    <>
      <DueList
        loading={!data}
        empty={t.people.widgetEmpty}
        emptyAction={{ label: t.homeEmpty.people, to: '/people?new=1' }}
        summary={soon > 0 ? t.people.widgetSoon(soon) : undefined}
        entries={sortByNext(
          (data?.people ?? []).filter((p) => p.birthday),
          day,
        ).map((p) => {
          const s = dueState(nextBirthday(p.birthday!, day), day, { soonDays: SOON_DAYS });
          return { key: p.id, title: p.name, tone: s.tone, label: s.label };
        })}
        moreLabel={t.widgets.more}
        foot={data && data.open > 0 ? t.people.widgetSummary(data.open) : undefined}
      />
      {/* lampions at the fence (living scenes, package 7): shown only where the overview gives the card a scene */}
      <CardPicture widgetKey="people:next" />
    </>
  );
}
