import { useEffect, useState } from 'react';
import { calmPreset, readFocusAids, writeFocusAids, type FocusAids } from '@/core/setup/focusAids';
import { readSetupState } from '@/core/setup/state';
import type { SetupStepProps } from '@/core/setup/types';
import { t } from '@/strings';
import { patternStyles, Switch } from '@/ui';

const KEYS = ['motion', 'ownReminders', 'noCounts', 'toastStay', 'readAid'] as const;

type Way = 'recommended' | 'custom';

/**
 * "Fokus-Hilfen" (question 4): two ways (QA round 8, E3). „Empfohlen übernehmen“ (preselected while the step is
 * open) takes the calm preset in one sentence; „Einzeln einstellen“ shows five switches, each named for the aid it
 * turns on and explained in one sentence. Reopened after it was done, the step starts at „Einzeln einstellen“ with
 * the current values. Nothing is written until the wizard's primary button; then only what changed.
 */
export default function FocusStep({ registerCommit, setCanContinue, mode }: SetupStepProps) {
  const s = t.setup.steps.focus;
  const [before, setBefore] = useState<FocusAids | null>(null);
  const [draft, setDraft] = useState<FocusAids | null>(null);
  const [way, setWay] = useState<Way>('recommended');

  useEffect(() => {
    let live = true;
    void Promise.all([readFocusAids(), readSetupState()]).then(([current, state]) => {
      if (!live) return;
      setBefore(current);
      const done = state?.doneSteps.includes('core.focus') ?? false;
      setWay(done ? 'custom' : 'recommended');
      setDraft(done ? current : calmPreset(current));
    });
    return () => {
      live = false;
    };
  }, []);

  // "Weiter" waits until the choice is shown: a tap before would record the step without writing.
  useEffect(() => {
    setCanContinue(!!draft);
  }, [setCanContinue, draft]);

  useEffect(() => {
    if (!before || !draft) return;
    registerCommit(() => writeFocusAids(before, draft));
    return () => registerCommit(null);
  }, [registerCommit, before, draft]);

  // Loads in a moment; the wizard keeps "Weiter" off meanwhile. No PageContainer import: it would
  // split a shared chunk onto the start path (bundle budget).
  if (!draft || !before) return null;
  const choose = (next: Way) => {
    setWay(next);
    // The recommendation is always the calm preset; the switches start from it, so "Einzeln" is a fine-tuning.
    if (next === 'recommended') setDraft(calmPreset(before));
  };
  return (
    <>
      <fieldset className={patternStyles.fieldset}>
        <legend className={patternStyles.muted}>{s.ways}</legend>
        {(
          [
            ['recommended', s.recommended, s.recommendedHint],
            ['custom', s.custom, s.customHint],
          ] as const
        ).map(([id, label, hint]) => (
          <label
            key={id}
            style={{
              display: 'flex',
              gap: 'var(--space-2)',
              minHeight: 44,
              alignItems: 'flex-start',
            }}
          >
            <input
              type="radio"
              name="setup-focus-way"
              checked={way === id}
              onChange={() => choose(id)}
              data-testid={`setup-focus-way-${id}`}
            />
            <span>
              <strong>{label}</strong>
              <br />
              <span className={patternStyles.muted}>{hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {way === 'custom' ? (
        <>
          {KEYS.map((key) => (
            <div key={key} data-testid={`setup-focus-${key}`}>
              <Switch
                tone="neutral"
                label={s[key]}
                hint={s[`${key}Hint`]}
                checked={draft[key]}
                onChange={(on) => setDraft({ ...draft, [key]: on })}
              />
            </div>
          ))}
          <p className={patternStyles.muted}>{s.where}</p>
        </>
      ) : null}
      <p className={patternStyles.muted} data-testid="setup-focus-save">
        {s.saveNote} {mode === 'quick' ? s.laterQuick : s.laterFull}
      </p>
    </>
  );
}
