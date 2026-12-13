/**
 * PlannerBoard, stage: The previews („Rest verteilen“, spread, a sentence) with „Übernehmen“ and „Verwerfen“, the mode's redirect and the URL words read once.
 * Code moved verbatim from `PlannerPage.tsx`; each stage takes the stages before it and hands on what later ones use.
 */
import { useEffect } from 'react';
import { undoEntry } from '@/core/undo';
import { dayName } from '@/core/plan/explain';
import {
  restToTomorrow,
  withoutFixedMoves,
  type Instruction,
  type PlanOp,
} from '@/core/plan/instructions';
import { today } from '@/core/time/now';
import { entryToast, type Report, applyOps, spreadDay, spreadOpen } from '../../actions';
import { isDayBound } from '../../days';
import type { BoardDay, BoardRow } from '../../board';
import type { SheetEntry } from '../../components/CaptureDialog';
import { previewDues } from '../../rest';
import { noDayOf } from '../../components/PlanPreview';
import { instructionItems, opLines, restIsEmpty } from '../../say';
import { PlannerOffError, previewUser } from '../../services';
import { rememberRoom } from '../../room';
import { useUiStore } from '@/stores/ui';
import { tPlanner } from '@/strings.planner';
import type { Pending } from './constants';
import type { BoardMeta } from './useBoardMeta';

