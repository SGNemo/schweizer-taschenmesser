import { usePublicIp } from '@/core/net/usePublicIp';
import { t } from '@/strings';
import { Button } from '@/ui';
import styles from './DownloadsPage.module.css';

/** Your public address, only on a click (one request to the service named in the note); never stored. */
export function TorrentIp() {
  const { ip, failed, busy, lookup } = usePublicIp();
  return (
    <div className={styles.ip}>
      <h3>{t.downloads.torrent.ip.title}</h3>
      <p className={styles.hint}>{t.downloads.torrent.ip.note}</p>
      <div className={styles.bar}>
        <Button disabled={busy} onClick={() => void lookup()}>
          {t.downloads.torrent.ip.button}
        </Button>
        {ip ? (
          <span className={styles.hash} aria-live="polite" data-testid="torrent-ip">
            {ip}
          </span>
        ) : null}
        {failed ? <span role="alert">{t.downloads.torrent.ip.failed}</span> : null}
      </div>
    </div>
  );
}
