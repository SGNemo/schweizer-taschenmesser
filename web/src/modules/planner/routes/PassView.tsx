import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { deleteMeta, getMeta, setMeta } from '@/core/db/metaKv';
import { formatMinutes } from '@/core/i18n/format';
import type { PlannableEntry } from '@/core/modules/contributions';
import { dayName } from '@/core/plan/explain';
import { addDaysStr, formatDay } from '@/core/time/dates';
import { today as todayNow } from '@/core/time/now';
import { UndoReplayError } from '@/core/undo';
import { t } from '@/strings';
import { useUiStore } from '@/stores/ui';
import { Button, Card, Checkbox, Icon, IconButton, PageHeader } from '@/ui';
import { doneMany, moveMany, spreadRest, takeOffMany } from '../actions';
import { useAbilities } from '../components/rowMenu';
import {
  lateNote,
  leftKeys,
  listedKeys,
  passLists,
  readDraft,
  readKeys,
  tickable,
  PASS_DISMISSED_KEY,
  PASS_DRAFT_KEY,
  PASS_KNOWN_KEY,
  type PassDraft,
  type PassRow,
} from '../pass';
import { PlannerOffError, previewUser } from '../services';
import { useBoard } from '../useBoard';
import styles from './pass.module.css';
import { tPlanner } from '@/strings.planner';

const READ_DAYS = 28;
/** Step 3's preview shows the coming days as cards (LOOK §3: five side by side, stacked on a phone). */
const PREVIEW_DAYS = 5;

/** Where Esc and ✕ return: the surface the pass was opened from (`state.passFrom`), else today's room. */
export const passReturn = (state: unknown, today: string): string => {
  const from = (state as { passFrom?: unknown } | null)?.passFrom;
  return typeof from === 'string' && from.startsWith('?') && !from.includes('pass=')
    ? `/planner${from}`
    : `/planner?day=${today}`;
};

const entryOf = (r: PassRow): PlannableEntry | undefined => r.row.entry;
const entriesOf = (rows: readonly PassRow[]) =>
  rows.flatMap((r) => (entryOf(r) ? [entryOf(r)!] : []));
/** A thing step 3 may move or take off: no row, or its one whole row unlocked on a passed day (staysPut). */
const movable = (r: PassRow, today: string) =>
  !r.date || (r.date < today && r.row.of === 1 && !('pinned' in r.row && r.row.pinned));

/**
 * QA 7 P12: the room a day card names – after the spread when things land there („danach 20 Min frei“, or a deadline
 * that ate the buffer: „danach 13 Min mehr als planbar“), else the day's room as it is.
 */
export function afterText(
  day: { free: number },
  after: { free: number; over: number } | undefined,
  lands: boolean,
): string {
  const p = tPlanner.pass;
  if (!after || !lands) return p.free(formatMinutes(day.free));
  return after.over > 0
    ? p.overAfter(formatMinutes(after.over))
    : p.freeAfter(formatMinutes(after.free));
}

interface Preview {
  /** The keys it was made for: a preview of another set (the board moved meanwhile) is not offered. */
  key: string;
  /** Item keys handed over (the spread's `loose`). */
  loose: string[];
  /** Day → the titles that would land there. */
  landing: Map<string, string[]>;
  /** Keys the engine found no room for: they stay where they are (P17) and are seen and left, like the rest. */
  heldBack: string[];
  /** QA 7 P12: each day's room as the spread would leave it (the card says that, not the room before it). */
  load: Record<string, { free: number; over: number }>;
}

/**
 * „Einmal durchgehen“ (planner day room 3, CONCEPT §4, LOOK §3, A11Y): a view of the planner page in three steps –
 * tick what is done, lay what is on today, put the rest on the coming days or leave it without a day. Each confirm is
 * one action with one undo; closing a step writes nothing. The draft (`planner.passDraft`: step and ticked keys) lets
 * a reload resume; the end refreshes `planner.passKnown`, sets `planner.passDismissed` and lands in today's room.
 */
