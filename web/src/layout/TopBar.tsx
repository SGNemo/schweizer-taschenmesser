import { Link, useLocation } from 'react-router';
import { isDevBuild } from '@/core/update/buildInfo';
import { t } from '@/strings';
import { useUiStore } from '@/stores/ui';
import { Badge, Button, Icon, Logo, Wordmark } from '@/ui';
import { useClockOn } from '@/core/settings/clock';
import { FocusIndicator } from './FocusIndicator';
import { LogoClock } from './LogoClock';
import { quickAddTypeForPath } from './quickAddType';
import { NotificationBell } from './NotificationBell';
import { RemoteChip } from './RemoteChip';
import { SyncBadge } from './SyncBadge';
import { useTopbarCollapse } from './useTopbarCollapse';
import styles from './TopBar.module.css';

/**
 * Search, the neutral "Neu" (quick capture; the filled action of a screen is the module's, Identity 4.0 rule 4),
 * tools and sync; the logo only shows where there is no sidebar.
 */
export function TopBar() {
  const setPaletteOpen = useUiStore((s) => s.setPaletteOpen);
  const setQuickAddOpen = useUiStore((s) => s.setQuickAddOpen);
  const { pathname } = useLocation();
  const openTools = useUiStore((s) => s.openTools);
  const { collapsed, instant, focusProps } = useTopbarCollapse();
  const clockOn = useClockOn();
  return (
    <header
      className={styles.topbar}
      data-topbar
      data-collapsed={collapsed ? 'true' : undefined}
      data-instant={instant ? 'true' : undefined}
      {...focusProps}
    >
      <Link to="/" className={`${styles.brand} ${styles.phoneOnly}`} aria-label={t.nav.homeAria}>
        <span className={styles.wordmark}>
          <Wordmark height={32} title={t.appName} />
        </span>
        <span className={styles.mark}>
          <Logo tile title={t.appName} />
        </span>
      </Link>
      {clockOn ? (
        <span className={styles.phoneOnly}>
          <LogoClock variant="bar" />
        </span>
      ) : null}
      <button type="button" className={styles.searchBtn} onClick={() => setPaletteOpen(true)}>
        <Icon name="search" size={18} />
        <span className={styles.searchLabel}>{t.actions.search}</span>
        <kbd className={`${styles.kbd} ${styles.desktopOnly}`}>{t.palette.hint}</kbd>
      </button>
      <FocusIndicator />
      {isDevBuild() ? (
        <span className={styles.devBadge} title={t.devPreview.badgeTitle} data-testid="dev-badge">
          <Badge tone="warning">{t.devPreview.badge}</Badge>
        </span>
      ) : null}
      <Button
        variant="secondary"
        className={`${styles.create} ${styles.desktopOnly}`}
        aria-label={t.nav.createAria}
        onClick={() => setQuickAddOpen(true, quickAddTypeForPath(pathname))}
      >
        <Icon name="plus" size={18} />
        {t.nav.create}
      </Button>
      <button
        type="button"
        className={styles.tools}
        aria-label={t.tools.open}
        title={t.tools.open}
        onClick={() => openTools()}
      >
        <Icon name="wrench" />
        <span className={styles.desktopOnly}>{t.nav.tools}</span>
      </button>
      <RemoteChip />
      <NotificationBell />
      <SyncBadge />
    </header>
  );
}
