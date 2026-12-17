import { useLiveQuery } from 'dexie-react-hooks';
import { type KeyboardEvent, useState } from 'react';
import type { PlannableEntry } from '@/core/modules/contributions';
import { dayName } from '@/core/plan/explain';
import { addDaysStr, formatDay, isoWeekday } from '@/core/time/dates';
import { DAY_PARTS, type DayPart } from '@/core/plan/types';
import { now as clockNow, today } from '@/core/time/now';
import { t } from '@/strings';
import {
  Button,
  Checkbox,
  Chip,
  Chips,
  Dialog,
  Icon,
  IconButton,
  Segmented,
  TextField,
} from '@/ui';
import {
  asBreak,
  BREAK_CHOICES,
  ESTIMATE_CHOICES,
  keepOnly,
  makeSmaller,
  SPLIT_DEFAULT,
  splitChoices,
  moveAppointment,
  moveMany,
  moveTo,
  type RestTarget,
  setEstimate,
  setPart,
  setRemind,
} from '../actions';
import { BOARD_DAYS } from '../calendar';
import { measureKey, recordsOf } from '../measure';
import { compact } from './capacity';
import styles from '../routes/planner.module.css';
import { tPlanner } from '@/strings.planner';

/**
 * Which choice of a row is open: „Als Pause …“ (`date` = the row's day on the board; a waiting thing has none and
 * passes today), „Dauer …“ or „Tagesabschnitt …“.
 */
export type RowChoiceState =
  | { kind: 'break'; entry: PlannableEntry; date: string }
  | { kind: 'estimate'; entry: PlannableEntry; current?: number }
  /** „Kleiner machen …“ (use case „Tag kippt“, P1): the first step today, the rest its own thing. */
  | { kind: 'smaller'; entry: PlannableEntry; estimate: boolean; whole?: number }
  | { kind: 'part'; entry: PlannableEntry; current?: DayPart }
  /** „Erinnern um …“: the row's day and its time, if it has one. */
  | { kind: 'remind'; entry: PlannableEntry; date: string; current?: string; loud?: true }
  /** „Verschieben …“: `on` = the day the row lies on (none while it has no day). */
  | { kind: 'move'; entry: PlannableEntry; on?: string }
  /** „Verschieben …“ of an appointment (QA 7 P28): the calendar moves its own event from `on`. */
  | { kind: 'moveAppointment'; title: string; eventId: string; on: string }
  /** „Auf einen Tag …“ of a selection (tab „Noch offen“, package 3): one day for all of them, one undo. */
  | { kind: 'moveMany'; entries: readonly PlannableEntry[]; onDone?: () => void }
  /**
   * „Nur das hier“ (use case „Tag kippt“): what stays on `date` (item keys, the first one is the starting point) and
   * the rest, which goes in one move. `later`: some source of the rest keeps things for later.
   */
  | {
      kind: 'rest';
      date: string;
      keep: readonly string[];
      rest: readonly PlannableEntry[];
      later: boolean;
      onDone?: () => void;
    };

/**
 * The small sheet behind one ⋯ entry (REVIEW-FABLE R8: one entry opens the choice instead of a menu row per
 * value): the break lengths 1 h · 2 h · 3 h, the estimates 5 · 15 · 30 · 60 Min, or the day parts
 * Vormittag · Nachmittag · Abend · Ohne (package 4b), or – „Verschieben …“ (R2) – the days of the week. One tap
 * acts and closes; the toast carries the undo.
 */
/** „Verschieben …“ shows one week (QA 7 P31); ‹ › page by a week. */
const PICK_DAYS = BOARD_DAYS;

/**
 * The quick choices before the week (QA 7 P31): „Heute“, „Morgen“ and – on Monday to Thursday – „Wochenende“ (the coming
 * Saturday). On a Friday „Morgen“ is that Saturday already, on the weekend the next one is a week away: no third chip.
 */
