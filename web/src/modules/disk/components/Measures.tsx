import { useId } from 'react';
import type { CareTool, StartupItem, TweakState } from '@/core/platform/optimize';
import { t } from '@/strings';
import { Button, Icon } from '@/ui';
import type { PlayRow } from '../logic/optimize';
import { enabledCount, groupStartup } from '../logic/startup';
import { MeasureFacts, MeasureGroup } from './MeasureGroup';
import { PlayGroup } from './PlayGroup';
import { StartupBlock } from './StartupBlock';
import { TweakGroups } from './TweakGroups';
import type { TweakActions } from './useTweakActions';
import styles from './Measures.module.css';
import tabStyles from './OptimizeTab.module.css';

type Fold = [boolean, (open: boolean) => void];

/**
 * Section "Alle Maßnahmen" (CONCEPT §2.4): groups Start (the autostart list behind a closed
 * disclosure), Spielen (Windows' gaming switches, package 2), Energie (the power plan) and Ruhiger
 * und privater (the other settings), each group header a disclosure. "Alle zurücksetzen" in the foot covers the settings only.
 */
export function Measures({
  startup,
  startupFailed,
  onStartupChanged,
  tweaks,
  tweaksFailed,
  onTweaksChanged,
  tweakActions,
  folds,
  autostartOpen,
  onAutostartOpen,
  autostartToggle,
  play,
  onOpenTool,
  onCheckReads,
}: {
  startup: StartupItem[] | null;
  startupFailed: boolean;
  onStartupChanged: () => void;
  tweaks: TweakState[] | null;
  tweaksFailed: boolean;
  onTweaksChanged: () => void;
  tweakActions: TweakActions;
  folds: { start: Fold; spielen: Fold; energie: Fold; ruhiger: Fold };
  autostartOpen: boolean;
  onAutostartOpen: (open: boolean) => void;
  /** Id of the autostart disclosure, so the Befund's "Ansehen" can move the focus to it. */
  autostartToggle: string;
  /** The rows of "Spielen" this PC has (package 2). */
  play: PlayRow[];
  onOpenTool: (tool: CareTool) => void;
  onCheckReads: () => void;
}) {
  const o = t.disk.opt;
  const id = useId();
  const title = `${id}-title`;
  const panel = `${id}-autostart`;
  // The same number as the Befund: the account's own entries that start with Windows.
  const own = startup ? enabledCount(groupStartup(startup).user) : 0;
  return (
    <section className={tabStyles.section} aria-labelledby={title}>
      <div className={tabStyles.head}>
        <h2 id={title} className={tabStyles.title}>
          {o.measures.title}
        </h2>
      </div>
      <MeasureGroup id="start" name={o.group.start} open={folds.start[0]} onToggle={folds.start[1]}>
        <li className={styles.row} data-testid="measure-autostart">
          <div className={styles.rowHead}>
            <div className={styles.rowText}>
              <h4 className={styles.rowTitle}>{o.row.autostart.title}</h4>
              <MeasureFacts
                gain={o.row.autostart.gain}
                cost={o.row.autostart.cost}
                forText={o.row.autostart.for}
              />
            </div>
            <Button
              id={autostartToggle}
              size="sm"
              className={styles.toggle}
              aria-expanded={autostartOpen}
              aria-controls={panel}
              onClick={() => onAutostartOpen(!autostartOpen)}
            >
              {o.autostartToggle(own)}
              <Icon name={autostartOpen ? 'chevronUp' : 'chevronDown'} size={16} />
            </Button>
          </div>
          <div id={panel} className={styles.panel} hidden={!autostartOpen}>
            {autostartOpen ? (
              <StartupBlock items={startup} failed={startupFailed} onChanged={onStartupChanged} />
            ) : null}
          </div>
        </li>
      </MeasureGroup>
      <PlayGroup rows={play} fold={folds.spielen} onOpenTool={onOpenTool} onCheck={onCheckReads} />
      <TweakGroups
        list={tweaks}
        failed={tweaksFailed}
        onReload={onTweaksChanged}
        actions={tweakActions}
        folds={{ energie: folds.energie, ruhiger: folds.ruhiger }}
      />
    </section>
  );
}
