import { useEffect, useState } from 'react';
import { formatTimestamp } from '@/core/i18n/format';
import { getPlatform } from '@/core/platform';
import type { SystemHealth } from '@/core/platform/system';
import { Icon, Progress, SectionTitle } from '@/ui';
import { batteryWear } from '../system';
import board from './Board.module.css';
import styles from './Facts.module.css';
import { tDevice } from '@/strings.device';

/**
 * "Zustand": how worn the battery is and when the PC last went down without shutting down (30 days). Read once per
 * visit, not polled. Calm by construction: a worn battery is said in words (warning tone only for "deutlich
 * abgenutzt", never red), a crash is a time and a stop code – no count that grows, no message text, no driver.
 */
export default function Health() {
  const h = tDevice.health;
  const [health, setHealth] = useState<SystemHealth | null>(null);
  useEffect(() => {
    const read = getPlatform().system.health;
    if (!read) return;
    let alive = true;
    read().then(
      (v) => alive && setHealth(v),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, []);
  if (!health) return null;
  const wear = health.battery
    ? batteryWear(health.battery.designMwh, health.battery.fullMwh)
    : null;
  return (
    <section className={styles.section} aria-labelledby="device-health" data-testid="device-health">
      <SectionTitle id="device-health" className={styles.head}>
        {h.title}
      </SectionTitle>
      <ul className={styles.tiles}>
        {wear && health.battery ? (
          <li className={styles.tile} data-testid="device-battery-health">
            <h3 className={styles.tileTitle}>{h.battery}</h3>
            <span
              className={`${styles.value} ${styles.state}`}
              data-tone={wear.state === 'weak' ? 'warning' : undefined}
            >
              {wear.state === 'weak' ? <Icon name="alert" size={18} /> : null}
              {h.state[wear.state]}
            </span>
            {/* What is left of the original capacity, as a bar (the warning hue only for "deutlich abgenutzt"). */}
            <Progress
              value={wear.percent}
              max={100}
              label={h.battery}
              valueText={h.capacity(wear.percent)}
              tone={wear.state === 'weak' ? 'warning' : undefined}
            />
            <p className={styles.sub}>
              {h.capacity(wear.percent)}
              {health.battery.cycles !== null ? ` · ${h.cycles(health.battery.cycles)}` : ''}
            </p>
            {wear.state === 'weak' ? <p className={styles.muted}>{h.weakContext}</p> : null}
          </li>
        ) : null}
        <li className={styles.tile} data-testid="device-crashes">
          <h3 className={styles.tileTitle}>{h.crashes}</h3>
          {!health.crashesRead ? (
            <p className={styles.sub}>{h.unreadable}</p>
          ) : health.crashes.length === 0 ? (
            <>
              <div className={styles.driveState}>
                <div className={board.badge} data-mood="fine" aria-hidden="true">
                  <Icon name="ok" size={18} />
                </div>
                <span className={styles.value}>{h.crashesNone}</span>
              </div>
              <p className={styles.sub}>{h.crashesWindow}</p>
            </>
          ) : (
            <>
              <p className={styles.sub}>{h.crashesWindow}</p>
              <ul className={styles.crashes}>
                {health.crashes.map((c) => (
                  <li key={`${c.atSecs}-${c.kind}`}>
                    <span className={styles.crashTime}>{formatTimestamp(c.atSecs * 1000)}</span>
                    <span>
                      {c.kind === 'bluescreen'
                        ? c.code
                          ? h.bluescreen(c.code)
                          : h.bluescreenNoCode
                        : h.unexpected}
                    </span>
                    {c.kind === 'unexpected' ? (
                      <span className={styles.muted}>{h.unexpectedContext}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
              {health.crashes.some((c) => c.code) ? (
                <p className={styles.muted}>{h.codeHint}</p>
              ) : null}
            </>
          )}
        </li>
      </ul>
    </section>
  );
}
