import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useAmountMask } from '@/core/focus/maskAmounts';
import { useNow } from '@/core/focus/useNow';
import { formatClock } from '@/core/i18n/format';
import type { CalendarItem } from '@/core/modules/types';
import { addDaysStr, pastDay } from '@/core/time/dates';
import { t } from '@/strings';
import styles from './OverviewHead.module.css';
import { BlockReserve } from './BlockReserve';
import { buildHeadLines, clockOf, type HeadLinesInput } from './dayLines';
import { useNoteHeight } from './sizeMemory';

const dayPath = (date: string) => `/calendar?view=day&date=${date}`;

/**
 * The head's morning lines of „Kurz“ (QA 8 T2): „Heute“, „Fällig“, „Morgen“ – each one link with a small label and
 * plain text, no icon, no colour; a line without content is not there. Titles go through the amount mask, times
 * through the format region. The selection is `dayLines.ts`; this part keeps its own clock (30 s, as the card's „in
 * n Min“), so the overview itself does not render again for it.
 */
export function HeadLines({
  input,
  onHeight,
}: {
  input: Omit<HeadLinesInput, 'nowHhmm'>;
  /** Notes the lines' height: the overview reserves it at the next start (`sizeMemory.ts`). */
  onHeight?: (height: number) => void;
}) {
  const mask = useAmountMask();
  const ref = useNoteHeight<HTMLUListElement>(onHeight);
  const tick = useNow(30_000);
  const day = input.day;
  const lines = buildHeadLines({ ...input, nowHhmm: clockOf(tick) });
  const tl = t.home.lines;
  const named = (i: CalendarItem): ReactNode =>
    i.allDay || !i.time ? (
      mask(i.title)
    ) : (
      <>
        {formatClock(i.time)} {mask(i.title)}
      </>
    );
  const rows: { key: string; label: string; to: string; parts: ReactNode[] }[] = [];
  if (lines.today)
    rows.push({
      key: 'today',
      label: tl.today,
      to: dayPath(day),
      parts: [
        ...(lines.today.until !== undefined ? [tl.inMinutes(lines.today.until)] : []),
        ...lines.today.items.map(named),
        ...(lines.today.more > 0 ? [tl.more(lines.today.more)] : []),
      ],
    });
  if (lines.due)
    rows.push({
      key: 'due',
      label: tl.due,
      to: '/todos',
      parts: [
        ...lines.due.names.map((n) =>
          n.dueDate !== undefined ? (
            <>
              {mask(n.title)} {tl.since(pastDay(n.dueDate, day))}
            </>
          ) : (
            mask(n.title)
          ),
        ),
        ...(lines.due.more > 0 ? [tl.more(lines.due.more)] : []),
      ],
    });
  if (lines.tomorrow)
    rows.push({
      key: 'tomorrow',
      label: tl.tomorrow,
      to: dayPath(addDaysStr(day, 1)),
      parts: [
        named(lines.tomorrow.item),
        ...(lines.tomorrow.more > 0 ? [tl.more(lines.tomorrow.more)] : []),
      ],
    });
  if (rows.length === 0) return null;
  return (
    <ul ref={ref} className={styles.lines} aria-label={tl.label} data-testid="head-lines">
      {rows.map((r) => (
        <li key={r.key}>
          <Link to={r.to} className={styles.line} data-testid={`head-line-${r.key}`}>
            <span className={styles.lineLabel}>{r.label}</span>
            <span className={styles.lineText}>
              {r.parts.map((p, n) => (
                <Fragment key={n}>
                  {n > 0 ? ' · ' : null}
                  {p}
                </Fragment>
              ))}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The lines' space while the strip's and the agenda's data are read: their height last time (`sizeMemory.ts`). */
export function HeadLinesReserve({ height }: { height: number | string }) {
  return <BlockReserve height={height} className={styles.lines} testId="head-lines-reserve" />;
}
