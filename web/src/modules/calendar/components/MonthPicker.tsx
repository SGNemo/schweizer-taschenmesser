import { useState } from 'react';
import { dateTimeFormat } from '@/core/i18n/format';
import { parseDate, today } from '@/core/time/dates';
import { Button, Dialog, Icon, IconButton } from '@/ui';
import { tCalendar } from '@/strings.calendar';
import styles from '../routes/calendar.module.css';

const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));

/** The day a picked month opens on: today inside the running month, else the month's first day. */
export function pickedMonthDate(month: string, now = today()): string {
  return now.slice(0, 7) === month ? now : `${month}-01`;
}

/**
 * „Monat wählen“ (QA 8 K2): the phone's way to a month far away, in place of the year view. A year row ‹ 2026 ›,
 * twelve month buttons in three columns (the shown month pressed, the current month told by `aria-current` and an
 * underline, not by colour alone) and „Heute“. A month closes the sheet and shows that month.
 */
export function MonthPicker({
  open,
  date,
  onClose,
  onPick,
}: {
  open: boolean;
  /** The shown date: its month is marked, its year is where the sheet opens. */
  date: string;
  onClose: () => void;
  onPick: (date: string) => void;
}) {
  return open ? <MonthPickerSheet date={date} onClose={onClose} onPick={onPick} /> : null;
}

function MonthPickerSheet({
  date,
  onClose,
  onPick,
}: {
  date: string;
  onClose: () => void;
  onPick: (date: string) => void;
}) {
  const [year, setYear] = useState(Number(date.slice(0, 4)));
  const now = today();
  const long = dateTimeFormat({ month: 'long' });
  const pick = (next: string) => {
    onPick(next);
    onClose();
  };
  return (
    <Dialog open onClose={onClose} title={tCalendar.monthPicker.title}>
      <div className={styles.pickerYear}>
        <IconButton label={tCalendar.monthPicker.prevYear} onClick={() => setYear((y) => y - 1)}>
          <Icon name="chevronLeft" size={20} />
        </IconButton>
        <span className={styles.pickerYearNum} aria-live="polite">
          {year}
        </span>
        <IconButton label={tCalendar.monthPicker.nextYear} onClick={() => setYear((y) => y + 1)}>
          <Icon name="chevronRight" size={20} />
        </IconButton>
      </div>
      <div className={styles.pickerMonths} role="group" aria-label={tCalendar.monthPicker.months}>
        {MONTHS.map((mm) => {
          const month = `${year}-${mm}`;
          return (
            <button
              key={mm}
              type="button"
              className={styles.pickerMonth}
              aria-pressed={month === date.slice(0, 7)}
              aria-current={month === now.slice(0, 7) ? 'date' : undefined}
              data-testid="pick-month"
              data-autofocus={month === date.slice(0, 7) ? '' : undefined}
              onClick={() => pick(pickedMonthDate(month, now))}
            >
              {long.format(parseDate(`${month}-01`))}
            </button>
          );
        })}
      </div>
      <div className={styles.pickerFoot}>
        <Button variant="secondary" onClick={() => pick(now)}>
          {tCalendar.today}
        </Button>
      </div>
    </Dialog>
  );
}
