import { changedFields } from '@/core/db/patch';
import { useState } from 'react';
import type { Stored } from '@/core/db/types';
import { formatMoneyInput, parseMoney } from '@/core/money';
import { t } from '@/strings';
import { formatMoney } from '@/core/money';
import { getPlatform } from '@/core/platform';
import { formatDay } from '@/core/time/dates';
import {
  Button,
  DayField,
  Dialog,
  type DotState,
  Form,
  FormActions,
  Icon,
  IconButton,
  type MetaChip,
  MetaChips,
  SelectField,
  Split,
  StepDots,
  TextArea,
  TextField,
} from '@/ui';
import { safeHttpUrl } from '@/core/net/safeUrl';
import { giftRepo } from '../repo';
import { GIFT_STATUSES, type Gift, type GiftStatus } from '../schema';
import { changeWithUndo, deleteWithUndo } from '@/core/undo/withToast';
import { tPeople } from '@/strings.people';
import styles from './GiftEditor.module.css';

export type GiftTarget = Stored<Gift> | { draft: true } | null;

/** The step after a gift's status on its track Idee → Gekauft → Verschenkt; none once given. */
export const NEXT_STEP: Record<GiftStatus, GiftStatus | undefined> = {
  idea: 'bought',
  bought: 'given',
  given: undefined,
};

/** The three steps of the track as dots: every step up to the gift's status is done. */
export function giftSteps(status: GiftStatus): DotState[] {
  const reached = GIFT_STATUSES.indexOf(status);
  return GIFT_STATUSES.map((_, i) => (i <= reached ? 'done' : 'open'));
}

/** One tap moves a gift one step on (idea → bought → given), undoable. */
export function stepGift(id: string, to: GiftStatus) {
  void changeWithUndo(
    () => giftRepo.update(id, { status: to }),
    to === 'given' ? tPeople.giftGiven : tPeople.giftBought,
  );
}

/**
 * A gift as a small card (CONCEPT ui-ideas-2026-12, Personen; P5, P6): the idea's name opens the editor, at most two
 * chips (occasion or day, price), the track Idee → Gekauft → Verschenkt as step dots with the state in words, and the
 * one next step as the card's verb. The card's whole surface is the name's hit area; the foot lies above it.
 */
export function GiftCard({
  gift: g,
  onEdit,
  occasion = true,
}: {
  gift: Stored<Gift>;
  onEdit: () => void;
  /** The occasion as the first chip (off where the cards are grouped by it). */
  occasion?: boolean;
}) {
  const next = NEXT_STEP[g.status];
  const chips: MetaChip[] = [];
  // Two chips at most (P5): the occasion with its day, and the price.
  const day = g.date ? formatDay(g.date, 'd. MMM') : undefined;
  const what = occasion ? g.occasion : undefined;
  if (what || day) chips.push({ icon: 'calendar', label: [what, day].filter(Boolean).join(' · ') });
  if (g.priceCents !== undefined) chips.push({ icon: 'wallet', label: formatMoney(g.priceCents) });
  return (
    <li className={styles.card} data-status={g.status}>
      <button type="button" className={styles.title} onClick={onEdit}>
        <span className={styles.name}>{g.title}</span>
      </button>
      {chips.length > 0 ? (
        <span className={styles.meta}>
          <MetaChips items={chips} />
        </span>
      ) : null}
      <span className={styles.track}>
        <StepDots steps={giftSteps(g.status)} name={g.title} />
        <span className={styles.word}>{tPeople.gift.statuses[g.status]}</span>
      </span>
      {next || g.url ? (
        <span className={styles.foot}>
          {next ? (
            <Button
              size="sm"
              aria-label={tPeople.giftStepAria(g.title, next)}
              onClick={() => stepGift(g.id, next)}
            >
              {tPeople.gift.statuses[next]}
            </Button>
          ) : (
            <span />
          )}
          {g.url ? (
            <IconButton
              label={`${tPeople.gift.openLink}: ${g.title}`}
              onClick={() => void getPlatform().app.openUrl(g.url!)}
            >
              <Icon name="external" size={16} />
            </IconButton>
          ) : null}
        </span>
      ) : null}
    </li>
  );
}

