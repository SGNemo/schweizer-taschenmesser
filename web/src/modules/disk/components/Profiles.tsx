import { useId, useRef, useState } from 'react';
import { formatTimestamp } from '@/core/i18n/format';
import type { CareEntry, CareTool, TweakState } from '@/core/platform/optimize';
import { Button, Card, Icon } from '@/ui';
import {
  lastProfileEntry,
  profilePlan,
  profilesShown,
  type ProfileId,
  type ProfileInput,
  type ProfilePlan,
} from '../logic/optimize';
import { ProfilePreview } from './ProfilePreview';
import type { TweakActions } from './useTweakActions';
import styles from './Profiles.module.css';
import tabStyles from './OptimizeTab.module.css';
import { tDisk } from '@/strings.disk';

/** The name of a profile (read at render time). */
export const profileName = (id: ProfileId): string => tDisk.opt.profile[id].name;

/** Short step names in the order the card lists them. */
const CARD_STEPS = {
  play: ['capture', 'dnd', 'windowed', 'gameMode'],
  battery: ['background', 'capture'],
} as const;

/**
 * The card's description: the plan clause only when the profile changes the plan here, then the
 * Windows steps that are left on this build. `null` when there is nothing to describe – in the
 * true all-set case the count line says "Alles schon so." once.
 */
export function description(plan: ProfilePlan): string | null {
  const texts = tDisk.opt.profile[plan.id];
  const names = CARD_STEPS[plan.id]
    .filter((id) => plan.steps.some((s) => s.id === id))
    .map((id) => texts.step[id] ?? id)
    .join(', ');
  if (plan.change) return names ? texts.desc(names) : texts.descPlan;
  return names ? texts.descSteps(names) : null;
}

/**
 * Section "Profile" (CONCEPT §4, package 2): the card "Spielen" (and "Akku" on a laptop with a
 * listed power-saver plan). "Vorschau" shows what would change first; applying makes one journal
 * entry (the power plan, noted with the profile), which "Profil zurücknehmen" takes back. Nothing
 * switches by itself.
 */
export function Profiles({
  input,
  history,
  actions,
  onOpenTool,
}: {
  input: ProfileInput;
  history: CareEntry[] | null;
  actions: TweakActions;
  onOpenTool: (tool: CareTool) => void;
}) {
  const p = tDisk.opt.profile;
  const id = useId();
  const title = `${id}-title`;
  return (
    <section className={tabStyles.section} aria-labelledby={title}>
      <div className={tabStyles.head}>
        <div className={tabStyles.headText}>
          <span className={tabStyles.eyebrow}>{p.eyebrow}</span>
          <h2 id={title} className={tabStyles.title}>
            {p.title}
          </h2>
        </div>
      </div>
      <p className={tabStyles.note}>{p.note}</p>
      <div className={styles.cards}>
        {profilesShown(input).map((pid) => (
          <ProfileCard
            key={pid}
            plan={profilePlan(pid, input)}
            tweak={input.plan}
            last={lastProfileEntry(history, pid)}
            actions={actions}
            onOpenTool={onOpenTool}
          />
        ))}
      </div>
    </section>
  );
}

function ProfileCard({
  plan,
  tweak,
  last,
  actions,
  onOpenTool,
}: {
  plan: ProfilePlan;
  tweak: TweakState | null;
  last: CareEntry | null;
  actions: TweakActions;
  onOpenTool: (tool: CareTool) => void;
}) {
  const p = tDisk.opt.profile;
  const id = useId();
  const [open, setOpen] = useState(false);
  const previewButton = useRef<HTMLButtonElement>(null);
  const name = profileName(plan.id);
  const changes = plan.change ? 1 : 0;
  const focusPreview = () => requestAnimationFrame(() => previewButton.current?.focus());
  const close = () => {
    setOpen(false);
    // The focus goes back to "Vorschau" (A11Y), also when the native dialog would not.
    focusPreview();
  };
  const apply = (withPlan: boolean) => {
    setOpen(false);
    // Afterwards the focus is on "Vorschau" (it stays in the card whatever the read brings).
    if (withPlan && plan.change && tweak)
      actions.change(tweak, plan.change.to, { settle: focusPreview }, plan.id);
    else focusPreview();
  };
  return (
    <Card as="article" className={styles.card} aria-labelledby={`${id}-name`}>
      <div className={styles.cardHead}>
        <span className={styles.plate} aria-hidden="true">
          <Icon name={plan.id === 'play' ? 'gauge' : 'battery'} size={20} />
        </span>
        <h3 id={`${id}-name`} className={styles.name}>
          {name}
        </h3>
      </div>
      {description(plan) ? <p className={styles.desc}>{description(plan)}</p> : null}
      <div className={styles.foot}>
        <span className={styles.meta}>{p.counts(changes, plan.steps.length)}</span>
        <Button ref={previewButton} size="sm" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          {p.preview}
        </Button>
      </div>
      {last ? (
        <p className={styles.last}>
          <Icon name="check" size={16} />
          <span>{p.lastApplied(formatTimestamp(last.at * 1000))}</span>
          <span aria-hidden="true">·</span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => actions.takeBack(last.id, { settle: focusPreview }, plan.id)}
          >
            {p.undo}
          </Button>
        </p>
      ) : null}
      {open ? (
        <ProfilePreview
          plan={plan}
          name={name}
          busy={actions.busy}
          onOpenTool={onOpenTool}
          onApply={apply}
          onClose={close}
        />
      ) : null}
    </Card>
  );
}
