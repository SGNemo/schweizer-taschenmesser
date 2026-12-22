import { useEffect, useState } from 'react';
import { getPlatform } from '@/core/platform';
import { Icon, SectionTitle } from '@/ui';
import { androidVersion, formatPercent, type Fact } from '../system';
import { usePhoneBattery } from '../useLive';
import { BatteryGlyph } from './LiveParts';
import { PassportSection } from './Passport';
import styles from './Facts.module.css';
import { tDevice } from '@/strings.device';

/**
 * The phone's part of Gerätestatus: its battery (level and charging, from the WebView) and a short passport
 * (Android version, Nemo version) to copy for support. Nothing is polled: the battery tells when it changes.
 */
export default function PhoneFacts() {
  const l = tDevice.live;
  const p = tDevice.passport;
  const battery = usePhoneBattery(true);
  const [version, setVersion] = useState<string | null>(null);
  // Focus guidelines: the phone starts with the lines; the battery is one tap away and says its level on the button.
  // A low battery (the one thing here that asks for you) keeps it open.
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    let alive = true;
    getPlatform()
      .app.version()
      .then(
        (v) => alive && setVersion(v),
        () => undefined,
      );
    return () => {
      alive = false;
    };
  }, []);
  // ≤ 10 %: the warning hue on the fill, with the alert icon beside the words (≤ 20 % stays calm).
  const low = battery !== null && battery.percent <= 10;
  const open = low || opened;
  const android = androidVersion(navigator.userAgent);
  const facts: Fact[] = [
    ...(android ? [{ id: 'os', label: p.os, value: `${p.android} ${android}` }] : []),
    ...(version ? [{ id: 'app', label: p.app, value: version }] : []),
  ];
  return (
    <>
      {battery ? (
        <section className={styles.section} aria-labelledby="device-live" data-testid="device-live">
          <SectionTitle id="device-live" className={styles.head}>
            <button
              type="button"
              className={styles.fold}
              aria-expanded={open}
              aria-controls="device-live-body"
              onClick={() => setOpened((o) => !o)}
              data-testid="device-live-toggle"
            >
              <span>{l.title}</span>
              {open ? null : (
                <span className={styles.foldValue}>{formatPercent(battery.percent)}</span>
              )}
              <Icon name={open ? 'chevronUp' : 'chevronDown'} size={16} />
            </button>
          </SectionTitle>
          <ul className={styles.tiles} id="device-live-body" hidden={!open}>
            {/* On the phone the battery is the page's main picture: a tile over the full width. */}
            <li className={styles.tile} data-wide data-testid="device-live-battery">
              <h3 className={styles.tileTitle}>{l.battery}</h3>
              <div className={styles.tileMain}>
                <BatteryGlyph
                  percent={battery.percent}
                  charging={battery.charging}
                  low={low}
                  large
                />
                <div className={styles.tileText}>
                  <span className={`${styles.value} ${styles.valueLarge}`}>
                    {formatPercent(battery.percent)}
                  </span>
                  <p className={styles.sub}>
                    {low ? (
                      <span className={styles.state} data-tone="warning">
                        <Icon name="alert" size={16} />
                        {battery.charging ? l.charging : l.onBattery}
                      </span>
                    ) : battery.charging ? (
                      l.charging
                    ) : (
                      l.onBattery
                    )}
                  </p>
                </div>
              </div>
            </li>
          </ul>
        </section>
      ) : null}
      {facts.length > 0 ? <PassportSection facts={facts} /> : null}
    </>
  );
}
