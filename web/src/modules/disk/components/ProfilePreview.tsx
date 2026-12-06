import { useId, useState } from 'react';
import type { CareTool } from '@/core/platform/optimize';
import { Button, Checkbox, Dialog, Icon } from '@/ui';
import type { PlayState, ProfilePlan } from '../logic/optimize';
import styles from './Profiles.module.css';
import { tDisk } from '@/strings.disk';

/** A state as plain text: `jetzt: laut Windows an`; "Nemo kann das nicht nachsehen" stands alone. */
export function stateText(state: PlayState, inline: boolean): string {
  const s = tDisk.opt.state;
  if (state.kind === 'cannotCheck') return s.cannotCheck;
  if (state.kind === 'hz') return s.hz(state.nowHz, state.maxHz);
  const word =
    state.value === 'on'
      ? inline
        ? s.onInline
        : s.on
      : state.value === 'off'
        ? inline
          ? s.offInline
          : s.off
        : state.value === 'managed'
          ? s.managed
          : state.value === 'unknown'
            ? s.unknown
            : s.cannotCheck;
  if (state.value === 'notChecked') return word;
  return inline ? s.jumpNow(state.value === 'unknown' ? word.toLowerCase() : word) : word;
}

/**
 * The preview of a profile (CONCEPT §4, A11Y "Preview"): what Nemo changes (deselectable), what
 * the person does in Windows (numbered, each with "Öffnen" and its state) and what already fits.
 * The shared `Dialog` is a bottom sheet on phones; the focus starts on the title.
 */
export function ProfilePreview({
  plan,
  name,
  busy,
  onOpenTool,
  onApply,
  onClose,
}: {
  plan: ProfilePlan;
  name: string;
  busy: boolean;
  onOpenTool: (tool: CareTool) => void;
  /** `true`: apply the plan change; `false`: nothing to change ("Fertig"). */
  onApply: (withPlan: boolean) => void;
  onClose: () => void;
}) {
  const o = tDisk.opt;
  const v = o.preview;
  const id = useId();
  const [planOn, setPlanOn] = useState(true);
  const n = plan.change && planOn ? 1 : 0;
  const lead = `${id}-lead`;
  return (
    <Dialog
      open
      onClose={onClose}
      title={v.title(name)}
      describedBy={lead}
      focusTitle
      footer={
        n > 0 ? (
          <>
            <Button onClick={onClose}>{v.cancel}</Button>
            <Button variant="primary" disabled={busy} onClick={() => onApply(true)}>
              {v.apply(n)}
            </Button>
          </>
        ) : (
          <Button variant="primary" onClick={() => onApply(false)}>
            {v.done}
          </Button>
        )
      }
    >
      <p id={lead} className={styles.muted}>
        {v.lead}
      </p>
      {plan.change || plan.noHighPlan || plan.planUnread ? (
        <fieldset className={styles.group}>
          <legend className={styles.legend}>{v.nemo}</legend>
          {plan.planUnread ? (
            <p className={styles.note}>{v.planUnknown}</p>
          ) : plan.change ? (
            <>
              <div className={styles.checkRow}>
                <Checkbox
                  label={tDisk.tweaks.title.powerPlan ?? ''}
                  description={v.fromTo(plan.change.fromLabel, plan.change.toLabel)}
                  checked={planOn}
                  onChange={(e) => setPlanOn(e.currentTarget.checked)}
                />
              </div>
              <p className={styles.note}>{o.power.allAccounts}</p>
            </>
          ) : (
            <div className={styles.stepRow}>
              <Icon name="info" size={20} />
              <span className={styles.stepText}>{v.noHighPlan}</span>
              <Button
                size="sm"
                aria-label={v.openLabel(v.noHighPlan)}
                onClick={() => onOpenTool('powerSettings')}
              >
                {v.open}
                <Icon name="external" size={16} />
              </Button>
            </div>
          )}
        </fieldset>
      ) : null}
      {plan.steps.length > 0 ? (
        <fieldset className={styles.group}>
          <legend className={styles.legend}>{v.windows}</legend>
          {/* Said once for the list; a step shows its own state only when Nemo read it. */}
          {plan.steps.some((s) => s.state.kind === 'cannotCheck') ? (
            <p className={styles.note}>{o.state.cannotCheckGroup}</p>
          ) : null}
          <ol className={styles.steps}>
            {plan.steps.map((s) => {
              const text = v.step[s.id] ?? s.id;
              return (
                <li key={s.id} className={styles.stepRow}>
                  <span className={styles.stepText}>
                    <span className={styles.stepTitle}>{text}</span>
                    {s.state.kind === 'cannotCheck' ? null : (
                      <span className={styles.muted}>{stateText(s.state, true)}</span>
                    )}
                  </span>
                  <Button
                    size="sm"
                    aria-label={v.openLabel(text)}
                    onClick={() => onOpenTool(s.tool)}
                  >
                    {v.open}
                    <Icon name="external" size={16} />
                  </Button>
                </li>
              );
            })}
          </ol>
        </fieldset>
      ) : null}
      {plan.fine.length > 0 ? (
        <fieldset className={styles.group}>
          <legend className={styles.legend}>{v.fine}</legend>
          <ul className={styles.fineList}>
            {plan.fine.map((f) => (
              <li key={f} className={styles.fine}>
                <Icon name="check" size={20} />
                <span>{v.fineItem[f]}</span>
              </li>
            ))}
          </ul>
        </fieldset>
      ) : null}
      {plan.change ? <p className={styles.note}>{v.after}</p> : null}
    </Dialog>
  );
}
