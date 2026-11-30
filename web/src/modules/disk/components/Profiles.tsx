import { useId, useRef, useState } from 'react';
import { formatTimestamp } from '@/core/i18n/format';
import type { CareEntry, CareTool, TweakState } from '@/core/platform/optimize';
import { t } from '@/strings';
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

/** The name of a profile (read at render time). */
export const profileName = (id: ProfileId): string => t.disk.opt.profile[id].name;

/** The card's description: "Spielen" names only the Windows steps this build has. */
function description(plan: ProfilePlan): string {
  const p = t.disk.opt.profile;
  if (plan.id === 'battery') return p.battery.desc;
  const names = (['capture', 'dnd', 'windowed'] as const)
    .filter((id) => plan.steps.some((s) => s.id === id))
    .map((id) => p.play.step[id] ?? id);
  return p.play.desc(names.join(', '));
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
  const p = t.disk.opt.profile;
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
  const p = t.disk.opt.profile;
  const id = useId();
  const [open, setOpen] = useState(false);
  const previewButton = useRef<HTMLButtonElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const name = profileName(plan.id);
  const changes = plan.change ? 1 : 0;
  const close = () => {
    setOpen(false);
    // The focus goes back to "Vorschau" (A11Y), also when the native dialog would not.
    requestAnimationFrame(() => previewButton.current?.focus());
  };
  const apply = (withPlan: boolean) => {
    setOpen(false);
    if (withPlan && plan.change && tweak)
      actions.applyProfile(tweak, plan.change.to, plan.id, name, {
        settle: () => (undoButton.current ?? previewButton.current)?.focus(),
      });
    else requestAnimationFrame(() => previewButton.current?.focus());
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
      <p className={styles.desc}>{description(plan)}</p>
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
            ref={undoButton}
            size="sm"
            variant="ghost"
            onClick={() =>
              actions.undoProfile(last.id, {
                settle: () => previewButton.current?.focus(),
              })
            }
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