export function quickDays(from: string): { key: 'today' | 'tomorrow' | 'weekend'; date: string }[] {
  const out: { key: 'today' | 'tomorrow' | 'weekend'; date: string }[] = [
    { key: 'today', date: from },
    { key: 'tomorrow', date: addDaysStr(from, 1) },
  ];
  const wd = isoWeekday(from);
  if (wd <= 4) out.push({ key: 'weekend', date: addDaysStr(from, 6 - wd) });
  return out;
}

/**
 * The days of „Verschieben …“: „Heute · Morgen · Wochenende“ first (the focus on „Heute“, QA 7 P16), then one week
 * from today, ‹ › for the week before or after – a day in three weeks is ⋯ · „Verschieben …“ · › › · the day. Every
 * chip is a whole touch target (44 px). One tap on a day acts.
 */
function DayPick({
  label,
  first,
  on,
  onPick,
}: {
  label: string;
  /** The first day offered: today. */
  first: string;
  /** The day the thing lies on (selected), if any. */
  on?: string;
  onPick: (date: string) => void;
}) {
  const r = t.planner.row;
  const [offset, setOffset] = useState(0);
  // Arrow keys walk the chips (package 5, the move by keyboard): ← → a chip; Enter acts.
  const onArrows = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = ({ ArrowRight: 1, ArrowLeft: -1 } as Record<string, number>)[e.key];
    if (!step) return;
    const chips = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button')];
    const at = chips.indexOf(document.activeElement as HTMLButtonElement);
    const to = chips[at + step];
    if (at < 0 || !to) return;
    e.preventDefault();
    to.focus();
  };
  const from = addDaysStr(first, offset);
  const dates = Array.from({ length: PICK_DAYS }, (_, i) => addDaysStr(from, i));
  return (
    <div className={styles.pickDays}>
      <div onKeyDown={onArrows}>
        <Chips label={r.moveQuick}>
          {quickDays(first).map((q) => (
            <Chip
              key={q.key}
              label={r.moveQuickDay[q.key]}
              selected={on === q.date}
              focusFirst={q.key === 'today'}
              onClick={() => onPick(q.date)}
            />
          ))}
        </Chips>
      </div>
      <div className={styles.pickPaging}>
        <IconButton
          className={styles.bandControl}
          label={r.moveWeekPrev}
          disabled={offset === 0}
          onClick={() => setOffset((o) => Math.max(0, o - PICK_DAYS))}
        >
          <Icon name="chevronLeft" size={16} />
        </IconButton>
        <span className={styles.pickRange}>
          {tPlanner.board.range(
            `${dayName(dates[0]!)} ${formatDay(dates[0]!, 'd.')}`,
            `${dayName(dates.at(-1)!)} ${formatDay(dates.at(-1)!, 'd. MMM')}`,
          )}
        </span>
        <IconButton
          className={styles.bandControl}
          label={r.moveWeekNext}
          onClick={() => setOffset((o) => o + PICK_DAYS)}
        >
          <Icon name="chevronRight" size={16} />
        </IconButton>
      </div>
      <div className={styles.pickWeek} onKeyDown={onArrows}>
        <Chips label={label}>
          {dates.map((date) => (
            <Chip
              key={date}
              // „Mi 18.“ – weekday and day, as on the week band's tiles.
              label={`${dayName(date)} ${formatDay(date, 'd.')}`}
              selected={on === date}
              onClick={() => onPick(date)}
            />
          ))}
        </Chips>
      </div>
    </div>
  );
}

