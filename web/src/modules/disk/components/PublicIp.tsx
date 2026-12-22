import { usePublicIp } from '@/core/net/usePublicIp';
import { Button } from '@/ui';
import styles from './SystemTab.module.css';
import { tSystem } from '@/strings.system';

/**
 * The public address, only on a click and with a note naming the service. The answer is shown, not
 * stored; there is no automatic request anywhere in this module.
 */
export function PublicIp() {
  const { ip, failed, busy, lookup } = usePublicIp();
  return (
    <div className={styles.section}>
      <h3>{tSystem.publicIp}</h3>
      <p className={styles.muted}>{tSystem.publicIpNote}</p>
      <div className={styles.row}>
        <Button variant="secondary" disabled={busy} onClick={() => void lookup()}>
          {tSystem.publicIpButton}
        </Button>
        {ip ? (
          <span className={styles.mono} aria-live="polite" data-testid="public-ip">
            {ip}
          </span>
        ) : null}
        {failed ? <span role="alert">{tSystem.publicIpFailed}</span> : null}
      </div>
    </div>
  );
}
