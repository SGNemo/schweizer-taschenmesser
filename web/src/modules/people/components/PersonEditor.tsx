import { changedFields } from '@/core/db/patch';
import { useState } from 'react';
import type { Stored } from '@/core/db/types';
import { formatMoneyInput, parseMoney } from '@/core/money';
import { pad2 } from '@/core/time/dates';
import { today } from '@/core/time/now';
import { t } from '@/strings';
import {
  AdvancedFields,
  Button,
  Checkbox,
  DayField,
  Dialog,
  Form,
  FormActions,
  TextField,
} from '@/ui';
import { deletePerson, personRepo } from '../repo';
import { personSchema, type Person } from '../schema';
import { deleteWithUndo } from '@/core/undo/withToast';
import { tPeople } from '@/strings.people';

export type PersonTarget = Stored<Person> | { draft: true } | null;

/** A leap year, so 29 February is a valid value while the year is unknown. */
const PLACEHOLDER_YEAR = 2000;

const parseTags = (text: string): string[] => [
  ...new Set(
    text
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean),
  ),
];

export function PersonEditor({
  target,
  onClose,
  onDeleted,
}: {
  target: PersonTarget;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const existing = target && 'id' in target ? target : null;
  return (
    <Dialog
      askAfterTyping
      open={target !== null}
      onClose={onClose}
      title={existing ? tPeople.edit : tPeople.add}
    >
      {target ? (
        <Fields
          key={existing?.id ?? 'new'}
          existing={existing}
          onClose={onClose}
          onDeleted={onDeleted}
        />
      ) : null}
    </Dialog>
  );
}

function Fields({
  existing,
  onClose,
  onDeleted,
}: {
  existing: Stored<Person> | null;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const b = existing?.birthday;
  // The record as the editor opened it: only fields that differ from it are saved (QA X01).
  const [opened] = useState(existing);
  const [name, setName] = useState(existing?.name ?? '');
  const [hasBirthday, setHasBirthday] = useState(existing ? !!b : true);
  const [date, setDate] = useState(
    // A new person starts without a date: today's date would be saved silently as a wrong birthday.
    b ? `${b.year ?? PLACEHOLDER_YEAR}-${pad2(b.month)}-${pad2(b.day)}` : '',
  );
  const [yearUnknown, setYearUnknown] = useState(b ? b.year === undefined : false);
  const [tags, setTags] = useState(existing?.tags.join(', ') ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [phone, setPhone] = useState(existing?.phone ?? '');
  const [email, setEmail] = useState(existing?.email ?? '');
  const [lead, setLead] = useState(
    existing?.remindDaysBefore === undefined ? '' : String(existing.remindDaysBefore),
  );
  const [budget, setBudget] = useState(
    existing?.giftBudgetCents === undefined ? '' : formatMoneyInput(existing.giftBudgetCents),
  );
  const [error, setError] = useState('');
  const [dateError, setDateError] = useState('');
  const [extraError, setExtraError] = useState('');

  async function save() {
    // A text of only spaces passes the field's `required` but not the schema: say so (QA X34).
    if (!name.trim()) return setError(t.form.required);
    const [typedYear, m, d] = date.split('-').map(Number);
    // "15.3.70" reads as the year nearest to today (2070): nobody is born in a coming year.
    const thisYear = Number(today().slice(0, 4));
    const y = typedYear !== undefined && typedYear > thisYear ? typedYear - 100 : typedYear;
    setExtraError('');
    const cents = budget.trim() === '' ? undefined : parseMoney(budget);
    const leadDays = lead.trim() === '' ? undefined : Number(lead);
    if (
      (budget.trim() !== '' && cents === undefined) ||
      (leadDays !== undefined && !Number.isInteger(leadDays))
    )
      return setExtraError(tPeople.invalidExtra);
    const parsed = personSchema.safeParse({
      name: name.trim(),
      birthday: hasBirthday ? { month: m, day: d, year: yearUnknown ? undefined : y } : undefined,
      tags: parseTags(tags),
      note: note.trim() || undefined,
      phone: phone.trim() || undefined,
      email: email.trim() || undefined,
      remindDaysBefore: leadDays,
      giftBudgetCents: cents,
    });
    if (!parsed.success) return setDateError(tPeople.invalidDate);
    if (existing)
      await personRepo.update(existing.id, changedFields(opened ?? existing, parsed.data));
    else await personRepo.create(parsed.data);
    onClose();
  }

  return (
    <Form onSubmit={save}>
      <TextField
        label={tPeople.name}
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          setError('');
        }}
        error={error}
        required
        data-autofocus
      />
      <Checkbox
        label={tPeople.hasBirthday}
        checked={hasBirthday}
        onChange={(e) => setHasBirthday(e.target.checked)}
      />
      {hasBirthday ? (
        <>
          <DayField
            label={tPeople.birthdayDate}
            value={date}
            onChange={(value) => {
              setDate(value);
              setDateError('');
            }}
            error={dateError || undefined}
            // A birth date needs no "vor n Tagen" line under it.
            hint=""
            required
          />
          <Checkbox
            label={tPeople.yearUnknown}
            checked={yearUnknown}
            onChange={(e) => setYearUnknown(e.target.checked)}
          />
        </>
      ) : null}
      <AdvancedFields
        moduleId="people"
        hasData={!!tags || !!note || !!phone || !!email || !!lead || !!budget}
      >
        <TextField
          label={tPeople.phone}
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        <TextField
          label={tPeople.email}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          label={tPeople.remindOwn}
          hint={tPeople.remindOwnHint}
          value={lead}
          onChange={(e) => setLead(e.target.value)}
          inputMode="numeric"
        />
        <TextField
          label={tPeople.budget}
          value={budget}
          onChange={(e) => setBudget(e.target.value)}
          error={extraError}
          inputMode="decimal"
        />
        <TextField label={tPeople.tags} value={tags} onChange={(e) => setTags(e.target.value)} />
        <TextField label={tPeople.note} value={note} onChange={(e) => setNote(e.target.value)} />
      </AdvancedFields>
      <FormActions
        start={
          existing ? (
            <Button
              variant="danger"
              onClick={async () => {
                await deleteWithUndo(() => deletePerson(existing.id));
                onClose();
                onDeleted?.();
              }}
            >
              {t.actions.delete}
            </Button>
          ) : undefined
        }
      >
        <Button onClick={onClose}>{t.actions.cancel}</Button>
        <Button type="submit" variant="primary">
          {existing ? t.actions.save : tPeople.add}
        </Button>
      </FormActions>
    </Form>
  );
}