export function RowChoice({
  choice,
  days,
  titles,
  onClose,
}: {
  choice: RowChoiceState | undefined;
  /** The days „Verschieben …“ offers: the board's days from today ('YYYY-MM-DD'); default the week from today. */
  days?: readonly string[];
  titles: Record<string, string>;
  onClose: () => void;
}) {
  if (!choice) return null;
  const r = t.planner.row;
  if (choice.kind === 'smaller')
    return (
      <SmallerDialog
        entry={choice.entry}
        estimates={choice.estimate}
        whole={choice.whole}
        titles={titles}
        onClose={onClose}
      />
    );
  if (choice.kind === 'rest') {
    const k = tPlanner.keep;
    const next = addDaysStr(choice.date, 1);
    const nextLabel = `${dayName(next)} ${formatDay(next, 'd.')}`;
    const go = (to: RestTarget) => {
      onClose();
      choice.onDone?.();
      void keepOnly(choice.date, choice.keep, choice.rest, to, titles);
    };
    return (
      <Dialog open onClose={onClose} title={k.title(choice.rest.length)}>
        <p className={styles.capacity}>{k.line}</p>
        <div className={styles.restChoices} data-testid="rest-choice">
          <Button onClick={() => go('next')}>
            {choice.date === today() ? k.next(nextLabel) : k.nextDay(nextLabel)}
          </Button>
          <Button onClick={() => go('week')}>{k.week}</Button>
          {choice.later ? <Button onClick={() => go('later')}>{k.later}</Button> : null}
        </div>
      </Dialog>
    );
  }
  if (choice.kind === 'moveAppointment')
    return (
      <Dialog open onClose={onClose} title={r.moveTitle(choice.title)}>
        <p className={styles.capacity}>{r.moveAppointmentHint}</p>
        <DayPick
          label={r.moveTitle(choice.title)}
          first={days?.[0] ?? today()}
          on={choice.on}
          onPick={(date) => {
            onClose();
            if (date === choice.on) return;
            void moveAppointment(choice.title, choice.eventId, choice.on, date);
          }}
        />
      </Dialog>
    );
  if (choice.kind === 'remind')
    return (
      <RemindDialog
        key={`${choice.entry.moduleId}:${choice.entry.id}:${choice.date}`}
        entry={choice.entry}
        date={choice.date}
        current={choice.current}
        loud={choice.loud === true}
        titles={titles}
        onClose={onClose}
      />
    );
  if (choice.kind === 'moveMany') {
    const heading = tPlanner.open.moveManyTitle(choice.entries.length);
    return (
      <Dialog open onClose={onClose} title={heading}>
        <p className={styles.capacity}>{r.moveHint}</p>
        <DayPick
          label={heading}
          first={days?.[0] ?? today()}
          onPick={(date) => {
            onClose();
            choice.onDone?.();
            void moveMany(choice.entries, date, titles);
          }}
        />
      </Dialog>
    );
  }
  const title = choice.entry.title;
  const pickEstimate = (min: number) => {
    onClose();
    void setEstimate(choice.entry, min, titles);
  };
  const pickPart = (part: DayPart | undefined) => {
    onClose();
    // The part it already has: nothing to change, no run and no toast.
    if (choice.kind !== 'part' || choice.current === part) return;
    void setPart(choice.entry, part, titles);
  };
  const pickDay = (date: string) => {
    onClose();
    // It lies there already: nothing to change, no run and no toast.
    if (choice.kind !== 'move' || choice.on === date) return;
    void moveTo(choice.entry, date, titles);
  };
  if (choice.kind === 'move')
    return (
      <Dialog open onClose={onClose} title={r.moveTitle(title)}>
        <p className={styles.capacity}>{r.moveHint}</p>
        <DayPick
          label={r.moveTitle(title)}
          first={days?.[0] ?? today()}
          {...(choice.on ? { on: choice.on } : {})}
          onPick={pickDay}
        />
      </Dialog>
    );
  const heading =
    choice.kind === 'break'
      ? r.asBreakTitle(title)
      : choice.kind === 'part'
        ? r.dayPartTitle(title)
        : r.estimateTitle(title);
  if (choice.kind === 'part')
    return (
      <Dialog open onClose={onClose} title={heading}>
        <p className={styles.capacity}>{r.dayPartHint}</p>
        <Chips label={heading}>
          {DAY_PARTS.map((part) => (
            <Chip
              key={part}
              label={r.dayParts[part]}
              selected={choice.current === part}
              onClick={() => pickPart(part)}
            />
          ))}
          <Chip
            label={r.dayParts.none}
            selected={!choice.current}
            onClick={() => pickPart(undefined)}
          />
        </Chips>
      </Dialog>
    );
  if (choice.kind === 'break')
    return (
      <BreakChoice
        key={`${choice.entry.moduleId}:${choice.entry.id}:${choice.date}`}
        entry={choice.entry}
        date={choice.date}
        heading={heading}
        titles={titles}
        onClose={onClose}
      />
    );
  return (
    <Dialog open onClose={onClose} title={heading}>
      <MeasuredLine entry={choice.entry} />
      <Chips label={heading}>
        {/* The length the row shows is always one of them (a measured 10 or 20, package 8), chosen. */}
        {[...new Set([...ESTIMATE_CHOICES, ...(choice.current ? [choice.current] : [])])]
          .sort((a, b) => a - b)
          .map((min) => (
            <Chip
              key={min}
              label={compact(min)}
              selected={choice.current === min}
              onClick={() => pickEstimate(min)}
            />
          ))}
      </Chips>
    </Dialog>
  );
}

