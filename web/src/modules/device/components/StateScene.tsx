import { Link } from 'react-router';
import { formatNumber } from '@/core/i18n/format';
import type { StatusLine } from '@/core/status/lines';
import { Icon, type IconName } from '@/ui';
import { moodOf, type DeviceLine } from '../lines';
import styles from './Board.module.css';
import { tDevice } from '@/strings.device';

export type SceneMood = 'calm' | 'missing' | 'look';

/** The scene's mood: something needs a look, else only the backup is missing (said calmly), else calm. */
export const sceneMood = (look: readonly StatusLine[], noBackup: boolean): SceneMood =>
  look.length > 0 ? 'look' : noBackup ? 'missing' : 'calm';

const C = 60; // centre of the 120 × 120 box
const R = 50;

/** A point on the dial's circle; 0° is at the top, the angle runs clockwise. */
const at = (deg: number) => {
  const rad = ((deg - 90) * Math.PI) / 180;
  return `${(C + R * Math.cos(rad)).toFixed(2)} ${(C + R * Math.sin(rad)).toFixed(2)}`;
};
const arc = (from: number, to: number) =>
  `M ${at(from)} A ${R} ${R} 0 ${to - from > 180 ? 1 : 0} 1 ${at(to)}`;

/**
 * The segmented dial: one arc per line of the page – the module's hue for a fine line (a quieter tint for a plain
 * fact), the warning hue for a line that needs a look, a dashed neutral outline for what is not made yet. The centre
 * says the whole in one icon; the dial's label says it in words.
 */
function Dial({ lines, mood }: { lines: readonly DeviceLine[]; mood: SceneMood }) {
  const n = lines.length;
  const ok = lines.filter((l) => {
    const m = moodOf(l);
    return m === 'fine' || m === 'plain';
  }).length;
  const gap = n > 1 ? 6 : 0;
  const step = 360 / Math.max(1, n);
  const centre: IconName =
    mood === 'look'
      ? 'alert'
      : mood === 'missing'
        ? (lines.find((l) => moodOf(l) === 'missing')?.icon ?? 'cloud')
        : 'ok';
  return (
    <div className={styles.dial} data-testid="device-dial">
      <svg viewBox="0 0 120 120" role="img" aria-label={tDevice.page.dial(ok, n)}>
        {n === 1 ? (
          <circle className={styles.segment} data-mood={moodOf(lines[0]!)} cx={C} cy={C} r={R} />
        ) : (
          lines.map((l, i) => (
            <path
              key={l.id}
              className={styles.segment}
              data-mood={moodOf(l)}
              d={arc(i * step + gap / 2, (i + 1) * step - gap / 2)}
            />
          ))
        )}
      </svg>
      <span className={styles.dialCentre} data-mood={mood} aria-hidden="true">
        <Icon name={centre} size={28} />
      </span>
    </div>
  );
}

/**
 * The state scene at the top of "Gerätestatus": a band whose ground follows the state (the module's gradient while
 * all is calm, a neutral wash while only the backup is missing – never a warning –, a soft warning wash when a line
 * needs a look), with the dial, the head's sentence and one link per line that needs a look. Text on the band is
 * always `--text`. The links carry no test id: they are no status lines of their own.
 */
export function StateScene({
  lines,
  look,
  noBackup,
}: {
  lines: readonly DeviceLine[];
  look: readonly StatusLine[];
  noBackup: boolean;
}) {
  const mood = sceneMood(look, noBackup);
  // With lines that need a look, the head's figure in words ("1 braucht einen Blick"); the links below name the lines.
  const sentence =
    look.length > 0
      ? `${formatNumber(look.length)} ${tDevice.page.figureUnit(look.length)}`
      : noBackup
        ? tDevice.summary.noBackup
        : tDevice.summary.ok;
  return (
    <div className={styles.scene} data-mood={mood} data-testid="device-scene">
      <Dial lines={lines} mood={mood} />
      <div className={styles.sceneText}>
        <p className={styles.sceneLead}>{sentence}</p>
        {look.length > 0 ? (
          <div className={styles.chips}>
            {look.map((l) => (
              <Link key={l.id} to={l.to} className={styles.chip}>
                <Icon name="alert" size={16} />
                <span className={styles.chipName}>{l.title}</span>
                <span className={styles.chipState}>{l.status}</span>
              </Link>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