export function GiftEditor({
  target,
  personId,
  onClose,
}: {
  target: GiftTarget;
  personId: string;
  onClose: () => void;
}) {
  const existing = target && 'id' in target ? target : null;
  return (
    <Dialog
      askAfterTyping
      open={target !== null}
      onClose={onClose}
      title={existing ? tPeople.editGift : tPeople.addGift}
    >
      {target ? (
        <Fields
          key={existing?.id ?? 'new'}
          existing={existing}
          personId={personId}
          onClose={onClose}
        />
      ) : null}
    </Dialog>
  );
}

function Fields({
  existing,
  personId,
  onClose,
}: {
  existing: Stored<Gift> | null;
  personId: string;
  onClose: () => void;
}) {
  // The record as the editor opened it: only fields that differ from it are saved (QA X01).
  const [opened] = useState(existing);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [occasion, setOccasion] = useState(existing?.occasion ?? '');
  const [date, setDate] = useState(existing?.date ?? '');
  const [price, setPrice] = useState(
    existing?.priceCents === undefined ? '' : formatMoneyInput(existing.priceCents),
  );
  const [url, setUrl] = useState(existing?.url ?? '');
  const [status, setStatus] = useState<GiftStatus>(existing?.status ?? 'idea');
  const [note, setNote] = useState(existing?.note ?? '');
  const [errors, setErrors] = useState<{ title?: string; price?: string }>({});

  async function save() {
    const cents = price.trim() === '' ? null : parseMoney(price);
    const next = {
      title: title.trim() ? undefined : t.form.required,
      price: cents === undefined ? tPeople.gift.badPrice(formatMoneyInput(1990)) : undefined,
    };
    setErrors(next);
    if (next.title || next.price || cents === undefined) return;
    const data = {
      title: title.trim(),
      personId,
      occasion: occasion.trim() || undefined,
      date: date || undefined,
      priceCents: cents ?? undefined,
      url: safeHttpUrl(url, { guessScheme: true }),
      status,
      note: note.trim() || undefined,
    };
    if (existing) await giftRepo.update(existing.id, changedFields(opened ?? existing, data));
    else await giftRepo.create(data);
    onClose();
  }

  return (
    <Form onSubmit={save}>
      <TextField
        label={tPeople.gift.what}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        error={errors.title}
        data-autofocus
      />
      <Split>
        <TextField
          label={tPeople.gift.occasion}
          value={occasion}
          onChange={(e) => setOccasion(e.target.value)}
        />
        <DayField label={tPeople.gift.date} value={date} onChange={setDate} />
      </Split>
      <Split>
        <TextField
          label={tPeople.gift.price}
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          error={errors.price}
          inputMode="decimal"
        />
        <SelectField
          label={tPeople.gift.status}
          value={status}
          onChange={(e) => setStatus(e.target.value as GiftStatus)}
        >
          {GIFT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {tPeople.gift.statuses[s]}
            </option>
          ))}
        </SelectField>
      </Split>
      <TextField
        label={tPeople.gift.url}
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        inputMode="url"
        autoComplete="off"
        spellCheck={false}
      />
      <TextArea label={tPeople.gift.note} value={note} onChange={(e) => setNote(e.target.value)} />
      <FormActions
        start={
          existing ? (
            <Button
              variant="danger"
              onClick={async () => {
                await deleteWithUndo(() => giftRepo.remove(existing.id));
                onClose();
              }}
            >
              {t.actions.delete}
            </Button>
          ) : undefined
        }
      >
        <Button onClick={onClose}>{t.actions.cancel}</Button>
        <Button type="submit" variant="primary">
          {existing ? t.actions.save : tPeople.addGift}
        </Button>
      </FormActions>
    </Form>
  );
}