/** Z2 above the choices of „Dauer …“ (package 8): the last measured minutes of this thing, newest first. */
function MeasuredLine({ entry }: { entry: PlannableEntry }) {
  const key = measureKey(entry);
  const minutes = useLiveQuery(
    async () => (key ? (await recordsOf(key)).map((r) => r.minutes) : []),
    [key],
  );
  if (!minutes?.length) return null;
  return <p className={styles.measuredLine}>{tPlanner.measure.last(minutes)}</p>;
}

/**
 * „Als Pause …“: the lengths 1 h · 2 h · 3 h; one tap acts. The break is on the row's day; when that is not today,
 * „Heute“ sits beside it (W24: a thing the plan put on Monday that the person means for now), the hint names the
 * chosen day. A row of today or a waiting thing has only today – no choice to make.
 */
function BreakChoice({
  entry,
  date,
  heading,
  titles,
  onClose,
}: {
  entry: PlannableEntry;
  date: string;
  heading: string;
  titles: Record<string, string>;
  onClose: () => void;
}) {
  const r = t.planner.row;
  const now = today();
  const [day, setDay] = useState(date);
  const pick = (min: number) => {
    onClose();
    void asBreak(entry, day, min, titles);
  };
  return (
    <Dialog open onClose={onClose} title={heading}>
      {date !== now ? (
        <Chips label={r.asBreakDay}>
          <Chip label={dayName(date)} selected={day === date} onClick={() => setDay(date)} />
          <Chip label={r.asBreakToday} selected={day === now} onClick={() => setDay(now)} />
        </Chips>
      ) : null}
      <p className={styles.capacity}>{r.asBreakHint(dayName(day))}</p>
      <Chips label={heading}>
        {BREAK_CHOICES.map((min) => (
          <Chip key={min} label={compact(min)} onClick={() => pick(min)} />
        ))}
      </Chips>
    </Dialog>
  );
}

/**
 * „Aufteilen …“: the field „Heute nur“ (the first step's title, empty until he types), how long that step takes (5 / 15 /
 * 30 Min, 15 chosen; QA 7 W4 – only where the source takes an estimate), the choice where the rest goes (default „Diese
 * Woche, ohne Tag“) and one button. Enter submits; the same title as before is not a step.
 */
