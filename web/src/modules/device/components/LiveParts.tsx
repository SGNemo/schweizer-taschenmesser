import { useId } from 'react';
import { Icon } from '@/ui';
import type { Signal } from '../system';
import styles from './Facts.module.css';

/**
 * The small pictures of "Gerade jetzt": an area curve, a battery and signal bars. All are decoration next to their
 * words (`aria-hidden`, except the curve, which keeps its own label like the shared `Sparkline`); live values change
 * without a transition (only a fill's `transform` follows, as the shared bars do).
 */

/**
 * History as a line with a soft area under it: the module's hue fading to a faint floor. `max` fixes the top (100 for
 * a share); without it the curve's own highest value is the top. Fewer than two values draw nothing.
 */
export function AreaSpark({
  values,
  label,
  max,
}: {
  values: readonly number[];
  label?: string;
  max?: number;
}) {
  const raw = useId();
  if (values.length < 2) return null;
  const id = `spark-${raw.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const top = Math.max(max ?? 0, ...values, 1e-9);
  const ys = values.map((v) => 30 - (Math.max(0, v) / top) * 28);
  const peak = Math.min(...ys); // The curve's highest point (smallest y): the gradient starts there.
  const pts = ys.map((y, i) => `${((i / (values.length - 1)) * 100).toFixed(2)} ${y.toFixed(2)}`);
  const line = `M${pts.join('L')}`;
  return (
    <svg
      className={styles.area}
      viewBox="0 0 100 30"
      preserveAspectRatio="none"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <defs>
        {/* In the chart's own units, from the curve's peak down to the floor: a low or flat series (a 14 % load on
            the shared 0–100 scale) still gets its tinted area – a box-relative gradient has no height to run over
            for a flat line and fades a thin band to nothing. */}
        <linearGradient
          id={id}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1={Math.min(peak, 29).toFixed(2)}
          x2="0"
          y2="30"
        >
          <stop offset="0%" className={styles.areaStopTop} />
          <stop offset="100%" className={styles.areaStopBottom} />
        </linearGradient>
      </defs>
      <path d={`${line}L100 30L0 30Z`} fill={`url(#${id})`} />
      <path className={styles.areaLine} d={line} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/**
 * A battery: the outline and a fill whose width follows the percent (`scaleX`), a bolt while charging. `low` (≤ 10 %)
 * turns the fill to the warning hue; the words and the alert icon beside it say it too.
 */
export function BatteryGlyph({
  percent,
  charging,
  low,
  large = false,
}: {
  percent: number | null;
  charging: boolean;
  low: boolean;
  large?: boolean;
}) {
  const share = percent === null ? 0 : Math.max(0, Math.min(100, percent)) / 100;
  return (
    <svg
      className={styles.battery}
      data-large={large || undefined}
      data-low={low || undefined}
      viewBox="0 0 50 26"
      aria-hidden="true"
      focusable="false"
    >
      <rect className={styles.batteryShell} x="1.5" y="1.5" width="42" height="23" rx="5" />
      <rect className={styles.batteryCap} x="45" y="9" width="3.5" height="8" rx="1.5" />
      <rect
        className={styles.batteryFill}
        x="5"
        y="5"
        width="35"
        height="16"
        rx="2.5"
        style={{ transform: `scaleX(${share})` }}
      />
      {charging ? (
        <path
          className={styles.batteryBolt}
          d="M25.5 3.5 L16.5 14.5 H22.5 L20 22.5 L29.5 11 H23.5 Z"
        />
      ) : null}
    </svg>
  );
}

const LIT: Record<Signal, number> = { strong: 4, ok: 3, weak: 1 };

/**
 * The connection as a picture: four bars for Wi-Fi (as many lit as the signal's word says; none when it is not
 * reported), a network icon for a cable, a crossed cloud when nothing is connected.
 */
export function ConnectionGlyph({
  kind,
  signal,
}: {
  kind: 'wifi' | 'ethernet' | 'offline';
  signal: Signal | null;
}) {
  if (kind !== 'wifi')
    return (
      <span className={styles.glyphBadge} data-kind={kind} aria-hidden="true">
        <Icon name={kind === 'ethernet' ? 'network' : 'cloudOff'} size={22} />
      </span>
    );
  const lit = signal ? LIT[signal] : 0;
  return (
    <svg className={styles.bars} viewBox="0 0 30 24" aria-hidden="true" focusable="false">
      {[0, 1, 2, 3].map((i) => (
        <rect
          key={i}
          className={styles.bar}
          data-lit={i < lit || undefined}
          x={i * 8}
          y={18 - i * 5}
          width="5.5"
          height={6 + i * 5}
          rx="1.5"
        />
      ))}
    </svg>
  );
}