export function PassView() {
  const navigate = useNavigate();
  const location = useLocation();
  const today = todayNow();
  const tomorrow = addDaysStr(today, 1);
  const data = useBoard(READ_DAYS);
  const abilities = useAbilities();
  const stored = useLiveQuery(
    async () => ({
      known: readKeys(await getMeta<unknown>(PASS_KNOWN_KEY)),
      draft: readDraft(await getMeta<unknown>(PASS_DRAFT_KEY)),
    }),
    [],
  );
  const headId = useId();
  const headRef = useRef<HTMLHeadingElement>(null);
  const [draft, setDraft] = useState<PassDraft>();
  // The draft as stored, once: a reload resumes there (React's „previous value“ pattern, no effect).
  if (stored && !draft) setDraft(stored.draft ?? { step: 1, ticked: [] });
  // `known` as it was when the pass began: it is never rewritten under way, so „Neu dazugekommen“ stays put.
  const [known, setKnown] = useState<readonly string[] | null>();
  if (stored && known === undefined) setKnown(stored.known ?? null);
  const [rest, setRest] = useState<'spread' | 'none'>('spread');
  const [preview, setPreview] = useState<Preview>();
  /** The keys whose preview failed: „Verteilen“ cannot run for them now. */
  const [previewFailed, setPreviewFailed] = useState<string>();
  const [busy, setBusy] = useState(false);

  const board = data?.board;
  const titles = data?.titles ?? {};
  const lists =
    board && known !== undefined ? passLists(board, known ?? undefined, today) : undefined;
  // The ticked keys of the step under way (step 1: done, step 2: on today) – kept in the draft, so a reload resumes.
  const ticked = new Set(draft?.ticked ?? []);
  const showAll = draft?.wide === true;
  const wide = showAll ? { wide: true as const } : {};
  const keep = (next: PassDraft) => {
    setDraft(next);
    void setMeta(PASS_DRAFT_KEY, next);
  };
  const leave = () => navigate(passReturn(location.state, today));

  // Esc leaves the pass for where it was opened from; what was confirmed stays (A11Y). A native dialog closes first.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]'))
        return;
      navigate(passReturn(location.state, todayNow()));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate, location.state]);
  // Each step's heading takes the focus (A11Y „Focus after an action“).
  // Only a change of step moves it – never a tick (the checkbox keeps its focus).
  const stepNow = draft?.step;
  useEffect(() => {
    if (stepNow) headRef.current?.focus();
  }, [stepNow]);

  const ready = !!lists && !!draft && abilities.ready;
  const canDone = abilities.canDone;
  const open1 = lists
    ? {
        left: tickable(lists.left, canDone),
        fresh: tickable(lists.fresh, canDone),
        onDay: showAll ? tickable(lists.onDay, canDone) : [],
        noDay: showAll ? tickable(lists.noDay, canDone) : [],
      }
    : undefined;
  const shown1 = open1 ? [...open1.left, ...open1.fresh, ...open1.onDay, ...open1.noDay] : [];
  // Nothing tickable: step 1 skips itself (derived, nothing written; „Zurück“ then has nowhere to go).
  const skip1 = ready && !showAll && shown1.length === 0;
  const late = lists?.left.filter((r) => r.late) ?? [];
  // Step 2 and 3 work on what is still open of the lists step 1 showed (all of them after „Alle offenen zeigen“) –
  // late money only gets its line (P21).
  const pile = lists
    ? [
        ...lists.left.filter((r) => !r.late),
        ...lists.fresh,
        ...(showAll ? [...lists.onDay, ...lists.noDay] : []),
      ]
    : [];
  const notToday = pile.filter((r) => r.date !== today);
  const todayDay = board?.days.find((d) => d.date === today);
  const restRows = pile.filter((r) => !r.date || r.date < today);
  const step = draft?.step === 1 && skip1 ? 2 : (draft?.step ?? 1);
  // Step 1 seen in this view: ticking all of it empties it later, but it stays the first step shown.
  const [saw1, setSaw1] = useState(false);
  if (ready && step === 1 && !saw1) setSaw1(true);
  /** The first step the pass shows: „Frist vorbei“ is named there once, never in every step (QA 7 P19). */
  const firstStep = skip1 && !saw1 ? 2 : 1;
  const lateText = lateNote(step, firstStep, late, open1?.left ?? []);
  const lateLine = lateText ? (
    <p className={styles.line} data-testid="pass-late">
      {lateText}
    </p>
  ) : null;

  // What the end writes (hand-off „End“): `known` refreshed, the draft cleared, what he saw and left not offered again.
  async function finish(handled: readonly string[] = []) {
    if (board) {
      const gone = new Set(handled);
      await setMeta(PASS_KNOWN_KEY, listedKeys(board, today));
      await setMeta(
        PASS_DISMISSED_KEY,
        leftKeys(board).filter((k) => !gone.has(k)),
      );
    }
    await deleteMeta(PASS_DRAFT_KEY);
    navigate(`/planner?day=${today}`);
  }

  // Nothing left at all after step 1: the pass ends at once and lands in the room. QA 7 P19: nothing that is not on
  // today any more – step 2 would only show what lies there and step 3 has no rest: the pass ends as well.
  const autoEnd =
    ready && step > 1 && ((pile.length === 0 && late.length === 0) || notToday.length === 0);
  useEffect(() => {
    if (autoEnd) void finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the condition turns true
  }, [autoEnd]);

  // A confirm that throws was rolled back by its action: one calm line, the step stays, the button is free again.
  // `next` (the next step or the end) runs outside the catch: the action went through, its failure is not „nothing
  // changed“.
  async function guarded(run: () => Promise<boolean>, next: () => void | Promise<void>) {
    setBusy(true);
    let ok = false;
    try {
      ok = await run();
    } catch (err) {
      useUiStore
        .getState()
        .toast(err instanceof UndoReplayError ? t.ui.undoFailed : tPlanner.pass.failed);
      console.error('[planner] pass step failed', err instanceof Error ? err.name : 'error');
    } finally {
      setBusy(false);
    }
    // The action went through: a failing end (its `_meta`) is logged, never called „nothing changed“.
    if (ok)
      await Promise.resolve(next()).catch((err: unknown) =>
        console.error('[planner] pass end failed', err instanceof Error ? err.name : 'error'),
      );
  }
  function confirm1() {
    const entries = entriesOf(shown1.filter((r) => ticked.has(r.itemKey)));
    return guarded(
      async () => (entries.length ? doneMany(entries, titles) : true),
      () => keep({ step: 2, ticked: [], ...wide }),
    );
  }
  function confirm2() {
    const entries = entriesOf(notToday.filter((r) => ticked.has(r.itemKey)));
    return guarded(
      async () =>
        entries.length
          ? moveMany(entries, today, titles, tPlanner.pass.laidToday(entries.length))
          : true,
      () => keep({ step: 3, ticked: [], ...wide }),
    );
  }
  // The end is written only when the step's action went through (switched off meanwhile: nothing moved, nothing is
  // dismissed); what the engine held back stays „seen and left“.
  function confirm3() {
    if (rest === 'spread' && shownPreview?.loose.length) {
      const held = new Set(shownPreview.heldBack);
      const loose = shownPreview.loose;
      return guarded(
        () => spreadRest(loose, tomorrow, titles),
        () => finish(loose.filter((k) => !held.has(k))),
      );
    }
    if (rest === 'none') {
      const keys = restRows.filter((r) => r.date && movable(r, today)).map((r) => r.itemKey);
      return guarded(
        async () => (keys.length ? takeOffMany(keys, titles) : true),
        () => finish(keys),
      );
    }
    return guarded(
      async () => true,
      () => finish(),
    );
  }

  // Step 3's preview (the spread „Rest verteilen“ uses, not before tomorrow): dry, queued, writes nothing.
  const looseKey = restRows
    .filter((r) => movable(r, today))
    .map((r) => r.itemKey)
    .join('|');
  useEffect(() => {
    if (step !== 3 || !looseKey) return;
    let live = true;
    const loose = looseKey.split('|');
    previewUser([], [], { loose, notBefore: tomorrow })
      .then((out) => {
        if (!live) return;
        const handed = new Set(loose);
        const names = out.titles;
        const landing = new Map<string, string[]>();
        for (const x of [...out.result.diff.added, ...out.result.diff.moved]) {
          const key = x.id.slice(0, x.id.lastIndexOf('#'));
          if (!handed.has(key)) continue;
          const list = landing.get(x.to) ?? [];
          const title = names[key] ?? titles[key] ?? '';
          if (!list.includes(title)) list.push(title);
          landing.set(x.to, list);
        }
        setPreview({
          key: looseKey,
          loose,
          landing,
          heldBack: out.result.heldBack ?? [],
          load: out.result.load,
        });
      })
      .catch((e: unknown) => {
        // No preview (the planner switched off, a source failed): nothing is spread blind. The choice is not changed
        // for him – „Verteilen“ says it cannot run now; „Ohne Tag lassen“ and „Überspringen“ stay.
        if (!(e instanceof PlannerOffError)) console.error('[planner] pass preview failed');
        if (live) setPreviewFailed(looseKey);
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the keys and the step drive the preview, not the titles
  }, [step, looseKey, tomorrow]);

  const shownPreview = preview?.key === looseKey ? preview : undefined;
  // A later preview for the same keys that succeeds lifts it again.
  const spreadDown = !!looseKey && !shownPreview && previewFailed === looseKey;
  const fixedCount = restRows.filter((r) => !movable(r, today)).length;
  const counts = {
    1: shown1.filter((r) => ticked.has(r.itemKey)).length,
    2: notToday.filter((r) => ticked.has(r.itemKey)).length,
  };
  const pickedMin = notToday
    .filter((r) => ticked.has(r.itemKey))
    .reduce((n, r) => n + r.row.minutes, 0);
  const tooMuch = !!todayDay && pickedMin > todayDay.free;

  const question =
    step === 1
      ? tPlanner.pass.askDone
      : step === 2
        ? tPlanner.pass.askToday
        : tPlanner.pass.askRest;

  const group = (
    legend: string,
    rows: readonly PassRow[],
    checked: ReadonlySet<string>,
    onTick: (key: string, on: boolean) => void,
    mark?: ReactNode,
  ) =>
    rows.length > 0 ? (
      <Card className={styles.group}>
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>{legend}</legend>
          {rows.map((r) => (
            <div className={styles.row} key={r.itemKey} data-pass-row={r.itemKey}>
              <Checkbox
                tone="neutral"
                label={r.title}
                checked={checked.has(r.itemKey)}
                onChange={(e) => onTick(r.itemKey, e.currentTarget.checked)}
              />
              <span className={styles.meta}>
                {r.late
                  ? tPlanner.late.title
                  : r.date
                    ? `${dayName(r.date)} ${formatDay(r.date, 'd.')}`
                    : null}
                {mark}
              </span>
            </div>
          ))}
        </fieldset>
      </Card>
    ) : null;
  const tick1 = (key: string, on: boolean) => {
    const next = new Set(ticked);
    if (on) next.add(key);
    else next.delete(key);
    keep({ step: 1, ticked: [...next], ...wide });
  };
  const tick2 = (key: string, on: boolean) => {
    const next = new Set(ticked);
    if (on) next.add(key);
    else next.delete(key);
    keep({ step: 2, ticked: [...next], ...wide });
  };

  let body: ReactNode = null;
  let confirm: { label: string; onClick: () => void; disabled: boolean } | undefined;
  if (ready && step === 1) {
    body = (
      <>
        {group(tPlanner.pass.left, open1!.left, ticked, tick1)}
        {group(tPlanner.pass.fresh, open1!.fresh, ticked, tick1)}
        {showAll ? (
          <>
            {group(tPlanner.pass.onDay, open1!.onDay, ticked, tick1)}
            {group(tPlanner.pass.noDay, open1!.noDay, ticked, tick1)}
          </>
        ) : (
          <Button
            variant="ghost"
            onClick={() => keep({ step: 1, ticked: [...ticked], wide: true })}
          >
            {tPlanner.pass.showAll}
          </Button>
        )}
        {lateLine}
      </>
    );
    confirm = {
      label: tPlanner.pass.tick(counts[1]),
      onClick: () => void confirm1(),
      disabled: counts[1] === 0,
    };
  } else if (ready && step === 2) {
    const onToday = todayDay?.rows.filter((r) => r.entry && !r.entry.recurring && !r.derived) ?? [];
    const fixed = todayDay?.blockers.filter((b) => b.from && b.to) ?? [];
    body = (
      <>
        {onToday.length > 0 || fixed.length > 0 ? (
          <section
            className={styles.sunken}
            aria-labelledby={`${headId}-today`}
            data-testid="pass-on-today"
          >
            <h3 id={`${headId}-today`} className={styles.legend}>
              {tPlanner.pass.onToday}
            </h3>
            <ul className={styles.plain}>
              {fixed.map((b) => (
                <li key={b.id}>
                  <span className={styles.meta}>
                    {b.from}–{b.to}
                  </span>{' '}
                  {b.label}
                </li>
              ))}
              {onToday.map((r) => (
                <li key={r.unitId}>{r.title}</li>
              ))}
            </ul>
          </section>
        ) : null}
        {group(
          tPlanner.pass.left,
          notToday.filter((r) => lists!.left.includes(r)),
          ticked,
          tick2,
        )}
        {group(
          tPlanner.pass.fresh,
          notToday.filter((r) => lists!.fresh.includes(r)),
          ticked,
          tick2,
        )}
        {group(
          tPlanner.pass.onDay,
          notToday.filter((r) => lists!.onDay.includes(r)),
          ticked,
          tick2,
        )}
        {group(
          tPlanner.pass.noDay,
          notToday.filter((r) => lists!.noDay.includes(r)),
          ticked,
          tick2,
        )}
        {lateLine}
        {tooMuch ? (
          <p className={styles.line} data-testid="pass-too-much">
            {tPlanner.pass.tooMuch}
          </p>
        ) : null}
      </>
    );
    confirm = {
      label: tPlanner.pass.layToday,
      onClick: () => void confirm2(),
      disabled: counts[2] === 0,
    };
  } else if (ready) {
    const days = Array.from({ length: PREVIEW_DAYS }, (_, i) => addDaysStr(tomorrow, i));
    body = (
      <>
        <div className={styles.choices} role="radiogroup" aria-label={tPlanner.pass.askRest}>
          {(['spread', 'none'] as const).map((c) => (
            <label key={c} className={styles.choice}>
              <input
                type="radio"
                name={`${headId}-rest`}
                checked={rest === c}
                disabled={c === 'spread' && spreadDown}
                aria-describedby={c === 'spread' && spreadDown ? `${headId}-down` : undefined}
                onChange={() => setRest(c)}
              />
              {c === 'spread' ? tPlanner.pass.spread : tPlanner.pass.leaveNoDay}
            </label>
          ))}
        </div>
        {/* Mounted empty, filled when spreading fails, so a screen reader announces it. */}
        <p id={`${headId}-down`} role="status" className={styles.line}>
          {spreadDown ? tPlanner.pass.spreadDown : null}
        </p>
        {spreadDown && rest === 'spread' ? null : rest === 'spread' ? (
          <div className={styles.days} data-testid="pass-preview">
            {days.map((d) => {
              const day = board?.days.find((x) => x.date === d);
              const landing = shownPreview?.landing.get(d) ?? [];
              return (
                <Card key={d} className={styles.day}>
                  <h3 className={styles.dayHead}>
                    {dayName(d)} {formatDay(d, 'd.')}
                    {day ? (
                      <span className={styles.meta} data-testid="pass-day-free">
                        {afterText(day, shownPreview?.load[d], landing.length > 0)}
                      </span>
                    ) : null}
                  </h3>
                  <ul className={styles.plain}>
                    {(day?.rows ?? [])
                      .filter((r) => r.entry && !r.entry.recurring)
                      .map((r) => (
                        <li key={r.unitId} className={styles.quiet}>
                          {r.title}
                        </li>
                      ))}
                    {landing.map((title) => (
                      <li key={title} className={styles.fresh}>
                        <span className={styles.dot} aria-hidden="true" />
                        {title} <span className={styles.newMark}>{tPlanner.pass.newMark}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card className={styles.group}>
            <ul className={styles.plain}>
              {restRows
                .filter((r) => r.date && movable(r, today))
                .map((r) => (
                  <li key={r.itemKey}>{r.title}</li>
                ))}
            </ul>
          </Card>
        )}
        {rest === 'spread' && shownPreview && shownPreview.heldBack.length > 0 ? (
          <p className={styles.line}>{tPlanner.pass.noFit(shownPreview.heldBack.length)}</p>
        ) : null}
        {fixedCount > 0 ? <p className={styles.line}>{tPlanner.pass.fixed(fixedCount)}</p> : null}
        {lateLine}
      </>
    );
    confirm = {
      label: tPlanner.pass.apply,
      onClick: () => void confirm3(),
      disabled: rest === 'spread' && !shownPreview && !!looseKey,
    };
  }

  return (
    <div className={styles.pass} data-testid="planner-pass">
      <PageHeader title={tPlanner.title} />
      <div className={styles.head}>
        <h2 className={styles.title}>{tPlanner.pass.title}</h2>
        <span className={styles.steps}>
          {/* The question's heading names the step for a screen reader; this is its picture. */}
          <span aria-hidden="true">{tPlanner.pass.step(step)}</span>
          <span className={styles.dots} aria-hidden="true">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className={styles.stepDot}
                data-state={n === step ? 'now' : n < step ? 'done' : 'next'}
              />
            ))}
          </span>
        </span>
        <IconButton label={tPlanner.pass.close} onClick={leave}>
          <Icon name="close" size={20} />
        </IconButton>
      </div>
      <h3 ref={headRef} id={headId} tabIndex={-1} className={styles.question}>
        <span className="sr-only">{tPlanner.pass.step(step)} – </span>
        {question}
      </h3>
      {ready ? body : null}
      {/* A11Y: a confirm at 0 is disabled with its reason as description. */}
      <p id={`${headId}-why`} hidden>
        {tPlanner.pass.pickFirst}
      </p>
      <div className={styles.foot} data-pass-foot>
        <Button
          variant="ghost"
          disabled={step === firstStep}
          // Back starts the earlier step fresh: what it confirmed is written already (one undo each).
          onClick={() => keep({ step: (step - 1) as 1 | 2, ticked: [], ...wide })}
        >
          {tPlanner.pass.back}
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            step === 3 ? void finish() : keep({ step: (step + 1) as 2 | 3, ticked: [], ...wide })
          }
        >
          {tPlanner.pass.skip}
        </Button>
        {confirm ? (
          <Button
            variant="primary"
            disabled={busy || confirm.disabled}
            aria-describedby={
              confirm.disabled ? (step === 3 ? `${headId}-down` : `${headId}-why`) : undefined
            }
            onClick={confirm.onClick}
            data-testid="pass-confirm"
          >
            {confirm.label}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
