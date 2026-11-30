import { useState } from 'react';
import type { CareTool, CareTools } from '@/core/platform/optimize';
import { t } from '@/strings';
import { Button, Icon } from '@/ui';
import {
  GPU_SCHED_BUILD,
  type MachineGuide,
  type PlayState,
  type WindowsRow,
} from '../logic/optimize';
import { GuidedCard } from './GuidedCard';
import { MeasureFacts, MeasureGroup } from './MeasureGroup';
import { stateText } from './ProfilePreview';
import styles from './Measures.module.css';

type Fold = [boolean, (open: boolean) => void];

/**
 * Group "Macht Windows selbst" (CONCEPT §3 A3, A5, G4, G5, F4, C3–C5, C7, R2; §5): things only
 * Windows changes. Nemo opens the right page; the two guided cards say the steps, and A3 checks
 * afterwards with today's autostart read. Rows Nemo cannot read share one note under the header.
 * Nothing here writes.
 */
export function WindowsGroup({
  rows,
  machine,
  gpuSched,
  tools,
  fold,
  onOpenTool,
  onCheckMachine,
  onCheckReads,
}: {
  rows: WindowsRow[];
  /** A3: the PC's own autostart entries; `null` = none (or not read): no card. */
  machine: MachineGuide | null;
  /** G5: the gated read of GPU scheduling. */
  gpuSched: { state: PlayState; verified: boolean };
  tools: CareTools | null;
  fold: Fold;
  onOpenTool: (tool: CareTool) => void;
  /** Reads the autostart list again (A3 only); `false` when it could not be read. */
  onCheckMachine: () => Promise<boolean>;
  /** Reads the gated values again ("Nachsehen" of a verified row). */
  onCheckReads: () => Promise<void>;
}) {
  const o = t.disk.opt;
  const g = o.guide;
  const s = t.disk.startup;
  const [machineFailed, setMachineFailed] = useState(false);
  const has = (tool: CareTool) => tools?.tools.includes(tool) ?? false;
  const showMachine = machine !== null && has('startupApps');
  const showGpu = has('graphicsSettings') && (tools?.build ?? 0) >= GPU_SCHED_BUILD;
  if (rows.length === 0 && !showMachine && !showGpu) return null;
  const unread =
    rows.some((r) => r.state?.kind === 'cannotCheck') ||
    (showGpu && gpuSched.state.kind === 'cannotCheck');
  const [first, ...rest] = rows;
  const row = (r: WindowsRow) => {
    const text = o.row[r.id];
    const good = r.state?.kind === 'read' && r.state.value === 'on';
    return (
      <li key={r.id} className={styles.row} data-testid={`windows-${r.id}`}>
        <div className={styles.rowHead}>
          <div className={styles.rowText}>
            <h4 className={styles.rowTitle}>{text.title}</h4>
            <MeasureFacts
              gain={text.gain}
              cost={'cost' in text ? text.cost : undefined}
              forText={text.for}
            />
            {r.state === null || r.state.kind === 'cannotCheck' ? null : (
              <p className={good ? styles.stateGood : styles.stateLine}>
                {good ? <Icon name="check" size={16} /> : null}
                {stateText(r.state, false)}
              </p>
            )}
          </div>
          <div className={styles.actions}>
            {r.verified ? (
              <Button size="sm" variant="ghost" onClick={() => void onCheckReads()}>
                {o.check}
              </Button>
            ) : null}
            <Button
              size="sm"
              aria-label={o.openInWindowsLabel(text.title)}
              onClick={() => onOpenTool(r.tool)}
            >
              {o.openInWindows}
              <Icon name="external" size={16} />
            </Button>
          </div>
        </div>
      </li>
    );
  };
  return (
    <MeasureGroup
      id="windows"
      name={o.group.windows}
      note={unread ? `${o.group.windowsNote} ${o.state.cannotCheckGroup}` : o.group.windowsNote}
      open={fold[0]}
      onToggle={fold[1]}
    >
      {first ? row(first) : null}
      {showMachine ? (
        <li>
          <GuidedCard
            testId="guide-machine"
            icon="users"
            title={g.machine.title}
            lead={g.machine.lead(machine.items.length)}
            steps={g.machine.steps}
            onOpen={() => onOpenTool('startupApps')}
            onCheck={async () => setMachineFailed(!(await onCheckMachine()))}
            result={
              machineFailed
                ? o.state.cannotCheck
                : g.machine.result(machine.on, machine.items.length)
            }
            details={
              machineFailed ? null : (
                <ul className={styles.nameList} aria-label={g.machine.title}>
                  {machine.items.map((i) => (
                    <li key={i.id} className={styles.nameRow}>
                      <span>{i.name}</span>
                      <span className={styles.nameState}>{i.enabled ? s.on : s.off}</span>
                    </li>
                  ))}
                </ul>
              )
            }
          />
        </li>
      ) : null}
      {showGpu ? (
        <li>
          <GuidedCard
            testId="guide-gpuSched"
            icon="cpu"
            title={g.gpuSched.title}
            lead={g.gpuSched.lead}
            steps={g.gpuSched.steps}
            onOpen={() => onOpenTool('graphicsSettings')}
            // Only a verified read offers "Nachsehen" and a result.
            {...(gpuSched.verified ? { onCheck: onCheckReads } : {})}
            result={gpuSched.verified ? stateText(gpuSched.state, false) : null}
          />
        </li>
      ) : null}
      {rest.map(row)}
    </MeasureGroup>
  );
}
