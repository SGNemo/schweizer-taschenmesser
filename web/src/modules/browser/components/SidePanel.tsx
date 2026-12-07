import { useEffect, useRef, type ReactNode } from 'react';
import { Icon, IconButton } from '@/ui';
import styles from '../routes/BrowserPage.module.css';
import { tBrowser } from '@/strings.browser';

/** The id the "⋯" button points at (`aria-controls`). */
export const SIDE_PANEL_ID = 'browser-side-panel';

/**
 * The browser's side panel: a region docked beside the page (never over it: the web page is a native
 * view nothing of Nemo can be drawn on). A head with the view's title, „Zurück" in a sub view and a
 * close button; the body scrolls. Every change of view moves the focus to the head's title.
 */
export function SidePanel({
  title,
  viewKey,
  onBack,
  onClose,
  children,
}: {
  title: string;
  /** Changes with the view shown: the focus moves to the new title. */
  viewKey: string;
  /** Back to the menu (sub views only). */
  onBack?: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [viewKey]);
  return (
    <section id={SIDE_PANEL_ID} className={styles.side} aria-labelledby={`${SIDE_PANEL_ID}-title`}>
      <div className={styles.sideHead}>
        {onBack ? (
          <IconButton label={tBrowser.menu.backToMenu} onClick={onBack}>
            <Icon name="chevronLeft" />
          </IconButton>
        ) : null}
        <h2 id={`${SIDE_PANEL_ID}-title`} ref={heading} tabIndex={-1} className={styles.sideTitle}>
          {title}
        </h2>
        <IconButton label={tBrowser.menu.close} onClick={onClose}>
          <Icon name="close" />
        </IconButton>
      </div>
      <div className={styles.sideBody}>{children}</div>
    </section>
  );
}
