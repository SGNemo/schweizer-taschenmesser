import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { formatMinutes } from '@/core/i18n/format';
import { dayName } from '@/core/plan/explain';
import { addDaysStr, formatDay } from '@/core/time/dates';
import { today } from '@/core/time/now';
import { useModuleStates } from '@/core/modules/activation';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { Button, Checkbox, Dialog, Icon, Segmented, TextArea } from '@/ui';
import { applyPaste, pasteKnown } from '../actions';
import {
  goalDays,
  matchPaste,
  readPastedPlan,
  lengthIgnored,
  resized,
  type Known,
  type PasteLine,
  type Place,
} from '../pastePlan';
import styles from './PasteDialog.module.css';
import { tPlanner } from '@/strings.planner';

/** Days first in date order, then this week, then later: the plan reads from now on, not from what is put off. */
const placeKey = (p: Place) =>
  p.kind === 'day' ? `0:${p.date}` : p.kind === 'week' ? '1:week' : '2:later';
const dayLabel = (date: string) => `${dayName(date)} ${formatDay(date, 'd.')}`;
/** A group's name: „Heute · Sa 28.“ and „Morgen · So 29.“ as the planner says them, other days by name and date. */
const placeLabel = (p: Place, day: string) =>
  p.kind === 'day'
    ? p.date === day
      ? tPlanner.paste.today(dayLabel(p.date))
      : p.date === addDaysStr(day, 1)
        ? tPlanner.paste.tomorrow(dayLabel(p.date))
        : dayLabel(p.date)
    : p.kind === 'week'
      ? tPlanner.paste.week
      : tPlanner.paste.later;

/** The fold of „Steht nicht im Text“ (no target of its own). */
const MISSING = 'missing';

/**
 * One folding row of the preview (W5): a disclosure button with the target and its count – „Heute · Mi 2. · 2 Dinge“ –
 * and, while open, what lies under it. Enter and Space toggle; the focus stays on the button.
 */
function Fold({
  id,
  title,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section className={styles.group}>
      <button
        type="button"
        className={styles.fold}
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
      >
        <Icon name={open ? 'chevronDown' : 'chevronRight'} size={16} />
        <span>{title}</span>
      </button>
      <div id={id} hidden={!open} className={styles.foldBody}>
        {open ? children : null}
      </div>
    </section>
  );
}

/** A „fest“ thing that would move or change its length: off until he ticks it (a chat does not know the lock). */
const offByDefault = (line: PasteLine) =>
  line.known?.locked === true && (line.change === 'move' || line.change === 'resize');

/** Weekly goals („McFit 3× pro Woche“) fold together after every place: they are no thing of a day. */
const GOALS_KEY = '3:goals';
const lineKey = (line: PasteLine) => (line.weekly ? GOALS_KEY : placeKey(line.to));

