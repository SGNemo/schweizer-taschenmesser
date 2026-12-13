import { getDaysInMonth, getISODay } from 'date-fns';
import { useEffect, useRef } from 'react';
import { parseDate } from '@/core/time/dates';
import { t } from '@/strings';
import { DayField, SelectField, TextField } from '@/ui';
import { monthName, weekdayShort, weekdayWords } from './describe';
import { usableSetPos, type Recurrence } from './types';
import styles from './RecurrenceEditor.module.css';

type Freq = Recurrence['freq'];
const UNIT: Record<Freq, string> = {
  get daily() {
    return t.recurrence.daysUnit;
  },
  get weekly() {
    return t.recurrence.weeksUnit;
  },
  get monthly() {
    return t.recurrence.monthsUnit;
  },
  get yearly() {
    return t.recurrence.yearsUnit;
  },
};

interface Props {
  value: Recurrence | undefined;
  onChange: (value: Recurrence | undefined) => void;
  /** Start date; used to pre-select sensible weekday / month day defaults. */
  startDate: string;
  /** Hide the "none" option (items that always repeat, e.g. subscriptions). */
  required?: boolean;
  /**
   * Monthly rules follow the day of `startDate` instead of offering a 31-day list (subscriptions:
   * the first-charge date already says the day). A rule that pins another day keeps the list.
   */
  followStartDay?: boolean;
  /** Hide the "Ende" choice (things that never end by their rule: household routines). */
  noEnd?: boolean;
  /**
   * Which part of the rule to show (default `all`). A dialog that puts the rarely needed part behind "Mehr Felder"
   * renders the editor twice: `basic` (how often: the frequency, the weekdays, the day of the month) in its body and
   * `more` (the interval "Alle (Monate)" and "Ende") inside `AdvancedFields` (subscriptions, design check G8).
   */
  parts?: 'all' | 'basic' | 'more';
  /**
   * Offer the n-th weekday of the start date ("2. Dienstag", "Letzter Freitag") for monthly and
   * yearly rules (calendar). The weekday and position follow the start date when it changes.
   */
  nthWeekday?: boolean;
}

interface NthChoice {
  pos: number;
  days: number[];
  /** Yearly rule of its own whose month is not the start's (its label and key name that month). */
  month?: number;
}

const nthKey = (c: NthChoice) => `pos:${c.pos}:${c.days.join('-')}${c.month ? `:${c.month}` : ''}`;
const dayOf = (startDate: string) => Number(startDate.slice(8, 10)) || 1;
const monthOf = (startDate: string) => Number(startDate.slice(5, 7)) || 1;

/**
 * The n-th weekday choices the start date offers: its position from the front (only up to the
 * 4th, a 5th is said as "last") and "last" when it lies in the month's final seven days.
 */
export function nthChoices(startDate: string): NthChoice[] {
  const date = parseDate(startDate);
  const day = date.getDate();
  const wd = getISODay(date);
  const out: NthChoice[] = [];
  if (day <= 28) out.push({ pos: Math.ceil(day / 7), days: [wd] });
  if (day + 7 > getDaysInMonth(date)) out.push({ pos: -1, days: [wd] });
  return out;
}

/** The rule's n-th weekday choice, if it has one. */
function currentNth(r: Recurrence, startDate: string): NthChoice | undefined {
  const pos = usableSetPos(r);
  if (pos === undefined) return undefined;
  const days = [...r.byWeekday!].sort((a, b) => a - b);
  const month = r.freq === 'yearly' ? r.monthOfYear : undefined;
  return month !== undefined && month !== monthOf(startDate) ? { pos, days, month } : { pos, days };
}

/**
 * The choices to list: those of the start date (only where the editor offers them), plus the rule's
 * own when it is none of them (imports, the assistant; other modules show it but offer no other).
 */
function choicesFor(r: Recurrence, startDate: string, offer: boolean): NthChoice[] {
  const list = offer ? nthChoices(startDate) : [];
  const cur = currentNth(r, startDate);
  return cur && !list.some((c) => nthKey(c) === nthKey(cur)) ? [...list, cur] : list;
}

/** True when the rule has no pinned day, or pins the day `startDate` already has. */
function followsStart(r: Recurrence, startDate: string): boolean {
  if (usableSetPos(r) !== undefined) return false;
  return r.byMonthDay === undefined || r.byMonthDay === Number(startDate.slice(8, 10));
}

