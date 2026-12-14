import { changedFields } from '@/core/db/patch';
import { useState } from 'react';
import type { Stored } from '@/core/db/types';
import { deleteWithUndo } from '@/core/undo/withToast';
import { t } from '@/strings';
import { Button, Dialog, Form, FormActions, SelectField, Switch, TextArea, TextField } from '@/ui';
import { parseCoordinates, roundCoord } from '../logic';
import { placeRepo } from '../repo';
import { PLACE_CATEGORIES, type Place, type PlaceCategory } from '../schema';
import { tMaps } from '@/strings.maps';

export type PlaceTarget =
  Stored<Place> | { draft: true; name?: string; lat: number; lon: number; address?: string } | null;

export function PlaceEditor({ target, onClose }: { target: PlaceTarget; onClose: () => void }) {
  const existing = target && 'id' in target ? target : null;
  return (
    <Dialog
      askAfterTyping
      open={target !== null}
      onClose={onClose}
      title={existing ? tMaps.place.titleEdit : tMaps.place.titleAdd}
    >
      {target ? <Fields key={existing?.id ?? 'new'} target={target} onClose={onClose} /> : null}
    </Dialog>
  );
}

const show = (lat: number, lon: number): string => `${roundCoord(lat)}, ${roundCoord(lon)}`;

function Fields({ target, onClose }: { target: NonNullable<PlaceTarget>; onClose: () => void }) {
  const existing = 'id' in target ? target : null;
  const draft = existing
    ? undefined
    : (target as { name?: string; lat: number; lon: number; address?: string });
  const start = existing ?? draft!;
  // The record as the editor opened it: only fields that differ from it are saved (QA X01).
  const [opened] = useState(existing);
  const [name, setName] = useState(existing?.name ?? draft?.name ?? '');
  const [address, setAddress] = useState(existing?.address ?? draft?.address ?? '');
  const [coords, setCoords] = useState(show(start.lat, start.lon));
  const [category, setCategory] = useState<PlaceCategory>(existing?.category ?? 'other');
  const [note, setNote] = useState(existing?.note ?? '');
  const [pinned, setPinned] = useState(existing?.pinned ?? false);
  const [error, setError] = useState('');

  async function save() {
    const point = parseCoordinates(coords);
    if (!point) return setError(tMaps.place.coordsInvalid);
    const data = {
      name: name.trim(),
      lat: roundCoord(point.lat),
      lon: roundCoord(point.lon),
      address: address.trim() || undefined,
      note: note.trim() || undefined,
      category,
      pinned,
    };
    if (existing) await placeRepo.update(existing.id, changedFields(opened ?? existing, data));
    else await placeRepo.create(data);
    onClose();
  }

  return (
    <Form onSubmit={save}>
      <TextField
        label={tMaps.place.name}
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
        data-autofocus
      />
      <TextField
        label={tMaps.place.address}
        value={address}
        onChange={(e) => setAddress(e.target.value)}
        autoComplete="off"
      />
      <SelectField
        label={tMaps.place.category}
        value={category}
        onChange={(e) => setCategory(e.target.value as PlaceCategory)}
      >
        {PLACE_CATEGORIES.map((c) => (
          <option key={c} value={c}>
            {tMaps.categories[c]}
          </option>
        ))}
      </SelectField>
      <TextField
        label={tMaps.place.coords}
        hint={tMaps.place.coordsHint}
        value={coords}
        onChange={(e) => {
          setCoords(e.target.value);
          setError('');
        }}
        error={error}
        inputMode="decimal"
        autoComplete="off"
      />
      <TextArea label={tMaps.place.note} value={note} onChange={(e) => setNote(e.target.value)} />
      <Switch label={tMaps.place.pinned} checked={pinned} onChange={() => setPinned(!pinned)} />
      <FormActions
        start={
          existing ? (
            <Button
              variant="danger"
              onClick={async () => {
                await deleteWithUndo(() => placeRepo.remove(existing.id));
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
          {existing ? t.actions.save : tMaps.place.titleAdd}
        </Button>
      </FormActions>
    </Form>
  );
}
