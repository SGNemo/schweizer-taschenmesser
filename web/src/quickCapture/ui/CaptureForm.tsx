import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { useFocusSettings } from '@/core/settings/focus';
import { now, today } from '@/core/time/now';
import { t } from '@/strings';
import { Button, Dialog, useMediaQuery } from '@/ui';
import { parseCapture, type CaptureFields, type CaptureType } from '../parser';
import { splitCapture } from '../parser/split';
import { useCaptureSettings } from '../settings';
import {
  CaptureError,
  saveCapture,
  saveCaptures,
  saveItem,
  targetFor,
  type CaptureItem,
  type SavedCapture,
} from '../targets';
import { formatDay } from '@/core/time/dates';
import { fullFormPath } from '../targets/fullForm';
import { announceSaved } from './announceSaved';
import {
  batchTypes,
  finalPick,
  isReminder,
  kindsOf,
  lookupInvoice,
  readLine,
  typeLabel,
  reminderRow,
  resolveReminder,
  withoutPart,
  type LookupResult,
  type ReminderRow,
} from './batch';
import { previewChips } from './chips';
import { FieldPanel, missingFields, type FieldEdits } from './FieldPanel';
import { visibleTypes } from './typeFold';
import { clearCaptureDraft, readCaptureDraft, writeCaptureDraft } from './draft';
import { clearReopenDraft, peekReopenDraft, reopenCapture } from './reopen';
import { resolveTarget } from './resolve';
import styles from './CaptureForm.module.css';
import { useCaptureTypes } from './useCaptureTypes';

/** A reminder line turned unsure at save while there is no ToDo target: the person picks one. */
class ChooseTarget extends Error {
  constructor(
    readonly keys: string[],
    readonly payee: string,
  ) {
    super('choose-target');
  }
}

export interface CaptureFormProps {
  initialText?: string;
  /** Starts with this destination chosen ("create from this mail"); the user can still pick another. */
  initialType?: CaptureType;
  /** Merged over the parsed fields before saving (e.g. the body of shared text); single entry only. */
  extra?: Partial<CaptureFields>;
  /** Capture window: Tab / Shift+Tab switch the type instead of moving focus. */
  tabSwitchesType?: boolean;
  /** Select the initial text so that typing replaces it (clipboard prefill). */
  selectInitial?: boolean;
  /** Keep typed text on the device until the sheet closes, so a killed app gets it back (C04). */
  keepDraft?: boolean;
  /** „Als Ausgabe buchen“ on money lines of a batch; off where no toast can confirm or undo it (capture window). */
  bookChip?: boolean;
  /** Shared text: always one entry, never split into lines or sentences (U17). */
  oneEntry?: boolean;
  /** Ctrl+Enter: open the module's full form pre-filled (where it supports that). */
  onOpenFull?: (path: string) => void;
  /**
   * A fixed id per target type for the single sheet (create-if-absent, `SaveOptions.id`): an invoice from a
   * mail is saved under the id the mail list uses, so both ways find the same entry. Never used by a batch.
   */
  idFor?: Partial<Record<CaptureType, string>>;
  onSaved: (saved: SavedCapture) => void;
  onCancel?: () => void;
  /** Further ways in (quick add: free text, the other forms): above the actions, which stay the sheet's foot (K4). */
  beforeActions?: ReactNode;
  /**
   * The chosen target's fields as inputs below the line (`CaptureTarget.fields`), prefilled and editable; a
   * missing required one is named at its field after a save attempt (the mail dialog). Single entry only.
   */
  editFields?: boolean;
  /**
   * The single entry's kind as the form reads it now (the share page says what „Speichern“ would store next to it,
   * package 1). Called when it changes; never with a batch.
   */
  onRead?: (type: CaptureType) => void;
}

function errorText(e: unknown): string {
  if (e instanceof CaptureError) {
    if (e.code === 'module-off') return t.quickCapture.errors.moduleOff(e.detail ?? '');
    if (e.code === 'invalid') return t.quickCapture.errors.invalid;
    if (e.code === 'currency') return t.quickCapture.errors.currency(e.detail ?? '');
    if (e.code === 'full' && e.detail) return e.detail;
  }
  return t.quickCapture.errors.failed;
}

