import { useEffect, useRef } from 'react';
import { FILE_KINDS, type FileKind } from '@/core/platform/disk';
import { AGE_VAR } from '../logic/age';
import {
  KIND_PATTERN,
  KIND_VAR,
  drawPattern,
  resolveColors,
  withAlpha,
  type PatternId,
} from '../logic/colors';
import type { ColorMode } from './TreemapView';
import { useThemeKey } from './useThemeKey';
import styles from './Legend.module.css';
import { tDisk } from '@/strings.disk';

/** A legend swatch: the colour of `cssVar` plus the same hatch pattern the map uses. */
function ColorSwatch({ cssVar, pattern }: { cssVar: string; pattern: PatternId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const themeKey = useThemeKey();
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const colors = resolveColors(c.parentElement ?? c, [cssVar, '--tile-light']);
    const color = colors[cssVar]!;
    const dpr = window.devicePixelRatio || 1;
    c.width = 24 * dpr;
    c.height = 16 * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 24, 16);
    drawPattern(ctx, pattern, 0, 0, 24, 16, withAlpha(colors['--tile-light']!, 0.35));
  }, [cssVar, pattern, themeKey]);
  return <canvas ref={ref} className={styles.swatch} width={24} height={16} aria-hidden="true" />;
}

/** One file type: colour plus hatch pattern. */
export const Swatch = ({ kind }: { kind: FileKind }) => (
  <ColorSwatch cssVar={KIND_VAR[kind]} pattern={KIND_PATTERN[kind]} />
);

/** One age bucket (`AGE_LIMITS_DAYS`). */
export const AgeSwatch = ({ index }: { index: number }) => (
  <ColorSwatch cssVar={AGE_VAR[index]!} pattern="none" />
);

/** `byUse`: the age colours count from the last use (opened or changed), not the last change. */
export function Legend({ colorBy, byUse = false }: { colorBy: ColorMode; byUse?: boolean }) {
  return (
    <div className={styles.legend} aria-label={tDisk.map.legend} role="group">
      {colorBy === 'type' ? (
        <ul className={styles.list}>
          {FILE_KINDS.map((k) => (
            <li key={k} className={styles.item}>
              <Swatch kind={k} />
              {tDisk.map.kind[k]}
            </li>
          ))}
        </ul>
      ) : colorBy === 'age' ? (
        <>
          <ul className={styles.list}>
            {tDisk.age.buckets.map((label, i) => (
              <li key={label} className={styles.item}>
                <AgeSwatch index={i} />
                {label}
              </li>
            ))}
          </ul>
          <p className={styles.text}>{byUse ? tDisk.map.ageLegendUse : tDisk.map.ageLegend}</p>
        </>
      ) : (
        <p className={styles.text}>{tDisk.map.depthLegend}</p>
      )}
    </div>
  );
}
