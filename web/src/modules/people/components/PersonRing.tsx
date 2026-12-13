import { HeroFigure, HeroSlot } from '@/ui/identity';
import { useUiStore } from '@/stores/ui';
import { monogram } from '@/core/text/monogram';
import { ageOn, closeness, daysUntil, nextBirthday, whenLabel } from '../logic';
import type { Birthday } from '../schema';
import styles from './PersonRing.module.css';
import { tPeople } from '@/strings.people';

/**
 * A person's monogram in the list rows (content, not the module signature – that is the library's `avatarRing`, drawn
 * by the frame): the monogram inside a ring that fills as the birthday comes closer
 * (a month ahead is empty, the day itself is full). On the day itself a few small static confetti pieces sit
 * around the ring: very quiet, no motion. Decoration only; the name and the countdown are text beside it.
 * P3 tiles and the contact card draw it larger (`size`); "Bilder: Aufgeräumt" drops the arc and the confetti, the
 * countdown stays in words beside it.
 */
export function PersonRing({
  name,
  days,
  size = 2.75,
}: {
  name: string;
  /** Days until the birthday (0 = today); undefined without a birthday. */
  days?: number;
  /** Diameter in rem. */
  size?: number;
}) {
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  const fill = days === undefined || tidy ? 0 : Math.round(closeness(days) * 100);
  return (
    <span
      className={styles.ring}
      style={{
        width: `${size}rem`,
        fontSize: `${size * 0.34}rem`,
        ['--fill' as string]: `${fill}%`,
      }}
      data-confetti={days === 0 && !tidy ? 'true' : undefined}
      aria-hidden="true"
    >
      <span className={styles.face}>{monogram(name, { lastWord: true, spacesOnly: true })}</span>
    </span>
  );
}

/**
 * The `fokus` head of the people page: the next birthday is the one thing. QA 7 K3: the figure is a number, never the
 * name – the age the person turns („29 Jahre“), or the days until the birthday when the year is unknown; the name and
 * when stand in the context line („Anna Beispiel · Heute“). The frame draws the `avatarRing` mark beside it (slot S).
 */
export function NextBirthdayHead({
  name,
  birthday,
  today,
}: {
  name: string;
  birthday: Birthday;
  today: string;
}) {
  const days = daysUntil(birthday, today);
  const age = ageOn(birthday, nextBirthday(birthday, today));
  return (
    <HeroSlot area="figure">
      <div data-testid="avatar-signature">
        <HeroFigure
          label={tPeople.headLabel}
          value={String(age ?? days)}
          unit={age !== undefined ? tPeople.yearsUnit(age) : tPeople.daysUnit(days)}
          detail={`${name} · ${whenLabel(days)}`}
        />
      </div>
    </HeroSlot>
  );
}
