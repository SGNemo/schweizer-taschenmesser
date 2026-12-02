import { useState } from 'react';
import { changeWithUndo } from '@/core/undo/withToast';
import { t } from '@/strings';
import { Button, Dialog, Split, SelectField, TextField } from '@/ui';
import { placeCoords, placeRepo, type StoredPlace } from '../repo';
import { hourOptions } from '../settings';

/**
 * Edits a place: the person's own name ("Mama", "Büro Tokio") and its working hours on its own wall clock (the meeting
 * planner reads them). The zone stays. Keyed by the place, so it starts fresh.
 */
export function RenameDialog({
  place,
  onClose,
}: {
  place: StoredPlace | null;
  onClose: () => void;
}) {
  const [label, setLabel] = useState(place?.label ?? '');
  const [from, setFrom] = useState(place?.workFrom ?? 9);
  const [to, setTo] = useState(place?.workTo ?? 17);
  const value = label.trim();
  const same = from === to;
  const save = () => {
    if (!place || !value || same) return;
    // A city found by its name keeps its weather position under a new name (`placeCoords` looks up by name).
    const at = value !== place.label && place.lat === undefined ? placeCoords(place) : undefined;
    const patch = {
      ...(value !== place.label ? { label: value } : {}),
      ...(at ? { lat: at[0], lon: at[1] } : {}),
      ...(from !== place.workFrom || to !== place.workTo ? { workFrom: from, workTo: to } : {}),
    };
    if (Object.keys(patch).length > 0)
      void changeWithUndo(() => placeRepo.update(place.id, patch), t.clock.renamed);
    onClose();
  };
  return (
    <Dialog
      open={!!place}
      onClose={onClose}
      title={t.clock.rename.title}
      askAfterTyping
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t.actions.cancel}
          </Button>
          <Button variant="primary" onClick={save} disabled={!value || same}>
            {t.actions.save}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <TextField
          label={t.clock.rename.label}
          hint={place ? t.clock.rename.hint(place.zone) : undefined}
          value={label}
          maxLength={60}
          onChange={(e) => setLabel(e.target.value)}
          data-autofocus
          data-testid="clock-rename"
        />
        <Split>
          <SelectField
            label={t.clock.rename.workFrom}
            value={String(from)}
            onChange={(e) => setFrom(Number(e.target.value))}
            data-testid="clock-work-from"
          >
            {hourOptions(0, 23).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </SelectField>
          <SelectField
            label={t.clock.rename.workTo}
            value={String(to)}
            onChange={(e) => setTo(Number(e.target.value))}
            error={same ? t.clock.rename.workSame : undefined}
            hint={same ? undefined : t.clock.rename.workHint}
            data-testid="clock-work-to"
          >
            {hourOptions(1, 24).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </SelectField>
        </Split>
      </form>
    </Dialog>
  );
}
