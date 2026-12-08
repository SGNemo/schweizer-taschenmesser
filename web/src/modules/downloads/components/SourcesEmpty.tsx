import { Link } from 'react-router';
import { Button, HelpHint, Icon, type IconName } from '@/ui';
import { tDownloads } from '@/strings.downloads';
import { DownloadsEmpty } from './DownloadsEmpty';
import styles from './SourcesEmpty.module.css';

interface Way {
  id: 'browser' | 'phone' | 'torrent';
  icon: IconName;
  title: string;
  help: string;
  to?: string;
  action: string;
}

/** „Zum Schalter“: the BitTorrent tile below the empty state, scrolled to and its switch focused. */
function toTorrentTile(id: string) {
  const tile = document.getElementById(id);
  if (!tile) return;
  tile.scrollIntoView({ block: 'center' });
  const toggle =
    tile.querySelector<HTMLElement>('[role="switch"]') ?? tile.querySelector<HTMLElement>('input');
  toggle?.focus({ preventScroll: true });
}

/**
 * The empty Eingang (L1, P8): the three ways a file arrives as three tiles – an icon, a name and its help behind a
 * „?“, no paragraph. Browser and phone lead to their module; BitTorrent is switched on in its tile below. Pasting an
 * address is the quiet fourth way, in the head's ⋯ and here as one button.
 */
export function SourcesEmpty({
  onPaste,
  torrentTile,
}: {
  onPaste: () => void;
  torrentTile: string;
}) {
  const s = tDownloads.empty;
  const ways: Way[] = [
    {
      id: 'browser',
      icon: 'globe',
      title: s.browser.title,
      help: s.browser.help,
      to: '/browser',
      action: s.browser.action,
    },
    {
      id: 'phone',
      icon: 'smartphone',
      title: s.phone.title,
      help: s.phone.help,
      to: '/exchange',
      action: s.phone.action,
    },
    {
      id: 'torrent',
      icon: 'network',
      title: s.torrent.title,
      help: s.torrent.help,
      action: s.torrent.action,
    },
  ];
  return (
    <DownloadsEmpty title={s.title}>
      <ul className={styles.ways}>
        {ways.map((w) => (
          <li key={w.id} className={styles.way} data-testid={`way-${w.id}`}>
            <span className={styles.plate} aria-hidden="true">
              <Icon name={w.icon} size={24} />
            </span>
            <span className={styles.name}>
              {w.title}
              <HelpHint text={w.help} label={s.help(w.title)} />
            </span>
            {w.to ? (
              <Link className={styles.go} to={w.to}>
                {w.action}
                <Icon name="chevronRight" size={16} />
              </Link>
            ) : (
              <button
                type="button"
                className={styles.go}
                onClick={() => toTorrentTile(torrentTile)}
              >
                {w.action}
                <Icon name="chevronDown" size={16} />
              </button>
            )}
          </li>
        ))}
      </ul>
      <Button onClick={onPaste}>
        <Icon name="link" size={18} />
        {tDownloads.actions.paste}
      </Button>
    </DownloadsEmpty>
  );
}
