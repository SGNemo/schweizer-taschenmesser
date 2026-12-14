import { useState } from 'react';
import { Button, Dialog, Segmented } from '@/ui';
import {
  ENERGY_LEVELS,
  MEDS_ANSWERS,
  storeCheckIn,
  type CheckIn,
  type Energy,
  type Meds,
} from '../checkIn';
import styles from '../routes/planner.module.css';
import { tPlanner } from '@/strings.planner';

/**
 * The one tip of the day (FOCUS-WORDING: calm, no guilt, one sentence): a medication not yet taken comes first, then
 * the energy. `undefined` without an answer.
 */
export function tipOf(c: Pick<CheckIn, 'energy' | 'meds'>): string | undefined {
  if (c.meds === 'later') return tPlanner.checkIn.tip.medsLater;
  if (c.energy === 'low') return tPlanner.checkIn.tip.low;
  if (c.energy === 'mid') return tPlanner.checkIn.tip.mid;
  if (c.energy === 'high') return tPlanner.checkIn.tip.high;
  return undefined;
}

/**
 * „Wie geht es dir heute?“ (the daily check-in): „Medikament genommen?“ (only with its switch) and „Energie heute“,
 * then one tip. Opened only by the person (the room's line), never by itself; nothing is stored before „Fertig“, and
 * „Fertig“ without an answer stores nothing either. `initial` = today's answer when it is changed („Ändern“).
 */
export function CheckInDialog({
  day,
  askMeds,
  initial,
  onClose,
}: {
  day: string;
  askMeds: boolean;
  initial?: Pick<CheckIn, 'energy' | 'meds'>;
  onClose: () => void;
}) {
  const [meds, setMeds] = useState<Meds | ''>(initial?.meds ?? '');
  const [energy, setEnergy] = useState<Energy | ''>(initial?.energy ?? '');
  const [tip, setTip] = useState<string>();
  const t = tPlanner.checkIn;
  const save = () => {
    const answer: CheckIn = {
      date: day,
      ...(energy ? { energy } : {}),
      ...(askMeds && meds ? { meds } : {}),
    };
    const next = tipOf(answer);
    if (!next) return onClose();
    void storeCheckIn(answer).then(() => setTip(next));
  };
  if (tip)
    return (
      <Dialog
        open
        onClose={onClose}
        title={t.tipTitle}
        footer={
          <Button variant="primary" onClick={onClose} data-autofocus>
            {t.close}
          </Button>
        }
      >
        <p data-testid="check-in-tip">{tip}</p>
      </Dialog>
    );
  return (
    <Dialog
      open
      onClose={onClose}
      title={t.title}
      footer={
        <Button variant="primary" onClick={save} data-autofocus data-testid="check-in-save">
          {t.save}
        </Button>
      }
    >
      {askMeds ? (
        <>
          <p className={styles.capacity}>{t.meds}</p>
          <Segmented
            label={t.meds}
            value={meds}
            options={MEDS_ANSWERS.map((id) => ({
              value: id,
              label: t.medsOptions[id],
              testId: `check-in-meds-${id}`,
            }))}
            onChange={setMeds}
          />
        </>
      ) : null}
      <p className={styles.capacity}>{t.energy}</p>
      <Segmented
        label={t.energy}
        value={energy}
        options={ENERGY_LEVELS.map((id) => ({
          value: id,
          label: t.energyOptions[id],
          testId: `check-in-energy-${id}`,
        }))}
        onChange={setEnergy}
      />
      <p className={styles.capacity}>{t.private}</p>
    </Dialog>
  );
}