function SmallerDialog({
  entry,
  estimates,
  whole,
  titles,
  onClose,
}: {
  entry: PlannableEntry;
  /** The source takes an estimate (`onEstimate`): only then the length is asked. */
  estimates: boolean;
  /** The length the row shows (`planLength`): only shorter steps are offered. */
  whole: number | undefined;
  titles: Record<string, string>;
  onClose: () => void;
}) {
  const m = tPlanner.smaller;
  const [step, setStep] = useState('');
  const [rest, setRest] = useState<'week' | 'later'>('week');
  // Only lengths shorter than the thing (QA 7 W4): 15 chosen, else the longest that fits.
  const choices = estimates ? splitChoices(whole) : [];
  const first = choices.includes(SPLIT_DEFAULT) ? SPLIT_DEFAULT : choices.at(-1);
  const [length, setLength] = useState<string>(String(first ?? SPLIT_DEFAULT));
  const trimmed = step.trim();
  const same = trimmed !== '' && trimmed === entry.title.trim();
  const ok = trimmed !== '' && !same;
  const submit = () => {
    if (!ok) return;
    onClose();
    void makeSmaller(entry, trimmed, rest, titles, Number(length));
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={m.title(entry.title)}
      footer={
        <Button variant="primary" disabled={!ok} onClick={submit}>
          {m.apply}
        </Button>
      }
    >
      <form
        className={styles.smaller}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <TextField
          label={m.field}
          hint={same ? m.same : m.hint}
          placeholder={entry.title}
          value={step}
          onChange={(e) => setStep(e.target.value)}
          enterKeyHint="done"
          data-autofocus
        />
        {/* One length that fits is no choice: it is used without a control. */}
        {choices.length > 1 ? (
          <Segmented
            label={m.length}
            value={length}
            options={choices.map((min) => ({ value: String(min), label: compact(min) }))}
            onChange={setLength}
          />
        ) : null}
        <Segmented
          label={m.rest}
          value={rest}
          options={[
            { value: 'week', label: m.week },
            { value: 'later', label: m.later },
          ]}
          onChange={setRest}
        />
      </form>
    </Dialog>
  );
}

/** The time `min` minutes from now, rounded up to the next five minutes ('HH:mm'); undefined past midnight. */
export function inMinutes(at: number, min: number): string | undefined {
  const d = new Date(at + min * 60_000);
  const rounded = Math.ceil(d.getMinutes() / 5) * 5;
  d.setMinutes(rounded, 0, 0);
  if (d.getDate() !== new Date(at).getDate()) return undefined;
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** The quick choices of „Erinnern um …“ on today's row: in 15, 30, 60 minutes. */
const REMIND_QUICK = [15, 30, 60] as const;

/**
 * „Erinnern um …“: a time field (the current time or empty) and one button; on today's row also „In 15 / 30 / 60 Min“,
 * one tap acts. A row with a time offers „Keine Erinnerung“. Enter submits. „Deutlicher erinnern“ lets the reminder
 * vibrate as well (Android); off by default (FOCUS-GUIDELINES: no new stimulus unasked).
 */
function RemindDialog({
  entry,
  date,
  current,
  loud: wasLoud,
  titles,
  onClose,
}: {
  entry: PlannableEntry;
  date: string;
  current: string | undefined;
  loud: boolean;
  titles: Record<string, string>;
  onClose: () => void;
}) {
  const r = tPlanner.remind;
  const [time, setTime] = useState(current ?? '');
  const [loud, setLoud] = useState(wasLoud);
  const ok = /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  const pick = (value: string | undefined) => {
    onClose();
    if (value === current && (value === undefined || loud === wasLoud)) return;
    void setRemind(entry, value, date, titles, loud);
  };
  const quick =
    date === today()
      ? REMIND_QUICK.flatMap((min) => {
          const at = inMinutes(clockNow(), min);
          return at ? [{ min, at }] : [];
        })
      : [];
  return (
    <Dialog
      open
      onClose={onClose}
      title={r.title(entry.title)}
      footer={
        <>
          {current ? <Button onClick={() => pick(undefined)}>{r.none}</Button> : null}
          <Button variant="primary" disabled={!ok} onClick={() => pick(time)}>
            {r.set}
          </Button>
        </>
      }
    >
      <p className={styles.capacity}>{r.hint}</p>
      <Checkbox
        label={r.loud}
        description={r.loudHint}
        checked={loud}
        onChange={(e) => setLoud(e.target.checked)}
      />
      {quick.length > 0 ? (
        <Chips label={r.title(entry.title)}>
          {quick.map((q) => (
            <Chip key={q.min} label={r.inMin(q.min)} onClick={() => pick(q.at)} />
          ))}
        </Chips>
      ) : null}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) pick(time);
        }}
      >
        <TextField
          label={r.field}
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          data-autofocus
        />
      </form>
    </Dialog>
  );
}
