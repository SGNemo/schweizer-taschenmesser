/**
 * Recording in one grip (CONCEPT §3, A11Y §3): type an amount (an optional word after it is the payee), Enter or
 * "Erfassen". The confirmation replaces the row for 8 s or until the next entry; its text goes into the card's live
 * region (passed in as `announce`), which exists before the message. Reused by the finance page in package 6.
 */
import { useHideValues } from '@/core/focus/hideValues';
import { useSubmitOnce } from '@/core/forms/submitOnce';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { deleteMeta, getMeta, setMeta } from '@/core/db/metaKv';
import { formatMoney } from '@/core/money';
import { today } from '@/core/time/dates';
import { undoEntry } from '@/core/undo';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { Button, Chip, Chips, Icon, SensitiveValue, TextField, useMediaQuery } from '@/ui';
import { PHONE_QUERY } from '@/ui/Patterns';
import { guessCategory, readCapture, topCategories } from '../capture';
import { loadFree } from '../freeData';
import { recordExpense, useCardConfirmation } from '../record';
import { transactionRepo } from '../repo';
import { loadRules } from '../rulesStore';
import type { FinanceData } from '../types';
import { sentence, slot } from './Amounts';
import { asksForBalance } from '../emptyHead';
import { figureText } from './FreeParts';
import styles from '../widgets/FreeWidget.module.css';
import { tFinance } from '@/strings.finance';

export const CARD_DRAFT_KEY = 'finance.cardDraft';
const CONFIRM_MS = 8000;

interface Done {
  id: string;
  /** The undo journal's entry of this booking. */
  undoId?: number;
  amountMinor: number;
  categoryId?: string;
  text: string;
}

