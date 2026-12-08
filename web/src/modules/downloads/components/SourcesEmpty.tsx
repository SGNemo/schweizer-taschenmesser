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
  action?: string;
}

/**
 * The empty Eingang (L1, P8): the three ways a file arrives as three tiles – an icon, a name and its help behind a
 * „?“, no paragraph. Browser and phone lead to their module; BitTorrent is switched on in its tile below. Pasting an
 * address is the quiet fourth way, in the head's ⋯ and here as one button.
 */
export function SourcesEmpty({ onPaste }: { onPaste: () => void }) {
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
    { id: 'torrent', icon: 'network', title: s.torrent.title, help: s.torrent.help },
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
            {w.to && w.action ? (
              <Link className={styles.go} to={w.to}>
                {w.action}
                <Icon name="chevronRight" size={16} />
              </Link>
            ) : null}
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