/** The error a save would end with, found before a booking is offered for confirmation (X33). */
function buildProblem(type: CaptureType, fields: CaptureFields): string | undefined {
  try {
    targetFor(type).build(fields, { today: today() });
    return undefined;
  } catch (e) {
    return errorText(e);
  }
}

/**
 * Free-text capture: live parse, type chips, Enter saves. Shared by the app sheet, the share page
 * and the capture window. Text with several lines (or "A, B und C" sentences, see
 * `parser/split.ts`) shows one preview row per entry and saves them all at once; each row is read
 * exactly like the same text typed alone.
 */
export function CaptureForm({
  initialText = '',
  initialType,
  extra,
  tabSwitchesType,
  selectInitial,
  keepDraft,
  oneEntry,
  bookChip = true,
  onOpenFull,
  beforeActions,
  idFor,
  editFields,
  onSaved,
  onCancel,
  onRead,
}: CaptureFormProps) {
  const [settings] = useCaptureSettings();
  // One source for the module states and the types they allow (a second query could lag behind).
  const { states, available, fitness, place, breaks, pickable } = useCaptureTypes();
  const [focus] = useFocusSettings();
  // "Ändern" after a multi-line save puts the text back (see `reopen.ts`).
  // A text kept from an app the phone killed mid-typing comes back too (C04, `draft.ts`).
  const [text, setText] = useState(
    () => initialText || peekReopenDraft() || (keepDraft ? readCaptureDraft() : undefined) || '',
  );
  const [override, setOverride] = useState<CaptureType | undefined>(initialType);
  // The person picked the target in this sheet (not a preset like the mail dialog's `initialType`).
  // A target picked in this sheet that is final (decided at the moment of the pick, see `finalPick`).
  const [picked, setPicked] = useState(false);
  // A type picked by hand at the chips holds for every line of a batch (QA round 8 N1, decisions/focus-principles.md);
  // lines the parser reads keep their own target until then. „Einkauf“ also splits at commas.
  const [allType, setAllType] = useState<CaptureType | undefined>();
  // Hand-picked targets of single rows in a multi-line capture, keyed by the row's text and how often
  // that text came before (two identical lines keep their own choice; lines may move).
  const [rowOverride, setRowOverride] = useState<
    Record<string, { type: CaptureType; final: boolean }>
  >({});
  // „Als Ausgabe buchen“ on a line of a batch: that line in the single sheet, on top of this one.
  const [booking, setBooking] = useState<{ part: string; label: string } | undefined>();
  // The row whose target choice is open (rows show their target as text; a tap opens the choice).
  const [choosing, setChoosing] = useState<string | undefined>();
  // Open-invoice lookups of payment reminder lines, keyed by the line (`findOpenInvoice`).
  const [lookups, setLookups] = useState<Record<string, LookupResult>>({});
  const [error, setError] = useState('');
  // The edit panel (`editFields`): values changed by hand, and whether a save was tried (messages only then).
  const [edits, setEdits] = useState<FieldEdits>({});
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  // „Mehr (n)“ opened: every type chip in view until the sheet closes (decision #856).
  const [typesOpen, setTypesOpen] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // „Strg+Enter …“ only where there is a keyboard (N4).
  const keyboard = useMediaQuery('(hover: hover) and (pointer: fine)');
  // The booking toast outlives the sheet: its undo must know whether the sheet is still there.
  const mounted = useRef(true);
  const textRef = useRef(text);
  useEffect(() => {
    textRef.current = text;
  }, [text]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const items = allType === 'list';
  // A batch never books: a booking type picked on a single line does not carry into the lines.
  const batchAll = allType && batchTypes([allType]).length > 0 ? allType : undefined;
  const parts = useMemo(
    () => (oneEntry ? [text] : splitCapture(text, { items })),
    [text, oneEntry, items],
  );
  const multi = parts.length > 1;
  // One entry: the text as typed (a single line is read exactly as before the split existed).
  const single = parts.length === 1 && text.includes('\n') && !oneEntry ? parts[0]! : text;
  const result = useMemo(
    () =>
      parseCapture(single, {
        now: new Date(now()),
        defaultType: settings?.defaultType,
        fitness,
        place,
        breaks,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `fitness` is rebuilt per render; its two flags are the deps
    [single, settings?.defaultType, fitness.meal, fitness.workout, place, breaks],
  );
  const resolveOpts = {
    available,
    noQuestion: focus.captureNoQuestion,
    defaultType: settings?.defaultType,
  };
  const resolved = resolveTarget(single, result, { ...resolveOpts, override });
  // No question: text the parser is unsure about goes to the default target (the ToDo inbox) as typed.
  const fallbackType = resolved.inbox ? resolved.type : undefined;
  const panel = editFields && !multi;
  const singleFields: CaptureFields = { ...resolved.fields, ...extra, ...(panel ? edits : {}) };
  const readType = resolved.type;
  useEffect(() => {
    if (!multi && readType) onRead?.(readType);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `onRead` is the page's callback; the read kind is what changes
  }, [readType, multi]);
  // The single sheet treats a payment reminder the same way as a line of a batch.
  // Lookups are keyed by the line and whether invoices are on (switching the module looks again).
  const lookupKey = (line: string) => `${states?.invoices ? 1 : 0}:${line}`;
  const basePlan = reminderRow(
    resolved.type,
    singleFields,
    multi ? undefined : lookups[lookupKey(single)],
    available,
  );
  const singlePending =
    !multi && isReminder(resolved.type, singleFields) && !(lookupKey(single) in lookups);
  const singleFinal = picked && override !== undefined;
  const singlePlan: ReminderRow = singleFinal
    ? { type: resolved.type, fields: singleFields }
    : basePlan;
  const type = singlePlan.type;
  const fields = singlePlan.fields;
  // Noted on an existing invoice: no new-invoice chips (its own due date would contradict the hint).
  const chips = previewChips(fields, type, result.notes, today()).filter(
    (c) => !singlePlan.amend || c.id === 'amount',
  );
  const specs = panel && type ? targetFor(type).fields : [];
  // The single entry books money (`requiresConfirm`): its main button says „Buchen“ and that tap is the confirmation.
  const books = !multi && !!type && !!targetFor(type).requiresConfirm;
  // A reminder noted on its open invoice needs nothing more than the line.
  const missing = singlePlan.amend ? {} : missingFields(specs, fields);

  const rows = useMemo(
    () =>
      multi
        ? parts.map((part, i) => {
            const key = `${part}#${parts.slice(0, i).filter((p) => p === part).length}`;
            const chosen = rowOverride[key];
            // The one reading of a line (`readLine`, shared with the planner's „Tage einteilen“); a batch never
            // books: a money line becomes a ToDo with its amount (Q1 a).
            const { readType, notes, inbox, ...row } = readLine(part, {
              ...resolveOpts,
              fitness,
              place,
              breaks,
              // A row's own pick wins over the type picked for all lines.
              override: chosen?.type ?? batchAll,
            });
            // A payment reminder: noted on its open invoice, a ToDo „… prüfen“, or a new invoice. A target
            // picked by hand is final when the pick said so (`finalPick`, decided at the moment of the pick).
            const asReminder = isReminder(row.type, row.fields);
            const base: ReminderRow = asReminder
              ? reminderRow(row.type, row.fields, lookups[lookupKey(part)], available)
              : row;
            const reminder = asReminder && !chosen?.final;
            const plan: ReminderRow = reminder ? base : row;
            const rowChips = previewChips(plan.fields, plan.type, notes, today()).filter(
              (c) => c.id !== 'target',
            );
            return {
              part,
              key,
              inbox,
              ...row,
              ...plan,
              reminder,
              readType,
              pending: asReminder && !(lookupKey(part) in lookups),
              source: row.fields,
              lookup: lookups[lookupKey(part)],
              chips: rowChips,
            };
          })
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `resolveOpts`, `available`, `lookupKey` and `fitness` are rebuilt every render from the values listed here
    [
      multi,
      parts,
      rowOverride,
      batchAll,
      lookups,
      states,
      focus.captureNoQuestion,
      settings?.defaultType,
      fitness.meal,
      fitness.workout,
      place,
      breaks,
    ],
  );
  // „ToDo 9 · Termin 3“: what the rows turn into, in the order the kinds first appear (W07).
  const kinds = useMemo(() => kindsOf(rows), [rows]);
  const rowTypes = batchTypes(pickable);

  // Reminder lines look for their open invoice while the person types; the result only changes text.
  // Keyed by the line and whether invoices are on, so switching the module on or off looks again.
  const pending = (
    multi
      ? rows.filter((r) => r.reminder).map((r) => ({ key: lookupKey(r.part), fields: r.source }))
      : !singleFinal && isReminder(resolved.type, singleFields)
        ? [{ key: lookupKey(single), fields: singleFields }]
        : []
  ).filter((p) => !(p.key in lookups));
  const pendingKey = pending.map((p) => p.key).join('\n');
  const pendingRef = useRef(pending);
  useEffect(() => {
    pendingRef.current = pending;
  });
  useEffect(() => {
    if (!pendingKey) return;
    let live = true;
    void (async () => {
      const found: Record<string, LookupResult> = {};
      for (const p of pendingRef.current) found[p.key] = await lookupInvoice(p.fields);
      if (live) setLookups((cur) => ({ ...cur, ...found }));
    })();
    return () => {
      live = false;
    };
  }, [pendingKey]);
  // A typed date that does not exist ("31.11."): the adapters would fall back to today, so the
  // entry is incomplete until the date is fixed (X20).
  const badDate = (list: readonly { id: string }[]) =>
    list.some((c) => c.id === 'note-invalid-date');

  useEffect(() => {
    clearReopenDraft();
    inputRef.current?.focus();
    if (selectInitial) inputRef.current?.select();
  }, [selectInitial]);

  // Closing the sheet (or saving, below) ends the draft; a killed app never gets here.
  useEffect(() => (keepDraft ? clearCaptureDraft : undefined), [keepDraft]);

  const change = (value: string) => {
    setText(value);
    if (keepDraft) writeCaptureDraft(value);
    setError('');
    // A new prefix or a cleared field starts over; otherwise the user's manual choice sticks.
    if (!value.trim()) {
      setOverride(undefined);
      setPicked(false);
      setAllType(undefined);
      setRowOverride({});
    }
  };

  /**
   * `key` is the row's text and how often it came before. Whether the pick is final is decided now,
   * against what the row shows at this moment (`finalPick`), never later.
   */
  const pickRow = (key: string, next: CaptureType) => {
    const row = rows.find((r) => r.key === key);
    const final = row ? finalPick(next, row.readType, row.type, row.pending) : true;
    setRowOverride((o) => ({ ...o, [key]: { type: next, final } }));
    setError('');
  };

  // Several lines: the chips pick for all of them, never a booking (a batch never books).
  const chipTypes = multi ? rowTypes : pickable;
  const chipType = multi ? batchAll : type;
  const shownTypes = visibleTypes(chipTypes, chipType, typesOpen);

  const pick = (next: CaptureType) => {
    setOverride(next);
    setPicked(finalPick(next, result.type, singlePlan.type, singlePending));
    // A pick by hand holds for every line; single rows picked before follow it (N1).
    setAllType(next);
    setRowOverride({});
    setError('');
    // Another target asks anew: its messages only after the next attempt.
    setTried(false);
    // Back to the field so Enter saves right after a mouse pick.
    inputRef.current?.focus();
  };

  const cycle = (step: 1 | -1) => {
    if (chipTypes.length === 0) return;
    const i = chipType ? chipTypes.indexOf(chipType) : step === 1 ? -1 : 0;
    pick(chipTypes[(i + step + chipTypes.length) % chipTypes.length]!);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter saves, Shift+Enter starts a new line (one line = one entry); IME composition keeps Enter.
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      const path =
        (e.ctrlKey || e.metaKey) && !multi && type && onOpenFull
          ? fullFormPath(type, fields, text)
          : undefined;
      if (path) onOpenFull?.(path);
      else submit();
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onCancel?.();
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !text.includes('\n')) {
      // With several lines the arrows move the cursor; the rows have their own target menus.
      e.preventDefault();
      cycle(e.key === 'ArrowDown' ? 1 : -1);
    } else if (e.key === 'Tab' && tabSwitchesType && pickable.length > 1 && !multi) {
      e.preventDefault();
      cycle(e.shiftKey ? -1 : 1);
    }
  };

  /** The batch as saved: reminder lines are looked up once more, so a settled invoice is never noted. */
  const batchItems = async (): Promise<CaptureItem[]> => {
    const settled = await Promise.allSettled(
      rows.map(async (r): Promise<CaptureItem> => {
        if (!r.reminder) return { type: r.type!, fields: r.fields };
        const plan = await resolveReminder('invoice', r.source, available, r.lookup);
        if (!plan.type) throw new ChooseTarget([lookupKey(r.part)], r.source.title);
        return { type: plan.type, fields: plan.fields, amend: plan.amend, fallback: plan.fallback };
      }),
    );
    // Every line that needs a target asks at once, not one per attempt.
    const choose = settled.flatMap((s) =>
      s.status === 'rejected' && s.reason instanceof ChooseTarget ? [s.reason] : [],
    );
    if (choose.length > 0)
      throw new ChooseTarget(
        choose.flatMap((c) => c.keys),
        choose[0]!.payee,
      );
    return settled.map((s) => {
      if (s.status === 'rejected') throw s.reason;
      return s.value;
    });
  };
  /** The single sheet's entry, a reminder looked up once more like a line of the batch. */
  const singleItem = async (): Promise<CaptureItem> => {
    if (singleFinal || !isReminder(resolved.type, singleFields))
      return { type: type!, fields, ...(idFor?.[type!] ? { id: idFor[type!] } : {}) };
    const plan = await resolveReminder(
      resolved.type,
      singleFields,
      available,
      lookups[lookupKey(single)],
    );
    if (!plan.type) throw new ChooseTarget([lookupKey(single)], singleFields.title);
    const id = !plan.amend ? idFor?.[plan.type] : undefined;
    return {
      type: plan.type,
      fields: plan.fields,
      amend: plan.amend,
      fallback: plan.fallback,
      ...(id ? { id } : {}),
    };
  };

  // A fixed id (`idFor`) is a wish, never a reason to lose what the sheet shows: when an entry under it was
  // deleted meanwhile, nothing is brought back – the shown values are saved under a new id.
  const saveWithId = async (ty: CaptureType, f: CaptureFields, confirmed: boolean) => {
    const id = idFor?.[ty];
    const saved = await saveCapture(ty, f, { confirmed, ...(id ? { id } : {}) });
    return id && saved.existed === 'tombstone' ? saveCapture(ty, f, { confirmed }) : saved;
  };
  // The same rule for a reminder line that becomes a new invoice (`saveItem` with the item's id).
  const saveItemWithId = async (item: CaptureItem) => {
    const saved = await saveItem(item);
    return item.id && saved.existed === 'tombstone' ? saveItem({ ...item, id: undefined }) : saved;
  };

  // `confirmed` only for the single sheet, whose main button reads „Buchen“ for a booking; a batch never passes it
  // (and never books).
  const save = async (confirmed: boolean) => {
    if (busy || (!multi && !type)) return;
    setBusy(true);
    try {
      onSaved(
        multi
          ? await saveCaptures(await batchItems(), text)
          : isReminder(resolved.type, singleFields)
            ? await saveItemWithId(await singleItem())
            : await saveWithId(type!, fields, confirmed),
      );
      setText('');
      setEdits({});
      setTried(false);
      if (keepDraft) clearCaptureDraft();
      setOverride(undefined);
      setPicked(false);
      setAllType(undefined);
      setRowOverride({});
      inputRef.current?.focus();
    } catch (e) {
      if (e instanceof ChooseTarget) {
        // Unsure at save and no ToDos: the line now asks for its target, with the reason.
        setLookups((cur) => ({
          ...cur,
          ...Object.fromEntries(e.keys.map((k) => [k, 'failed' as const])),
        }));
        setError(t.quickCapture.multi.dunningChoose(e.payee));
      } else setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    // Module states are still loading: which modules are on is not known yet, so do not guess.
    if (!states) return;
    // A reminder line is still being looked up: wait (milliseconds), never save a guess.
    if (pending.length > 0) return;
    if (!text.trim()) return setError(t.quickCapture.empty);
    if (multi) {
      const unsure = rows.find((r) => !r.type && r.reminder);
      if (unsure) return setError(t.quickCapture.multi.dunningChoose(unsure.source.title));
      if (rows.some((r) => !r.type)) return setError(t.quickCapture.chooseType);
      if (rows.some((r) => badDate(r.chips))) return setError(t.quickCapture.errors.invalid);
      // One tap saves the batch; nothing in it books, so nothing asks for a confirmation (U04).
      return void save(false);
    }
    if (!type && isReminder(resolved.type, singleFields))
      return setError(t.quickCapture.multi.dunningChoose(singleFields.title));
    if (!type) return setError(t.quickCapture.chooseType);
    if (badDate(chips)) return setError(t.quickCapture.errors.invalid);
    if (panel) {
      setTried(true);
      // The missing fields say so at the field (the panel), not in one sentence for all.
      if (Object.keys(missing).length > 0) return setError('');
    }
    // A booking: the main button already says „Buchen“, so this one tap books (N2, decisions/features-kopf-leer.md);
    // an entry that cannot be built says why before anything is written.
    if (books) {
      const problem = buildProblem(type, fields);
      if (problem) return setError(problem);
    }
    void save(true);
  };

  /** The row target buttons, so focus returns to the row when its choice closes. */
  const targetRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  // Stable, so a re-render while the choice is open (a lookup finishing) does not open it again.
  const openPicker = useCallback((el: HTMLSelectElement | null) => {
    if (!el) return;
    el.focus();
    try {
      el.showPicker?.();
    } catch {
      // Not allowed here (no user activation, older browser): the focused select opens on the next tap.
    }
  }, []);
  const closeChoice = (key: string, refocus: boolean) => {
    setChoosing(undefined);
    if (refocus) requestAnimationFrame(() => targetRefs.current[key]?.focus());
  };

  /** „ToDo“, „Rechnung · 13. Okt. · Datum angenommen“, „Mahnung zu Rechnung … · vermerken“. */
  const rowTargetText = (r: (typeof rows)[number]): string => {
    if (r.amend)
      return t.quickCapture.multi.dunningMatch(r.amend.payee, formatDay(r.amend.dueDate, 'd. MMM'));
    // Unsure and no ToDos: the line says why it asks for a target.
    if (!r.type && r.reminder) return t.quickCapture.multi.dunningChoose(r.source.title);
    if (!r.type) return t.quickCapture.multi.choose;
    return [
      typeLabel(r.type, r.fields.kind),
      ...(r.inbox ? [t.quickCapture.multi.inbox] : []),
      ...r.chips.map((c) => c.label),
    ].join(' · ');
  };

  // W25: a timed line becomes a Termin unless it says „erinnere mich“; the batch names the word once, while no
  // line uses it yet (one trigger word, no second button). Only a Termin counts: it means the calendar is on, so a
  // reminder is possible; a timed ToDo (calendar off) or fitness line is no such case.
  const timedNoReminder =
    multi &&
    rows.some((r) => r.type === 'event' && r.fields.time) &&
    !rows.some((r) => r.type === 'reminder');

  return (
    <>
      <form
        className={styles.form}
        data-keep-visible
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <textarea
          ref={inputRef}
          data-autofocus
          className={styles.input}
          value={text}
          rows={Math.min(6, text.split('\n').length)}
          onChange={(e) => change(e.target.value)}
          onKeyDown={onKeyDown}
          // The money example only where the finance module is on (N4).
          placeholder={
            !states || available.includes('finance')
              ? t.quickCapture.placeholder
              : t.quickCapture.placeholderNoMoney
          }
          aria-label={t.quickCapture.inputLabel}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="done"
        />
        {multi ? (
          // Several lines: the calm promise, on every device (U01).
          <p className={styles.hint} data-testid="capture-line-hint">
            {t.quickCapture.multi.calmHint}
            {timedNoReminder ? ` ${t.quickCapture.multi.reminderHint}` : null}
          </p>
        ) : (
          <p className={[styles.hint, styles.lineHint].join(' ')} data-testid="capture-line-hint">
            {t.quickCapture.multi.lineHint}
          </p>
        )}

        {multi && kinds.length > 1 ? (
          // More than one place: say it above the rows, so a line that is no ToDo is seen first (W07).
          <p className={styles.hint} data-testid="capture-kinds">
            {t.quickCapture.multi.kinds(kinds)}
          </p>
        ) : null}
        {multi ? (
          <ul
            className={styles.rows}
            aria-label={t.quickCapture.multi.listLabel(rows.length)}
            aria-live="polite"
            data-testid="capture-rows"
          >
            {rows.map((r) => (
              <li key={r.key} className={styles.row} data-testid="capture-row">
                <span className={styles.rowTitle}>{r.fields.title || r.part}</span>
                <div className={styles.chips}>
                  {choosing === r.key ? (
                    <select
                      className={styles.rowType}
                      aria-label={t.quickCapture.multi.rowTarget(r.part)}
                      value={r.type ?? ''}
                      // One tap: the list opens right away where the browser allows it.
                      ref={openPicker}
                      onChange={(e) => {
                        pickRow(r.key, e.target.value as CaptureType);
                        closeChoice(r.key, true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== 'Escape') return;
                        e.preventDefault();
                        e.stopPropagation();
                        closeChoice(r.key, true);
                      }}
                      onBlur={() => closeChoice(r.key, false)}
                      data-testid="capture-row-type"
                    >
                      {r.type ? null : <option value="">{t.quickCapture.multi.choose}</option>}
                      {rowTypes.map((a) => (
                        <option key={a} value={a}>
                          {typeLabel(a, r.fields.kind)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    // The target as words; a tap opens the choice (no select in the first view).
                    <button
                      type="button"
                      ref={(el) => {
                        targetRefs.current[r.key] = el;
                      }}
                      className={styles.rowTarget}
                      aria-label={`${t.quickCapture.multi.rowTarget(r.part)}: ${rowTargetText(r)}`}
                      onClick={() => setChoosing(r.key)}
                      data-testid="capture-row-target"
                      data-type={r.type ?? ''}
                    >
                      {rowTargetText(r)}
                    </button>
                  )}
                  {r.booking && bookChip
                    ? (() => {
                        const label =
                          r.booking === 'income'
                            ? t.quickCapture.multi.bookIncome
                            : t.quickCapture.multi.bookExpense;
                        return (
                          <button
                            type="button"
                            className={[styles.chip, styles.chipAction].join(' ')}
                            aria-label={t.quickCapture.multi.bookLine(label, r.part)}
                            onClick={() => setBooking({ part: r.part, label })}
                            data-testid="capture-row-book"
                          >
                            {label}
                          </button>
                        );
                      })()
                    : null}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className={styles.chips} aria-live="polite" data-testid="capture-chips">
            {chips.map((c) => (
              <span key={c.id} className={[styles.chip, c.warn ? styles.warn : ''].join(' ')}>
                {c.label}
              </span>
            ))}
          </div>
        )}
        {!multi && singlePlan.amend ? (
          // The single sheet says too that an existing invoice is noted, not a new one created.
          <p className={styles.hint} role="status" data-testid="capture-dunning-hint">
            {t.quickCapture.multi.dunningWill(
              singlePlan.amend.payee,
              formatDay(singlePlan.amend.dueDate, 'd. MMM'),
            )}
          </p>
        ) : null}

        {available.length === 0 && states ? (
          <p className={styles.hint}>{t.quickCapture.noTargets}</p>
        ) : null}
        {!multi && text.trim() && !type && available.length > 0 ? (
          <p className={styles.hint} role="status">
            {t.quickCapture.chooseType}
          </p>
        ) : null}
        {!multi && fallbackType ? (
          <p className={styles.hint} role="status" data-testid="capture-inbox-hint">
            {t.quickCapture.inboxHint(t.quickCapture.target[fallbackType])}
          </p>
        ) : null}
        {!multi &&
        keyboard &&
        onOpenFull &&
        type &&
        fullFormPath(type, fields, text) &&
        text.trim() ? (
          <p className={styles.hint}>{t.quickCapture.fullFormHint}</p>
        ) : null}

        {multi && chipTypes.length === 0 ? null : (
          <div className={styles.types}>
            {/* Five fixed chips and one for the selected type; the rest behind „Mehr (n)“ (decision #856).
                With several lines they stay and pick for all lines (N1). */}
            <div
              className={styles.typeGroup}
              role="radiogroup"
              aria-label={multi ? t.quickCapture.multi.allLabel : t.quickCapture.title}
            >
              {shownTypes.shown.map((a) => (
                <button
                  key={a}
                  type="button"
                  role="radio"
                  aria-checked={a === chipType}
                  tabIndex={tabSwitchesType ? -1 : 0}
                  className={styles.type}
                  onClick={() => pick(a)}
                >
                  {typeLabel(a, multi ? undefined : fields.kind)}
                </button>
              ))}
            </div>
            {shownTypes.hidden > 0 ? (
              <button
                type="button"
                className={styles.type}
                aria-expanded={false}
                tabIndex={tabSwitchesType ? -1 : 0}
                onClick={() => setTypesOpen(true)}
                data-testid="capture-more-types"
              >
                {t.quickCapture.moreTypes(shownTypes.hidden)}
              </button>
            ) : null}
          </div>
        )}

        {panel && type ? (
          <FieldPanel
            specs={specs}
            fields={fields}
            errors={tried ? missing : {}}
            onEdit={(next) => {
              setEdits((cur) => ({ ...cur, ...next }));
              setError('');
            }}
          />
        ) : null}

        {beforeActions}
        <div className={multi ? `${styles.actions} ${styles.actionsSticky}` : styles.actions}>
          {onCancel ? <Button onClick={onCancel}>{t.actions.cancel}</Button> : null}
          {/* Disabled for the moment module states load: which modules are on is not known yet. */}
          <Button
            type="submit"
            variant="primary"
            disabled={busy || !text.trim() || !states || pending.length > 0}
          >
            {multi
              ? t.quickCapture.multi.saveAll(rows.length)
              : books
                ? t.quickCapture.book
                : t.quickCapture.save}
          </Button>
        </div>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </form>
      {booking !== undefined ? (
        // The single sheet with the line: its main button „Buchen“ books; booked, the line leaves the batch.
        <Dialog open onClose={() => setBooking(undefined)} title={booking.label} size="roomy">
          <CaptureForm
            initialText={booking.part}
            initialType="finance"
            onCancel={() => setBooking(undefined)}
            onSaved={(saved) => {
              const { part } = booking;
              setBooking(undefined);
              change(withoutPart(text, part));
              // „Rückgängig“ takes the booking back and puts the line back into the batch.
              void announceSaved({
                ...saved,
                undo: async () => {
                  await saved.undo();
                  // The sheet is gone: the line comes back in a fresh one, never lost.
                  if (!mounted.current) return reopenCapture(part);
                  const cur = textRef.current;
                  change(cur.trim() ? `${cur}\n${part}` : part);
                },
              });
              inputRef.current?.focus();
            }}
          />
        </Dialog>
      ) : null}
    </>
  );
}