function ends(r: Recurrence): 'never' | 'until' | 'count' {
  return r.until ? 'until' : r.count ? 'count' : 'never';
}

/** Form control for a recurrence rule (shared by reminders, calendar, subscriptions …). */
export function RecurrenceEditor({
  value,
  onChange,
  startDate,
  required,
  followStartDay,
  noEnd,
  parts = 'all',
  nthWeekday,
}: Props) {
  const basic = parts !== 'more';
  const more = parts !== 'basic';
  const set = (patch: Partial<Recurrence>) => value && onChange({ ...value, ...patch });

  // A rule on the n-th weekday follows a moved start: its weekday, and its position unless "last" still fits.
  const prevStart = useRef(startDate);
  useEffect(() => {
    if (prevStart.current === startDate) return;
    prevStart.current = startDate;
    if (!nthWeekday || !basic || !value || usableSetPos(value) === undefined) return;
    if ((value.byWeekday?.length ?? 0) !== 1) return; // "last weekday of the month" (imports) stays.
    const choices = nthChoices(startDate);
    const pick =
      choices.find((c) => c.pos === -1 && value.bySetPos === -1) ??
      choices.find((c) => c.pos !== -1) ??
      choices[0];
    if (!pick) return;
    const next = { ...value, byWeekday: pick.days, bySetPos: pick.pos };
    onChange(value.freq === 'yearly' ? { ...next, monthOfYear: monthOf(startDate) } : next);
  }, [startDate, nthWeekday, basic, value, onChange]);

  /** Picks a day choice: a month day ("13", "-1") or an n-th weekday key. */
  const offer = nthWeekday === true;
  function pickMonthDay(v: string) {
    const nth = value && choicesFor(value, startDate, offer).find((c) => nthKey(c) === v);
    if (nth) set({ byMonthDay: undefined, byWeekday: nth.days, bySetPos: nth.pos });
    else set({ byMonthDay: v ? Number(v) : undefined, byWeekday: undefined, bySetPos: undefined });
  }

  function pickYearDay(v: string) {
    const nth = value && choicesFor(value, startDate, offer).find((c) => nthKey(c) === v);
    // A choice of the start date counts in the start's month; the rule's own keeps its month.
    const fromStart = nthChoices(startDate).some((c) => nth && nthKey(c) === nthKey(nth));
    if (nth)
      set({
        byWeekday: nth.days,
        bySetPos: nth.pos,
        monthOfYear: fromStart ? monthOf(startDate) : (nth.month ?? value?.monthOfYear),
      });
    else set({ byWeekday: undefined, bySetPos: undefined, monthOfYear: undefined });
  }

  function changeFreq(freq: string) {
    if (freq === 'none') return onChange(undefined);
    const f = freq as Freq;
    const day = Number(startDate.slice(8, 10)) || 1;
    onChange({
      freq: f,
      interval: 1,
      ...(f === 'monthly' ? { byMonthDay: day } : {}),
    });
  }

  function toggleWeekday(wd: number) {
    if (!value) return;
    const cur = value.byWeekday ?? [];
    const next = cur.includes(wd)
      ? cur.filter((d) => d !== wd)
      : [...cur, wd].sort((a, b) => a - b);
    set({ byWeekday: next.length ? next : undefined });
  }

  if (!basic && !value) return null;
  const monthDay =
    basic && value?.freq === 'monthly' && !(followStartDay && followsStart(value, startDate));
  const weekdayChoices = value ? choicesFor(value, startDate, offer) : [];
  const dayOptions = (
    <>
      {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
        <option key={d} value={d}>
          {t.recurrence.dayNumber(d)}
        </option>
      ))}
      <option value="-1">{t.recurrence.lastDay}</option>
    </>
  );
  // Yearly: the start's date or its n-th weekday; a rule pinned to another date keeps its own form.
  const yearDay =
    !!value &&
    (currentNth(value, startDate) !== undefined ||
      (nthWeekday === true && value.byMonthDay === undefined));
  return (
    <div className={styles.wrap}>
      {basic ? (
        <SelectField
          label={t.recurrence.label}
          value={value?.freq ?? 'none'}
          onChange={(e) => changeFreq(e.target.value)}
        >
          {required ? null : <option value="none">{t.recurrence.none}</option>}
          <option value="daily">{t.recurrence.daily}</option>
          <option value="weekly">{t.recurrence.weekly}</option>
          <option value="monthly">{t.recurrence.monthly}</option>
          <option value="yearly">{t.recurrence.yearly}</option>
        </SelectField>
      ) : null}

      {value ? (
        <>
          {more || monthDay ? (
            <div className={styles.row}>
              {more ? (
                <div className={styles.grow}>
                  <TextField
                    label={`${t.recurrence.every} (${UNIT[value.freq]})`}
                    type="number"
                    min={1}
                    max={999}
                    value={value.interval ?? 1}
                    onChange={(e) =>
                      set({ interval: Math.max(1, Math.min(999, Number(e.target.value) || 1)) })
                    }
                  />
                </div>
              ) : null}
              {monthDay ? (
                <div className={styles.grow}>
                  <SelectField
                    label={t.recurrence.monthDay}
                    value={
                      currentNth(value, startDate)
                        ? nthKey(currentNth(value, startDate)!)
                        : String(value.byMonthDay ?? '')
                    }
                    onChange={(e) => pickMonthDay(e.target.value)}
                  >
                    {weekdayChoices.length ? (
                      // The weekday choices first, so they are not lost below 31 day numbers.
                      <optgroup label={t.recurrence.weekdayGroup}>
                        {weekdayChoices.map((c) => (
                          <option key={nthKey(c)} value={nthKey(c)}>
                            {t.recurrence.nthWeekday(c.pos, weekdayWords(c.days))}
                          </option>
                        ))}
                      </optgroup>
                    ) : null}
                    {weekdayChoices.length ? (
                      <optgroup label={t.recurrence.dateGroup}>{dayOptions}</optgroup>
                    ) : (
                      dayOptions
                    )}
                  </SelectField>
                </div>
              ) : null}
            </div>
          ) : null}

          {basic && value.freq === 'yearly' && yearDay ? (
            <SelectField
              label={t.recurrence.yearDay}
              value={currentNth(value, startDate) ? nthKey(currentNth(value, startDate)!) : 'date'}
              onChange={(e) => pickYearDay(e.target.value)}
            >
              <option value="date">
                {t.recurrence.yearlyDate(dayOf(startDate), monthName(monthOf(startDate)))}
              </option>
              {weekdayChoices.map((c) => (
                <option key={nthKey(c)} value={nthKey(c)}>
                  {t.recurrence.nthWeekdayIn(
                    c.pos,
                    weekdayWords(c.days),
                    monthName(c.month ?? monthOf(startDate)),
                  )}
                </option>
              ))}
            </SelectField>
          ) : null}

          {basic && value.freq === 'weekly' ? (
            <fieldset className={styles.fieldset}>
              <legend className={styles.legend}>{t.recurrence.weekdays}</legend>
              <div className={styles.chips}>
                {[1, 2, 3, 4, 5, 6, 7].map((wd) => (
                  <button
                    key={wd}
                    type="button"
                    className={styles.chip}
                    aria-pressed={value.byWeekday?.includes(wd) ?? false}
                    onClick={() => toggleWeekday(wd)}
                  >
                    {weekdayShort(wd)}
                  </button>
                ))}
              </div>
            </fieldset>
          ) : null}

          {noEnd || !more ? null : (
            <div className={styles.row}>
              <div className={styles.grow}>
                <SelectField
                  label={t.recurrence.ends}
                  value={ends(value)}
                  onChange={(e) => {
                    const v = e.target.value;
                    set({
                      until: v === 'until' ? startDate : undefined,
                      count: v === 'count' ? 10 : undefined,
                    });
                  }}
                >
                  <option value="never">{t.recurrence.endsNever}</option>
                  <option value="until">{t.recurrence.endsOn}</option>
                  <option value="count">{t.recurrence.endsAfter}</option>
                </SelectField>
              </div>
              {value.until ? (
                <div className={styles.grow}>
                  <DayField
                    label={t.recurrence.endDate}
                    min={startDate}
                    value={value.until}
                    onChange={(day) => day && set({ until: day })}
                    required
                  />
                </div>
              ) : null}
              {value.count ? (
                <div className={styles.grow}>
                  <TextField
                    label={t.recurrence.count}
                    type="number"
                    min={1}
                    value={value.count}
                    onChange={(e) => set({ count: Math.max(1, Number(e.target.value) || 1) })}
                  />
                </div>
              ) : null}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