export function CaptureRow({
  data,
  currency,
  hide,
  announce,
  onEdit,
  extra,
  submitVariant = 'primary',
}: {
  data: FinanceData;
  currency: string;
  hide: boolean;
  /** Writes one message into the surface's polite live region. */
  announce: (text: string) => void;
  /** "Ändern": opens the booking editor for this booking. */
  onEdit: (id: string) => void;
  /** The slot after "Erfassen" ("Geht das?", package 2). */
  extra?: ReactNode;
  /** `secondary` on the finance page, whose head holds the one filled action ("Buchung eintragen"). */
  submitVariant?: 'primary' | 'secondary';
}) {
  const phone = useMediaQuery(PHONE_QUERY);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState<Done | null>(null);
  const hideSetting = useHideValues();
  const [draftShown, setDraftShown] = useState(!hide);
  const field = useRef<HTMLInputElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const hold = useRef(false);
  const toastStay = useUiStore((s) => s.toastStay);
  const loaded = useRef(false);

  // The kept draft (device-local), read once.
  useEffect(() => {
    void getMeta<string>(CARD_DRAFT_KEY).then((d) => {
      loaded.current = true;
      if (d) setText((cur) => cur || d);
    });
  }, []);
  // Written on input, debounced; cleared on send.
  useEffect(() => {
    if (!loaded.current) return;
    const id = setTimeout(() => {
      void (text ? setMeta(CARD_DRAFT_KEY, text) : deleteMeta(CARD_DRAFT_KEY));
    }, 300);
    return () => clearTimeout(id);
  }, [text]);

  // The confirmation stands 8 s, not while focus or the pointer is inside, never with "Hinweise bleiben stehen".
  useEffect(() => {
    if (!done || toastStay) return;
    const id = setInterval(() => {
      if (hold.current) return;
      clearInterval(id);
      const inside = row.current?.contains(document.activeElement);
      setDone(null);
      if (inside) setTimeout(() => field.current?.focus(), 0);
    }, CONFIRM_MS);
    return () => clearInterval(id);
  }, [done, toastStay]);

  const parsed = readCapture(text, today());
  const money = (m: number) => formatMoney(m, currency);
  const categoryName = (id?: string) => data.categories.find((c) => c.id === id)?.name;

  function endConfirm() {
    const inside = row.current?.contains(document.activeElement);
    setDone(null);
    if (inside) setTimeout(() => field.current?.focus(), 0);
  }

  /** Undefined while no balance is entered (QA 8 G1): the sentence then says no figure. */
  async function freeTodayText(): Promise<string | undefined> {
    const { free } = await loadFree(today());
    if (asksForBalance(free)) return undefined;
    if (hide) return tFinance.sr.hiddenAmount;
    // Past 0 it says "… fehlen" like the figure (QA 7 G2); waiting: what is still there.
    return free.state === 'waiting'
      ? money(free.stillThereMinor ?? 0)
      : figureText(free, 'today', money).text;
  }

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    const r = readCapture(text, today());
    if (!r.ok) {
      setError(
        r.reason === 'currency'
          ? t.quickCapture.errors.currency(r.currency)
          : tFinance.capture.unreadable,
      );
      field.current?.focus();
      return;
    }
    const categoryId = guessCategory(r.payee, {
      rules: await loadRules(),
      txs: data.txs,
      categoryIds: new Set(data.categories.filter((c) => c.kind === 'expense').map((c) => c.id)),
    });
    const created = await recordExpense({
      accounts: data.accounts,
      currency,
      amountMinor: r.amountMinor,
      payee: r.payee,
      categoryId,
    });
    if (!created) return;
    await deleteMeta(CARD_DRAFT_KEY);
    setDone({ ...created, text });
    setText('');
    setError('');
    await confirmed(created);
  }

  // One booking per submit: a double click on "Erfassen" or Enter + click never books twice (QA 8 F1).
  const submitOnce = useSubmitOnce(submit);

  /** Says the booking in the live region and moves focus into the confirmation row that replaced the field. */
  async function confirmed(created: { amountMinor: number; categoryId?: string }) {
    const amount = hide ? tFinance.sr.hiddenAmount : money(created.amountMinor);
    const free = await freeTodayText();
    const cat = categoryName(created.categoryId);
    announce(
      cat ? tFinance.capture.srDone(amount, cat, free) : tFinance.capture.srDoneBare(amount, free),
    );
    // The row is replaced: focus goes to its first control (A11Y §3), never to <body>.
    setTimeout(() => row.current?.querySelector<HTMLElement>('button')?.focus(), 0);
  }

  // A booking from "Geht das?" ("Ausgeben und buchen"): the card shows it as its own confirmation (A11Y §4).
  const confirmedRef = useRef(confirmed);
  useEffect(() => {
    confirmedRef.current = confirmed;
  });
  useEffect(() => {
    const takeHanded = () => {
      const h = useCardConfirmation.getState().take();
      if (!h) return;
      setDone(h);
      setText('');
      setError('');
      void confirmedRef.current(h);
    };
    void Promise.resolve().then(takeHanded);
    return useCardConfirmation.subscribe((st) => {
      if (st.pending) takeHanded();
    });
  }, []);

  async function undo() {
    if (!done) return;
    if (done.undoId === undefined || !(await undoEntry(done.undoId))) return;
    const back = done.text;
    setDone(null);
    setText(back);
    announce(tFinance.capture.srUndone(await freeTodayText()));
    setTimeout(() => field.current?.focus(), 0);
  }

  async function pick(categoryId: string) {
    if (!done) return;
    await transactionRepo.update(done.id, { categoryId });
    setDone({ ...done, categoryId });
    announce(tFinance.capture.srCategory(categoryName(categoryId) ?? ''));
    setTimeout(() => row.current?.querySelector<HTMLElement>('[data-action="change"]')?.focus(), 0);
  }

  if (done) {
    const cat = categoryName(done.categoryId);
    const chips = cat ? [] : topCategories(data.txs, data.categories, today(), 3);
    return (
      <div
        ref={row}
        className={styles.done}
        data-testid="capture-done"
        onPointerEnter={() => (hold.current = true)}
        onPointerLeave={() => (hold.current = false)}
        onFocus={() => (hold.current = true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) hold.current = false;
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') endConfirm();
        }}
      >
        <p className={styles.doneText}>
          <Icon name="check" size={16} />
          <span>
            {hide ? (
              <>
                {tFinance.capture.doneHidden(cat)}{' '}
                <span className="sr-only">{tFinance.sr.hiddenAmount}</span>
              </>
            ) : (
              sentence(
                cat ? tFinance.capture.done(slot(0), cat) : tFinance.capture.doneBare(slot(0)),
                [money(done.amountMinor)],
                false,
              )
            )}
          </span>
        </p>
        <span className={styles.doneActs}>
          {cat ? (
            <Button size="sm" variant="ghost" data-action="change" onClick={() => onEdit(done.id)}>
              {tFinance.capture.change}
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" onClick={() => void undo()} data-testid="capture-undo">
            {t.ui.undo}
          </Button>
        </span>
        {chips.length > 0 ? (
          <div className={styles.doneChips}>
            <Chips label={tFinance.capture.chips}>
              {chips.map((c) => (
                <Chip key={c.id} label={c.name} onClick={() => void pick(c.id)} />
              ))}
            </Chips>
          </div>
        ) : null}
      </div>
    );
  }

  const fieldEl = (
    <TextField
      ref={field}
      label={tFinance.capture.placeholder}
      labelHidden
      inputMode={phone ? 'decimal' : 'text'}
      placeholder={phone ? tFinance.capture.placeholderPhone : tFinance.capture.placeholderText}
      suffix="€"
      value={text}
      autoComplete="off"
      onChange={(e) => {
        setText(e.target.value);
        setError('');
      }}
      onFocus={() => setDraftShown(true)}
      onKeyDown={(e) => {
        // Enter sends even while "Erfassen" is disabled, so an unreadable entry gets its sentence (A11Y §3).
        if (e.key === 'Enter' && !parsed.ok && text.trim()) {
          e.preventDefault();
          void submitOnce();
        }
      }}
      error={error}
      data-testid="capture-field"
    />
  );
  return (
    <form className={styles.capture} onSubmit={(e) => void submitOnce(e)} noValidate>
      <div className={styles.captureField}>
        {/* A kept draft stays covered while values are hidden, until the field is focused (A11Y §3). The wrapper follows
            the setting and stays while the view is revealed: the reveal's owner keeps "Wieder ausblenden", and focusing the
            revealed draft never swaps the input (its focus and the reveal would be lost). */}
        {hideSetting && text && (!draftShown || !hide) ? (
          <SensitiveValue>{fieldEl}</SensitiveValue>
        ) : (
          fieldEl
        )}
      </div>
      <span className={styles.captureActs}>
        <Button
          type="submit"
          variant={submitVariant}
          disabled={!parsed.ok}
          data-testid="capture-submit"
        >
          {tFinance.capture.submit}
        </Button>
        {extra}
      </span>
    </form>
  );
}
