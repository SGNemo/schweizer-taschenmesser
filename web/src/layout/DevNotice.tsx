import { useState } from 'react';
import { isDevBuild } from '@/core/update/buildInfo';
import { t } from '@/strings';
import { Button } from '@/ui';
import styles from './DevNotice.module.css';

/** Per browser session (tab): a reload or another page does not bring the notice back; a new session does. */
export const DEV_NOTICE_KEY = 'tm-dev-notice-seen';

/** Whether this session still has to show the notice; marks it shown at the same time (StrictMode-safe: same answer twice). */
let decided: boolean | undefined;
export function takeDevNotice(storage: Pick<Storage, 'getItem' | 'setItem'> | undefined): boolean {
  if (decided !== undefined) return decided;
  try {
    decided = storage?.getItem(DEV_NOTICE_KEY) !== '1';
    storage?.setItem(DEV_NOTICE_KEY, '1');
  } catch {
    // Storage blocked: show it once per start, as before.
    decided = true;
  }
  return decided;
}

/** Tests only. */
export const resetDevNotice = (): void => {
  decided = undefined;
};

const sessionStore = (): Storage | undefined => {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
};

/**
 * Dev-Preview builds say what they are once per session (QA round 7, X1): a line in the flow under the top bar, never
 * over the content, with one button to close it. Afterwards only the „Dev“ badge in the top bar remains.
 */
export function DevNotice({ dev = isDevBuild() }: { dev?: boolean }) {
  const [open, setOpen] = useState(() => dev && takeDevNotice(sessionStore()));
  if (!open) return null;
  return (
    <div className={styles.notice} role="status" data-testid="dev-notice">
      <span className={styles.text}>{t.devPreview.notice}</span>
      <Button
        variant="ghost"
        onClick={() => {
          // Closed stays closed for this start too: the shell remounts the line after the cockpit or a focus page.
          decided = false;
          setOpen(false);
        }}
      >
        {t.actions.close}
      </Button>
    </div>
  );
}
