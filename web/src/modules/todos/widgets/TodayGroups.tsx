import { Link } from 'react-router';
import { useAmountMask } from '@/core/focus/maskAmounts';
import { tapTodayRow, type TodayEntry, type TodayGroups } from '@/core/modules/contributions';
import { undoableWithToast } from '@/core/undo/withToast';
import { t } from '@/strings';
import { DoneTick } from '@/ui';
import { markAct } from '@/ui/scene';
import styles from './NextWidget.module.css';

/** At most this many rows (chips) per group on the card „Heute“ (QA round 7 H3); the rest is one link away. */
export const TODAY_GROUP_ROWS = 3;

/** The module card each group stands for: hidden there („Ausblenden“), the group stays away from the card „Heute“. */
export const GROUP_CARD = { due: 'routines:due', habits: 'habits:today' } as const;

/** True when the card has a group to show (a group with no row of the day stays away). */
export const hasTodayRows = (g: TodayGroups | undefined): boolean =>
  (g?.due?.length ?? 0) > 0 || (g?.habits?.length ?? 0) > 0;

/** „1 weitere“ under a group: the module's page, where the rest stands. */
function More({ rows }: { rows: readonly TodayEntry[] }) {
  const n = rows.length - TODAY_GROUP_ROWS;
  if (n <= 0) return null;
  return (
    <Link to={`/${rows[0]!.moduleId}`} className={styles.headLink}>
      {t.focus.todayCard.more(n)}
    </Link>
  );
}

/**
 * The card „Heute“'s module groups (QA round 7 H3): „Heute dran“ (routines, a tick with „Rückgängig“) and „Gewohnheiten“
 * (chips „+1“ / „Erledigt“; no count, no percent). The rows come from the modules' `plannable.todayRows`; a group shows
 * only with a row of the day, at most three.
 */
export function TodayGroupsPart({
  groups,
  day,
  narrow,
}: {
  groups: TodayGroups;
  day: string;
  /** One column (phone): the chips stay on one line and scroll sideways. */
  narrow?: boolean;
}) {
  const mask = useAmountMask();
  const due = groups.due ?? [];
  const habits = groups.habits ?? [];
  const tap = (r: TodayEntry) => {
    // the user's own tap: the module's picture may answer it
    markAct(r.moduleId);
    const message =
      r.tap === 'tick'
        ? t.focus.todayCard.ticked(r.title)
        : r.tap === 'plus'
          ? t.focus.todayCard.plusFor(r.title)
          : t.focus.todayCard.markFor(r.title);
    void undoableWithToast(message, message, () => tapTodayRow(r, day));
  };
  return (
    <>
      {due.length > 0 ? (
        <div className={styles.group} data-testid="today-due">
          <p className={styles.groupHead}>
            <span className={styles.caps}>{t.focus.todayCard.due}</span>
            <More rows={due} />
          </p>
          <ul className={styles.rows}>
            {due.slice(0, TODAY_GROUP_ROWS).map((r) => (
              <li key={`${r.moduleId}:${r.id}`} className={styles.row}>
                <DoneTick
                  labelVisible
                  label={mask(r.title)}
                  checked={false}
                  onChange={() => tap(r)}
                />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {habits.length > 0 ? (
        <div className={styles.group} data-testid="today-habits">
          <p className={styles.groupHead}>
            <span className={styles.caps}>{t.focus.todayCard.habits}</span>
            <More rows={habits} />
          </p>
          <ul className={narrow ? `${styles.chips} ${styles.chipsLine}` : styles.chips}>
            {habits.slice(0, TODAY_GROUP_ROWS).map((r) => (
              <li key={`${r.moduleId}:${r.id}`}>
                {r.done ? (
                  <span className={`${styles.chip} ${styles.chipDone}`}>
                    <span aria-hidden="true">✓</span>
                    <span className="sr-only">{t.focus.todayCard.reached(r.title)}</span>
                    <span aria-hidden="true">{mask(r.title)}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    className={styles.chip}
                    // the name in the order the chip shows it ("Wasser trinken +1"): axe, WCAG 2.5.3
                    aria-label={
                      r.tap === 'plus'
                        ? `${r.title} ${t.focus.todayCard.plus}`
                        : t.focus.todayCard.markFor(r.title)
                    }
                    onClick={() => tap(r)}
                  >
                    <span>{mask(r.title)}</span>
                    <span className={styles.chipAct}>
                      {r.tap === 'plus' ? t.focus.todayCard.plus : t.focus.todayCard.mark}
                    </span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
