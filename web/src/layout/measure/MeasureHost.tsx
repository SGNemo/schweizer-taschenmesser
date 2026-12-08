import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router';
import { getSnapshot, markRoute, subscribe } from '@/core/measure/recorder';
import { availableManifests } from '@/core/modules/available';
import { tDev } from '@/strings.dev';
import { Button, Dialog } from '@/ui';
import {
  closeResult,
  copyResult,
  offerPending,
  stopAndCopy,
  useShownResult,
} from './measureActions';
import styles from './MeasureHost.module.css';

/** Height of the pill: the 44 px touch size. */
const PILL_H = '2.75rem';

/** The report names modules only: `/` is `overview`, `/settings…` `settings`, a module's routes its id, the rest `other`. */
function moduleOfRoute(pathname: string): string {
  if (pathname === '/') return 'overview';
  const first = /^\/([^/?#]+)/.exec(pathname)?.[1];
  if (first === 'settings') return 'settings';
  return availableManifests().find((m) => m.id === first)?.id ?? 'other';
}

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(performance.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const s = Math.max(0, Math.floor((now - since) / 1000));
  return (
    <span className={styles.time} aria-hidden="true">
      {String(Math.floor(s / 60)).padStart(2, '0')}:{String(s % 60).padStart(2, '0')}
    </span>
  );
}

/**
 * Dev-Preview only (lazy through `devTools.ts`): tells the recorder about route changes, shows the static
 * "Messung läuft" pill while recording and the result dialog. Outside a recording it renders nothing and the
 * recorder does no work (`markRoute` only remembers the module).
 */
export default function MeasureHost() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    markRoute(moduleOfRoute(pathname));
  }, [pathname]);

  const snap = useSyncExternalStore(subscribe, getSnapshot);
  // A recording that stopped by itself (time cap, quiet after a reload) is offered once.
  useEffect(() => {
    offerPending();
  }, [snap.seq]);

  const text = useShownResult();

  // While the pill is shown the toasts move up by its height (their own `--toast-lift`, `ui/Misc.module.css`).
  useLayoutEffect(() => {
    if (!snap.recording) return;
    const root = document.documentElement.style;
    root.setProperty('--measure-pill-h', PILL_H);
    root.setProperty('--toast-lift', `calc(${PILL_H} + var(--space-2))`);
    return () => {
      root.removeProperty('--toast-lift');
      root.removeProperty('--measure-pill-h');
    };
  }, [snap.recording]);

  return (
    <>
      {snap.recording && snap.startedAt !== undefined ? (
        <div className={styles.pill} role="status">
          <span className={styles.label}>{tDev.measure.running}</span>
          <Elapsed since={snap.startedAt} />
          <Button size="sm" onClick={stopAndCopy}>
            {tDev.measure.stop}
          </Button>
        </div>
      ) : null}
      <Dialog
        open={text !== undefined}
        onClose={closeResult}
        title={tDev.measure.dialogTitle}
        size="wide"
        footer={
          <Button variant="primary" onClick={() => text !== undefined && copyResult(text)}>
            {tDev.measure.copy}
          </Button>
        }
      >
        <textarea
          className={styles.text}
          readOnly
          value={text ?? ''}
          aria-label={tDev.measure.textLabel}
          spellCheck={false}
          wrap="off"
        />
      </Dialog>
    </>
  );
}
