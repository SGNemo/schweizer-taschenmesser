import { changedFields } from '@/core/db/patch';
import { useState } from 'react';
import type { Stored } from '@/core/db/types';
import { t } from '@/strings';
import {
  AdvancedFields,
  Button,
  DayField,
  Dialog,
  Form,
  FormActions,
  SelectField,
  Split,
  TextArea,
  TextField,
} from '@/ui';
import { isEan, parseCount } from '../logic';
import { itemRepo } from '../repo';
import { PLACES, type PantryItem, type Place } from '../schema';
import { deleteWithUndo } from '@/core/undo/withToast';
import { tPantry } from '@/strings.pantry';

export type ItemTarget = Stored<PantryItem> | { draft: true; ean?: string } | null;

export function ItemEditor({ target, onClose }: { target: ItemTarget; onClose: () => void }) {
  const existing = target && 'id' in target ? target : null;
  return (
    <Dialog
      askAfterTyping
      open={target !== null}
      onClose={onClose}
      title={existing ? tPantry.edit : tPantry.add}
    >
      {target ? (
        <Fields
          key={existing?.id ?? 'new'}
          existing={existing}
          prefillEan={'draft' in target ? target.ean : undefined}
          onClose={onClose}
        />
      ) : null}
    </Dialog>
  );
}

function Fields({
  existing,
  prefillEan,
  onClose,
}: {
  existing: Stored<PantryItem> | null;
  prefillEan?: string;
  onClose: () => void;
}) {
  // The record as the editor opened it: only fields that differ from it are saved (QA X01).
  const [opened] = useState(existing);
  const [name, setName] = useState(existing?.name ?? '');
  const [place, setPlace] = useState<Place>(existing?.place ?? 'pantry');
  const [count, setCount] = useState(String(existing?.count ?? 1));
  const [ean, setEan] = useState(existing?.ean ?? prefillEan ?? '');
  const [unit, setUnit] = useState(existing?.unit ?? '');
  const [minCount, setMinCount] = useState(
    existing?.minCount === undefined ? '' : String(existing.minCount),
  );
  const [expires, setExpires] = useState(existing?.expires ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [errors, setErrors] = useState<{
    name?: string;
    count?: string;
    minCount?: string;
    ean?: string;
  }>({});

  async function save() {
    if (ean.trim() && !isEan(ean.trim())) return setErrors({ ean: tPantry.scan.badCode });
    const c = parseCount(count);
    const m = minCount.trim() === '' ? null : parseCount(minCount);
    const next = {
      name: name.trim() ? undefined : t.form.required,
      count: c === undefined ? tPantry.badCount : undefined,
      minCount: m === undefined ? tPantry.badCount : undefined,
    };
    setErrors(next);
    if (next.name || next.count || next.minCount || c === undefined || m === undefined) return;
    const data = {
      name: name.trim(),
      place,
      count: c,
      unit: unit.trim() || undefined,
      ean: ean.trim() || undefined,
      minCount: m ?? undefined,
      expires: expires || undefined,
      note: note.trim() || undefined,
    };
    if (existing) await itemRepo.update(existing.id, changedFields(opened ?? existing, data));
    else await itemRepo.create(data);
    onClose();
  }

  return (
    <Form onSubmit={save}>
      <TextField
        label={tPantry.name}
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={errors.name}
        data-autofocus
      />
      <SelectField
        label={tPantry.place}
        value={place}
        onChange={(e) => setPlace(e.target.value as Place)}
      >
        {PLACES.map((p) => (
          <option key={p} value={p}>
            {tPantry.places[p]}
          </option>
        ))}
      </SelectField>
      <Split>
        <TextField
          label={tPantry.count}
          value={count}
          onChange={(e) => setCount(e.target.value)}
          error={errors.count}
          inputMode="numeric"
        />
        <TextField
          label={tPantry.unit}
          hint={tPantry.unitHint}
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
          maxLength={12}
        />
      </Split>
      <DayField label={tPantry.expires} value={expires} onChange={setExpires} />
      <AdvancedFields moduleId="pantry" hasData={!!minCount || !!note || !!ean}>
        <TextField
          label={tPantry.minCount}
          hint={tPantry.minCountHint}
          value={minCount}
          onChange={(e) => setMinCount(e.target.value)}
          error={errors.minCount}
          inputMode="numeric"
        />
        <TextField
          label={tPantry.ean}
          value={ean}
          onChange={(e) => setEan(e.target.value)}
          error={errors.ean}
          inputMode="numeric"
        />
        <TextArea label={t.form.note} value={note} onChange={(e) => setNote(e.target.value)} />
      </AdvancedFields>
      <FormActions
        start={
          existing ? (
            <Button
              variant="danger"
              onClick={async () => {
                await deleteWithUndo(() => itemRepo.remove(existing.id));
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
          {existing ? t.actions.save : tPantry.add}
        </Button>
      </FormActions>
    </Form>
  );
}
