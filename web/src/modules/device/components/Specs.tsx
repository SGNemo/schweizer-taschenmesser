import { useEffect, useMemo, useState } from 'react';
import { getPlatform } from '@/core/platform';
import { Skeleton } from '@/ui';
import type { SystemInfo } from '@/core/platform/system';
import { browserSpecs, specs, type Fact, type SpecsLabels } from '../system';
import styles from './Specs.module.css';
import { tDevice } from '@/strings.device';

const labels = (): SpecsLabels => ({
  ...tDevice.passport,
  ...tDevice.specs,
  cores: tDevice.live.cores,
});

/** The WebGL renderer's name (the phone's graphics); `null` when the browser keeps it to itself. */
function webglRenderer(): string | null {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name: unknown = gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return typeof name === 'string' ? name : null;
  } catch {
    return null;
  }
}

/** Facts in groups of one term: a fact without a label (a second graphics card) joins the one before it. */
const groups = (facts: readonly Fact[]): Fact[][] =>
  facts.reduce<Fact[][]>((out, f) => {
    if (f.label || out.length === 0) out.push([f]);
    else out[out.length - 1]!.push(f);
    return out;
  }, []);

/**
 * „Ausstattung“: the device's specs as one compact block on top of Gerätestatus – processor, graphics, memory,
 * mainboard, system. The PC reads them from the system (the page's one live reading, `info`; a placeholder of the same
 * size until it is there), the phone from what its WebView says. Only names, never whose the device is.
 */
export function SpecsBlock({
  info: live,
  desktop,
  idle,
}: {
  info: SystemInfo | null;
  desktop: boolean;
  /** The live reading is paused or failed: the specs are then read once here (they do not change while running). */
  idle: boolean;
}) {
  const [once, setOnce] = useState<SystemInfo | 'failed' | null>(null);
  useEffect(() => {
    if (!desktop || live || !idle) return;
    let alive = true;
    getPlatform()
      .system.info()
      .then(
        (i) => alive && setOnce(i),
        () => alive && setOnce('failed'),
      );
    return () => {
      alive = false;
    };
  }, [desktop, live, idle]);
  const info = live ?? (once === 'failed' ? null : once);
  const phone = useMemo(
    () =>
      desktop
        ? []
        : browserSpecs(
            {
              userAgent: navigator.userAgent,
              threads: navigator.hardwareConcurrency,
              memoryGb: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
              gpu: webglRenderer(),
            },
            labels(),
          ),
    [desktop],
  );
  // Nothing to show when even the single read failed; a skeleton only while a reading is on its way.
  const facts = desktop ? (info ? specs(info, labels()) : once === 'failed' ? [] : null) : phone;
  if (facts && facts.length === 0) return null;
  return (
    <section className={styles.specs} aria-labelledby="device-specs" data-testid="device-specs">
      <h2 id="device-specs" className={styles.title}>
        {tDevice.specs.title}
      </h2>
      {facts ? (
        <dl className={styles.list}>
          {groups(facts).map((g) => (
            <div key={g[0]!.id} className={styles.item} data-fact={g[0]!.id.replace(/-\d+$/, '')}>
              <dt>{g[0]!.label}</dt>
              {g.map((f) => (
                <dd key={f.id} title={f.value}>
                  {f.value}
                </dd>
              ))}
            </div>
          ))}
        </dl>
      ) : (
        <div className={styles.list} aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className={styles.item}>
              <Skeleton width="40%" height="0.75rem" />
              <Skeleton width="80%" height="1rem" />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