export function useBoardPreview(c: BoardMeta) {
  const {
    addRef,
    board,
    capturing,
    closedStored,
    data,
    declinedRef,
    location,
    lookForRef,
    lookSinceRef,
    mode,
    now,
    params,
    pending,
    pendingRunRef,
    phone,
    prefs,
    read,
    reading,
    readingRef,
    room,
    setAddError,
    setAsk,
    setBusy,
    setCapturing,
    setParams,
    setPending,
    setSayLine,
    setSheetLog,
    setText,
    sheetEntries,
    sheetOpen,
    stepUnit,
    titles,
  } = c;

  /** Shows what `ops` would do; nothing is stored until „Übernehmen“. `local` = the model read the sentence. */
  async function showPreview(
    said: PlanOp[],
    fromField = false,
    local?: Pending['local'],
    rest = false,
  ) {
    setAsk(undefined);
    setSayLine(undefined);
    // A fixed block (S4) is never moved – whether a picked question or the local model asked for it.
    const { ops, held } = board
      ? withoutFixedMoves(said, instructionItems(board))
      : { ops: said, held: undefined };
    if (held !== undefined && ops.length === 0) {
      setPending(undefined);
      setSayLine(tPlanner.say.fixed(held));
      return;
    }
    try {
      const out = await previewUser(ops);
      const titleOf = (key: string) => titles[key] ?? out.titles[key] ?? key;
      // „Woche vorschlagen“ (package 6): a proposal for the things without a day – its head says nothing moved yet.
      const proposal =
        ops.length > 0 && ops.every((o) => (o.op === 'replan' && !o.reshuffle) || o.op === 'split');
      const lines = rest
        ? [tPlanner.rest.line]
        : proposal
          ? [
              tPlanner.preview.head,
              ...opLines(
                ops.filter((o) => o.op === 'split'),
                titleOf,
                data?.today ?? today(),
              ),
            ]
          : opLines(ops, titleOf, data?.today ?? today());
      // What the proposal finds no day for; a thing too long for any day in one piece offers „In Teile aufteilen …“.
      const noDay = proposal ? noDayOf(out.result, titleOf) : [];
      setPending({
        ops,
        // The head of a proposal is for the preview only: after „Übernehmen“ the toast and the undo say what was done.
        lead: rest
          ? tPlanner.rest.done
          : proposal
            ? tPlanner.ops.replan
            : (lines[0] ?? tPlanner.ops.replan),
        ...(rest ? { rest: true } : {}),
        // A sentence the local model read says so above the lines: its reading is checked here, by the user.
        data: {
          lines,
          ...(local ? { note: tPlanner.say.localRead } : {}),
          ...(rest ? { noCounts: true } : {}),
          ...(board ? previewDues(board) : { dues: {} }),
          diff: out.result.diff,
          ...(noDay.length ? { noDay } : {}),
        },
        fromField,
        ...(local ? { local } : {}),
      });
    } catch (e) {
      if (!(e instanceof PlannerOffError)) throw e;
      useUiStore.getState().toast(tPlanner.toast.off);
    }
  }

  /** The rest preview – unless only what is nailed to today (or nothing) is left: then one calm line, no preview. */
  function previewRest(ops: PlanOp[], fromField: boolean) {
    if (restIsEmpty(ops)) {
      setPending(undefined);
      setSayLine(tPlanner.rest.nothing);
      return;
    }
    return showPreview(ops, fromField, undefined, true);
  }

  /** „Rest verteilen“: the ops of `moveAll(today, tomorrow)` as a preview; nothing moves before „Übernehmen“. */
  function showRest() {
    if (!board) return;
    return previewRest(
      restToTomorrow({ today: data?.today ?? today(), items: instructionItems(board) }),
      false,
    );
  }
  /**
   * What a day's „Rest verteilen“ may hand over: not „fest“, no fixed block, no dated turn of its source, and no part of
   * a thing in parts (its other parts lie on days the action does not name).
   */
  const movable = (r: BoardRow) =>
    !r.pinned && !r.fixed && !r.derived && !!r.entry && r.of === 1 && !isDayBound(r.entry);

  async function previewSpread(rows: readonly BoardRow[], from: string, open: boolean) {
    const free = rows.filter(movable);
    const loose = [...new Set(free.map((r) => r.itemKey))];
    const fixed = new Set(rows.filter((r) => r.pinned).map((r) => r.itemKey)).size;
    setAsk(undefined);
    if (loose.length === 0) {
      setPending(undefined);
      setSayLine(tPlanner.spread.fixed(fixed, open ? undefined : dayName(from)));
      return;
    }
    setSayLine(undefined);
    try {
      const out = await previewUser([], [], { loose, notBefore: from });
      setPending({
        ops: [],
        lead: tPlanner.spread.done,
        spread: { date: from, loose, fixed, ...(open ? { open: true as const } : {}) },
        data: {
          lines: [
            open ? tPlanner.open.spreadLine : tPlanner.spread.line,
            ...(fixed > 0 ? [tPlanner.spread.fixed(fixed, open ? undefined : dayName(from))] : []),
          ],
          noCounts: true,
          ...(board ? previewDues(board) : { dues: {} }),
          diff: out.result.diff,
          ...(out.result.heldBack?.length
            ? { note: tPlanner.toast.heldBack(out.result.heldBack.length) }
            : {}),
        },
        fromField: false,
      });
    } catch (e) {
      if (!(e instanceof PlannerOffError)) throw e;
      useUiStore.getState().toast(tPlanner.toast.off);
    }
  }

  /**
   * „Rest verteilen“ on the line „2 h 10 mehr als planbar“ of a day: the day's things that are not „fest“ (and not a
   * fixed block or a source's dated turn) go to the proposer, that day first, nothing before it – as a preview. The
   * fixed ones stay and are named („1 bleibt am Mi“).
   */
  async function showSpread(day: BoardDay) {
    // With a topic shown the sheet lists only its things, but the day is over-full as a whole: all of it is spread.
    const whole = read?.board.days.find((d) => d.date === day.date) ?? day;
    return previewSpread(whole.rows, day.date, false);
  }

  /** „Verteilen …“ of the tab „Noch offen“: its things that are not „fest“, today first – as a preview. */
  function showSpreadOpen() {
    return previewSpread(read?.board.open ?? [], read?.today ?? today(), true);
  }

  // A redirect of the mode (`room.ts`): replaces the history entry, writes nothing. Bare `/planner` waits for the
  // setting „Planer öffnet mit“.
  // The room shown is remembered for this run only (memory, nothing written): bare `/planner` returns to it today.
  useEffect(() => {
    if (room) rememberRoom(room, now);
  }, [room, now]);
  const redirectTo = mode.kind === 'redirect' ? mode.search : undefined;
  useEffect(() => {
    if (redirectTo === undefined || !prefs) return;
    // The router state stays: an explicit „Los“ (`STEPS_FRESH`) arrives without a day.
    setParams(new URLSearchParams(redirectTo), { replace: true, state: location.state });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the state of the entry being replaced, read at that moment
  }, [redirectTo, prefs, setParams]);

  // The words that are read once and then go (the mode's own words – `day`, `week`, `span`, `at` – stay):
  // `?new=1` (quick add) focuses the one field; `?rest=1` opens the preview of „Rest verteilen“; `?check=1`,
  // `?start=1` were read into their sheets; `?item=` is looked for once (also when the page is already there – a row
  // of the overview links into its day's room).
  useEffect(() => {
    if (mode.kind === 'redirect') return;
    const next = new URLSearchParams(params);
    const item = params.get('item');
    // With `run` the stage at the row is what shows (and takes the focus): no reveal of the row.
    if (item && !params.get('run')) {
      lookForRef.current = item;
      lookSinceRef.current = undefined;
    }
    // `run` (package 1b): the round (or with `step` „Los“) at that row of the room – read once, acted on once the row
    // is drawn (below).
    if (item && params.get('run')) {
      pendingRunRef.current = {
        unitId: `${item}#${Number(params.get('part') ?? 0) || 0}`,
        step: params.get('step') === '1',
        fresh: (location.state as { stepsFresh?: boolean } | null)?.stepsFresh === true,
      };
    }
    // `steps` (a reload while „Los“ was open): the stage again, where it was – never fresh, never a round.
    const steps = params.get('steps');
    if (steps && !params.get('run') && steps !== stepUnit)
      pendingRunRef.current = { unitId: steps, step: true, fresh: false, reopen: true };
    next.delete('run');
    next.delete('part');
    next.delete('step');
    if (params.get('new')) {
      // Desktop: the field in the page. Phone: the sheet (opened above) focuses its own field when it opens.
      if (!phone) addRef.current?.querySelector('input')?.focus();
      next.delete('new');
    } else if (params.get('rest')) {
      // `?rest=1` (the widgets, „Tag abschließen“ over the bus): the preview of „Rest verteilen“, once the board is there.
      if (!board) return;
      next.delete('rest');
      void showRest();
    }
    // `?close=1` (the „Heute“ card, the evening notification): the sheet opens during render; read once, removed –
    // only once the stored day is read, so a closed day is not asked again.
    if (closedStored !== undefined) next.delete('close');
    next.delete('check');
    next.delete('start');
    next.delete('item');
    // The level state (`room.ts`, `LevelState`) stays with the entry.
    if (next.toString() !== params.toString())
      setParams(next, { replace: true, state: location.state });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `showRest` reads the board this effect waits for
  }, [params, setParams, board, mode.kind, closedStored]);

  async function apply() {
    if (!pending) return;
    setBusy(true);
    try {
      if (pending.spread?.open)
        await spreadOpen(pending.spread.loose, pending.spread.fixed, titles);
      else if (pending.spread)
        await spreadDay(pending.spread.date, pending.spread.loose, pending.spread.fixed, titles);
      else await applyOps(pending.ops, pending.lead, titles, pending.rest === true);
      if (pending.fromField) setText('');
      setPending(undefined);
      // A sentence said in the phone's sheet changed the plan: the sheet gives the page back.
      if (pending.fromField) setCapturing(false);
    } finally {
      setBusy(false);
    }
  }

  /**
   * What stands when the user sets the model's reading aside: the rules' line, or – when the rules saw
   * no instruction – the promise that the next „Eintragen“ makes the ToDo. The sentence is not asked again.
   */
  function fallBackToRules(sentence: string, rules: Instruction, stopped: boolean) {
    declinedRef.current = sentence;
    if (rules.kind === 'explain') setSayLine(tPlanner.say.explain);
    else if (rules.kind === 'missing') setSayLine(tPlanner.say.missing(rules.query));
    else setSayLine(stopped ? tPlanner.say.stoppedLocal : tPlanner.say.discardedLocal);
  }

  /** „Verwerfen“: the text stays; a discarded model reading is not asked again for the same sentence. */
  function discard() {
    if (pending?.fromField && pending.local)
      fallBackToRules(pending.local.sentence, pending.local.rules, false);
    setPending(undefined);
    addRef.current?.querySelector('input')?.focus({ preventScroll: true });
  }

  // Escape while the model reads, wherever the focus is (the submit button is disabled meanwhile, so
  // a mouse user's focus may be nowhere): stop waiting, the sentence stays in the field.
  useEffect(() => {
    if (!reading) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      readingRef.current?.abort();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [reading, readingRef]);

  /** The line after an entry from the phone's sheet stays in the sheet; elsewhere the toast says it (`undefined`). */
  const reportFor = (typed: string): Report | undefined =>
    phone && capturing
      ? (said, run, action) => {
          if (!sheetOpen.current) return entryToast(said, run, action);
          const undo = run?.entry;
          const id = (sheetEntries.current += 1);
          setSheetLog((log) => [
            {
              id,
              text: typed,
              said,
              ...(undo ? { undo: () => undoEntry(undo.id) } : {}),
              ...(action ? { action } : {}),
            },
            ...log,
          ]);
        }
      : undefined;

  const setEntryState = (id: number, state: NonNullable<SheetEntry['state']>) =>
    setSheetLog((log) => log.map((e) => (e.id === id ? { ...e, state } : e)));

  const undoSheetEntry = (entry: SheetEntry) => {
    setEntryState(entry.id, 'undoing');
    void entry.undo?.().then((ok) => setEntryState(entry.id, ok ? 'undone' : 'failed'));
  };

  /** „Fertig“, Esc, the X, a swipe: what the field was answering goes with the sheet (the page has no field). */
  const closeSheet = () => {
    readingRef.current?.abort();
    setCapturing(false);
    setAsk(undefined);
    setSayLine(undefined);
    setAddError(false);
    if (pending?.fromField) setPending(undefined);
  };

  return {
    ...c,
    apply,
    closeSheet,
    discard,
    fallBackToRules,
    movable,
    previewRest,
    reportFor,
    showPreview,
    showRest,
    showSpread,
    showSpreadOpen,
    undoSheetEntry,
  };
}

export type BoardPreview = ReturnType<typeof useBoardPreview>;
