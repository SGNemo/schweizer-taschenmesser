import type { CareTool } from '@/core/platform/optimize';
import { Button, Icon } from '@/ui';
import type { PlayRow } from '../logic/optimize';
import { MeasureFacts, MeasureGroup } from './MeasureGroup';
import { stateText } from './ProfilePreview';
import styles from './Measures.module.css';
import { tDisk } from '@/strings.disk';

type Fold = [boolean, (open: boolean) => void];

/**
 * Group "Spielen" of "Alle Maßnahmen" (CONCEPT §3 G1–G3, G8, D1): Windows' own gaming switches.
 * Nemo changes none of them; each row says what it brings and costs, what Windows says (only from
 * a verified read; the rows Nemo cannot read share one note under the header), and opens the
 * right page. Only a
 * verified row offers "Nachsehen".
 */
export function PlayGroup({
  rows,
  fold,
  onOpenTool,
  onCheck,
}: {
  rows: PlayRow[];
  fold: Fold;
  onOpenTool: (tool: CareTool) => void;
  /** Reads the gated values again ("Nachsehen" of a verified row). */
  onCheck: () => void;
}) {
  const o = tDisk.opt;
  if (rows.length === 0) return null;
  return (
    <MeasureGroup
      id="spielen"
      name={o.group.spielen}
      // Said once for the group; a row shows its own state only when Nemo read it.
      note={rows.some((r) => r.state.kind === 'cannotCheck') ? o.state.cannotCheckGroup : undefined}
      open={fold[0]}
      onToggle={fold[1]}
    >
      {rows.map((r) => {
        const row = o.row[r.id];
        const good = r.state.kind === 'read' && r.state.value === 'on' && r.id === 'gameMode';
        return (
          <li key={r.id} className={styles.row} data-testid={`play-${r.id}`}>
            <div className={styles.rowHead}>
              <div className={styles.rowText}>
                <h4 className={styles.rowTitle}>{row.title}</h4>
                <MeasureFacts gain={row.gain} cost={row.cost} forText={row.for} />
                {r.state.kind === 'cannotCheck' ? null : (
                  <p className={good ? styles.stateGood : styles.stateLine}>
                    {good ? <Icon name="check" size={16} /> : null}
                    {stateText(r.state, false)}
                  </p>
                )}
              </div>
              <div className={styles.actions}>
                {r.verified ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={o.checkLabel(row.title)}
                    onClick={onCheck}
                  >
                    {o.check}
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  aria-label={o.openInWindowsLabel(row.title)}
                  onClick={() => onOpenTool(r.tool)}
                >
                  {o.openInWindows}
                  <Icon name="external" size={16} />
                </Button>
              </div>
            </div>
          </li>
        );
      })}
    </MeasureGroup>
  );
}
