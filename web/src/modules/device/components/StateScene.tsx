import { Link } from 'react-router';
import { formatNumber } from '@/core/i18n/format';
import type { StatusLine } from '@/core/status/lines';
import type { SystemInfo } from '@/core/platform/system';
import { Icon, Ring, type IconName } from '@/ui';
import { moodOf, type DeviceLine } from '../lines';
import { formatPercent, loadLevel, percentOf } from '../system';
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
/** Lines that are fine – a check or a plain fact. */
export const okCount = (lines: readonly DeviceLine[]) =>
  lines.filter((l) => {
    const m = moodOf(l);
    return m === 'fine' || m === 'plain';
  }).length;

function Dial({ lines, mood }: { lines: readonly DeviceLine[]; mood: SceneMood }) {
  const n = lines.length;
  const ok = okCount(lines);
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
 * The desktop's vitals on the scene's right: processor, memory and – only with a battery – its charge, each a small
 * ring with the value inside and its name under it. The ring's label says both ("Prozessor: 14 %"), so the visible
 * name is hidden from assistive tech. Read from the page's one live reading (no loop of their own); no links.
 */
function Vitals({ info }: { info: SystemInfo }) {
  const l = tDevice.live;
  const cpu = Math.round(info.cpu.usagePercent);
  const ram = percentOf(info.memory.usedBytes, info.memory.totalBytes);
  const battery = info.battery?.percent ?? null;
  const items: { id: string; label: string; pct: number; full: boolean }[] = [
    { id: 'cpu', label: l.cpu, pct: cpu, full: loadLevel(cpu) === 'full' },
    { id: 'memory', label: l.memory, pct: ram, full: loadLevel(ram) === 'full' },
  ];
  // A low battery (≤ 10 %) takes the warning hue like its tile; the ring's label and the tile say it in words.
  if (battery !== null)
    items.push({ id: 'battery', label: l.battery, pct: battery, full: battery <= 10 });
  return (
    <ul className={styles.vitals} aria-label={l.title} data-testid="device-vitals">
      {items.map((v) => (
        <li key={v.id} className={styles.vital}>
          <Ring percent={v.pct} level={v.full ? 'full' : 'ok'} size="sm" label={v.label}>
            {formatPercent(v.pct)}
          </Ring>
          <span className={styles.vitalName} aria-hidden="true">
            {v.label}
          </span>
        </li>
      ))}
    </ul>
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
  vitals = null,
}: {
  lines: readonly DeviceLine[];
  look: readonly StatusLine[];
  noBackup: boolean;
  /** The desktop's live reading (none on the phone, in the browser and while it is paused – frozen values would
   *  pass for live ones): fills the scene's right with vitals. */
  vitals?: SystemInfo | null;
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
    <div
      className={styles.scene}
      data-mood={mood}
      data-vitals={vitals ? '' : undefined}
      data-testid="device-scene"
    >
      <Dial lines={lines} mood={mood} />
      <div className={styles.sceneText}>
        <p className={styles.sceneLead}>{sentence}</p>
        {/* The dial's count as visible words; the dial's own label already says it to assistive tech. */}
        <p className={styles.sceneCount} aria-hidden="true" data-testid="device-scene-count">
          {tDevice.page.dial(okCount(lines), lines.length)}
        </p>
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
      {vitals ? <Vitals info={vitals} /> : null}
    </div>
  );
}