/** The quiet second line of a preview line: new, stays, or where it was – plus the effort read from the text. */
function detailOf(line: PasteLine): string {
  const p = tPlanner.paste;
  if (line.weekly)
    return [
      p.weekly(line.weekly),
      line.unavailable ? p.weeklyOff : line.change === 'same' ? p.stays : p.weeklyInPlan,
    ].join(' · ');
  const from = line.known?.place;
  // Pasted minutes the thing cannot take (in parts, a routine's turn, a source without an estimate): said calmly.
  const ignored =
    line.known && lengthIgnored(line.known, line.minutes)
      ? line.known.lengthStays?.parts
        ? p.lengthStaysParts
        : p.lengthStays
      : undefined;
  const what =
    line.change === 'new'
      ? p.isNew
      : line.change === 'same' || line.change === 'resize' || line.change === 'time'
        ? (ignored ?? p.stays)
        : from?.kind === 'day'
          ? p.from(dayLabel(from.date))
          : from?.kind === 'later'
            ? p.fromLater
            : p.fromWeek;
  return [
    what,
    // „Erinnern um“ read from the line's leading time.
    line.remindAt ? tPlanner.remind.chipLabel(line.remindAt) : undefined,
    line.known?.fixed
      ? p.fixedTime
      : line.known?.locked
        ? offByDefault(line)
          ? line.change === 'move'
            ? p.fixedMove
            : p.fixedResize
          : p.fixed
        : undefined,
    line.change === 'move' ? ignored : undefined,
    // The effort of a new thing; a known one's only when it changes: old → new.
    line.change === 'new' && line.minutes
      ? p.minutes(formatMinutes(line.minutes, { compact: true }))
      : line.known && line.minutes && resized(line.known, line.minutes)
        ? line.known.minutes === undefined
          ? // No length yet: the new one becomes its estimate (no „old“ value to show).
            p.minutes(formatMinutes(line.minutes, { compact: true }))
          : p.resized(
              formatMinutes(line.known.minutes, { compact: true }),
              formatMinutes(line.minutes, { compact: true }),
            )
        : undefined,
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * „Plan einfügen“ (use case „Tag kippt“, TARGET §3): a finished plan from outside – text with day headings or the
 * ToDos' JSON – read on this device, shown as a preview grouped by target with a box per line, „Übernehmen“ as one
 * action with one undo. The same title is the same thing: it moves instead of being doubled. Closing changes nothing.
 */
export function PasteDialog({
  initial,
  goals,
  titles,
  applyLabel,
  title,
  fieldLabelHidden,
  note,
  onClose,
}: {
  /** Text pasted into the planner's field: the preview shows at once. */
  initial: string;
  /** The goals stored on the days in view (date → goal), so the preview knows what a goal line would change. */
  goals: Readonly<Record<string, string>>;
  titles: Record<string, string>;
  /** The confirm button's label (from the chat: „In den Planer übernehmen“); default „Übernehmen“. */
  applyLabel?: string;
  /** The dialog's title (from the chat: „Vorschlag ansehen“); default „Plan einfügen“. */
  title?: string;
  /** The text field's label for screen readers only (from the chat: the text is the answer, not pasted). */
  fieldLabelHidden?: boolean;
  /** One calm line above the preview (from the chat: „Feste Aufgaben bleiben, wo sie sind.“). */
  note?: string;
  /** `applied`: the confirm button wrote something (one undo entry, from the toast). */
  onClose: (applied?: boolean) => void;
}) {
  const p = tPlanner.paste;
  const [text, setText] = useState(initial);
  // What the plan holds; `null`: it could not be read – then nothing is matched against nothing (no doubles).
  const [known, setKnown] = useState<Known[] | null>();
  const [past, setPast] = useState<'today' | 'none'>('none');
  // The lines whose box he flipped against its default (keyed by thing, so editing the text keeps them).
  const [flipped, setFlipped] = useState<Set<string>>(() => new Set());
  const [missingLater, setMissingLater] = useState(false);
  // The folding rows whose state he flipped against the default (the first target open, the rest closed).
  const [toggled, setToggled] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // The paste's goal line (P2): on by default, for the days the paste names (else today).
  const [goalOn, setGoalOn] = useState(true);
  const day = today();
  // „McFit 3× pro Woche“ becomes a weekly goal only with the habits module on.
  const habitsOn = useModuleStates()?.habits === true;

  useEffect(() => {
    let live = true;
    void pasteKnown().then(
      (k) => live && setKnown(k),
      () => live && setKnown(null),
    );
    return () => {
      live = false;
    };
  }, []);

  const plan = useMemo(() => readPastedPlan(text, day), [text, day]);
  const preview = useMemo(
    () => (known ? matchPaste(plan, known, day, past, habitsOn) : undefined),
    [plan, known, day, past, habitsOn],
  );
  // A weekly goal while the habits module is off: shown with why, never ticked.
  const ticked = (line: PasteLine) =>
    !line.unavailable && offByDefault(line) === flipped.has(line.id);
  const chosen = preview?.lines.filter(ticked) ?? [];
  // „fest“ things stay out of the box; it is offered when every other missing thing can go to later.
  const movable = preview?.missing.filter((k) => !k.locked) ?? [];
  const laterOk = movable.length > 0 && movable.every((k) => k.canLater);
  const missingKey = preview?.missing.map((k) => k.key).join('|') ?? '';
  // The box was ticked for the things he saw: a different set unticks it.
  const [boxFor, setBoxFor] = useState(missingKey);
  if (boxFor !== missingKey) {
    setBoxFor(missingKey);
    setMissingLater(false);
  }
  const toLater = missingLater && laterOk ? movable : [];
  const goalDates = goalDays(plan, day, past);
  // The goal line counts as a change only on days whose goal differs (the same paste twice changes nothing).
  const goalNew = goalDates.some((d) => (goals[d] ?? '') !== plan.goal);
  const goal =
    plan.goal && goalOn && preview && plan.things.length > 0
      ? { text: plan.goal, dates: goalDates }
      : undefined;
  const writes =
    chosen.filter((l) => l.change !== 'same').length + toLater.length + (goal && goalNew ? 1 : 0);

  const groups = useMemo(() => {
    const out = new Map<string, { key: string; place: Place; lines: PasteLine[] }>();
    for (const line of preview?.lines ?? []) {
      const key = lineKey(line);
      if (!out.has(key)) out.set(key, { key, place: line.to, lines: [] });
      out.get(key)!.lines.push(line);
    }
    return [...out.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, g]) => g);
  }, [preview]);
  const groupLabel = (g: { key: string; place: Place }) =>
    g.key === GOALS_KEY ? p.weeklyGroup : placeLabel(g.place, day);

  const apply = async () => {
    if (!preview || writes === 0) return;
    setBusy(true);
    setFailed(false);
    try {
      // Read the plan again right before writing: what a sync or another tab changed meanwhile counts – a thing that
      // became „fest“ is left out unless he ticked it, a missing thing goes to later only if it still is one he saw.
      const fresh = await pasteKnown();
      const now = matchPaste(plan, fresh, day, past, habitsOn);
      const ids = new Set(chosen.map((l) => l.id));
      const lines = now.lines.filter((l) => ids.has(l.id) && ticked(l));
      const seen = new Set(toLater.map((k) => k.key));
      const later = now.missing.filter((k) => seen.has(k.key) && !k.locked && k.canLater);
      // Nothing left to write (a sync or another tab did it): say so, then close.
      const applied = await applyPaste(lines, later, titles, goal);
      if (!applied) useUiStore.getState().toast(tPlanner.paste.nothing);
      onClose(applied);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  // One live region, always there; its text changes (a region mounted with its text is often not read out).
  const status =
    known === null
      ? p.readFailed
      : failed
        ? p.failed
        : text.trim() && known === undefined
          ? p.reading
          : text.trim() && plan.things.length === 0
            ? p.empty
            : preview && plan.things.length > 0 && writes === 0
              ? preview.lines.some((l) => l.change !== 'same') || movable.length > 0
                ? p.nothingTicked
                : p.nothing
              : '';

  const blocked = !preview || writes === 0;
  const footer = (
    <>
      {/* W5: a disabled „Übernehmen“ says why beside it (P9: it only read grey). */}
      {blocked && !busy ? (
        <span className={styles.why} data-testid="paste-why">
          {p.noWrites}
        </span>
      ) : null}
      <Button variant="ghost" onClick={() => onClose(false)}>
        {t.actions.cancel}
      </Button>
      <Button variant="primary" disabled={blocked || busy} onClick={() => void apply()}>
        {applyLabel ?? p.apply}
      </Button>
    </>
  );
  // W5 (QA 7 P9): one folding row per target, the first one open; the lines only inside. Keyed by target, so a row
  // he opened or closed stays so while he edits the text. „Steht nicht im Text“ is folded unless he opens it.
  // The target open first is the first one read; editing the text later does not close it behind his back.
  const [firstKey, setFirstKey] = useState<string>();
  if (firstKey === undefined && groups[0]) setFirstKey(groups[0].key);
  const isOpen = (key: string) => (key === firstKey) !== toggled.has(key);
  const toggle = (key: string) =>
    setToggled((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <Dialog
      open
      onClose={() => onClose(false)}
      title={title ?? p.title}
      footer={footer}
      askAfterTyping
    >
      <div className={styles.body} data-testid="paste-plan">
        {note ? <p className={styles.note}>{note}</p> : null}
        <TextArea
          label={p.label}
          labelHidden={fieldLabelHidden}
          // W5: the format hint until a plan is read; then the preview shows what it read.
          hint={plan.things.length ? undefined : p.hint}
          value={text}
          rows={initial ? 3 : 8}
          onChange={(e) => {
            setText(e.target.value);
            setFailed(false);
          }}
          data-autofocus={initial ? undefined : true}
        />
        {/* Mounted always (a live region inserted with its text is often not read out); empty, it takes no room. */}
        <p className={status ? styles.note : 'sr-only'} role="status">
          {status}
        </p>
        {plan.format === 'text' && plan.skipped > 0 && plan.things.length > 0 ? (
          <p className={styles.note}>{p.skipped}</p>
        ) : null}
        {plan.done ? (
          <p className={styles.note} data-testid="paste-done">
            {p.ticked(plan.done)}
          </p>
        ) : null}
        {preview?.hasPast ? (
          <Segmented
            label={p.past}
            value={past}
            options={[
              { value: 'none', label: p.pastNone },
              { value: 'today', label: p.pastToday },
            ]}
            onChange={setPast}
          />
        ) : null}
        {plan.goal && preview && plan.things.length > 0 ? (
          <Checkbox
            label={tPlanner.goal.paste(plan.goal, goalDates.map(dayLabel).join(', '))}
            checked={goalOn}
            onChange={(e) => setGoalOn(e.target.checked)}
          />
        ) : null}
        <div className={styles.folds}>
          {groups.map((g) => (
            <Fold
              key={g.key}
              id={`paste-${g.key.replace(':', '-')}`}
              title={`${groupLabel(g)} · ${p.things(g.lines.length)}`}
              open={isOpen(g.key)}
              onToggle={() => toggle(g.key)}
            >
              {g.key !== GOALS_KEY && g.place.kind === 'later' ? (
                <p className={styles.note}>{p.laterHint}</p>
              ) : null}
              <ul className={styles.list} aria-label={groupLabel(g)}>
                {g.lines.map((line) => (
                  <li key={line.id}>
                    {/* One line per thing (W5): „Pfand wegbringen · neu“ – the detail after the title, one row high. */}
                    <Checkbox
                      label={`${line.title} · ${detailOf(line)}`}
                      tone="neutral"
                      checked={ticked(line)}
                      disabled={line.unavailable === true}
                      onChange={() =>
                        setFlipped((prev) => {
                          const next = new Set(prev);
                          if (next.has(line.id)) next.delete(line.id);
                          else next.add(line.id);
                          return next;
                        })
                      }
                    />
                  </li>
                ))}
              </ul>
            </Fold>
          ))}
          {preview && preview.missing.length > 0 ? (
            <div className={styles.missing} data-testid="paste-missing">
              <Fold
                id="paste-missing"
                title={p.missing(preview.missing.length)}
                open={toggled.has(MISSING)}
                onToggle={() => toggle(MISSING)}
              >
                <ul className={styles.plain}>
                  {preview.missing.map((k) => (
                    <li key={k.key}>
                      {[
                        k.title,
                        k.place.kind === 'day' ? dayLabel(k.place.date) : '',
                        k.locked ? p.fixed : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </li>
                  ))}
                </ul>
              </Fold>
              {/* Outside the fold: what the box does and how many it moves is read without opening the list. */}
              {laterOk ? (
                <Checkbox
                  label={p.missingLater}
                  description={p.missingLaterHint(movable.length)}
                  checked={missingLater}
                  onChange={(e) => setMissingLater(e.target.checked)}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </Dialog>
  );
}
