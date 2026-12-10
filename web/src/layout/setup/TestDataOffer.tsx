import { useState } from 'react';
import { loadSeed } from '@/core/seed/load';
import { tDev } from '@/strings.dev';
import { Button } from '@/ui';
import { setTestDataLoading } from './testDataLoading';
import styles from './WelcomeCard.module.css';

/**
 * Dev-Preview only (lazy via `layout/devTools.ts`): the welcome card of an empty app offers test data
 * as a choice next to "Einrichtung starten" instead of filling the app by itself (A10, round 5).
 * While the rows are written the card stays and counts like the loader in Settings → Entwickler; once
 * every module is filled the seed banner says so and the card goes (QA 8, R2).
 */
export default function TestDataOffer() {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string>();
  const [failed, setFailed] = useState(false);
  return (
    <div className={styles.hint} data-testid="welcome-testdata-offer">
      <p className={styles.text}>{tDev.offer.hint}</p>
      <Button
        disabled={busy}
        data-testid="welcome-testdata"
        onClick={async () => {
          setBusy(true);
          setFailed(false);
          // Every 500 rows and the last one, like the loader in Settings → Entwickler (no flood of updates).
          let shown = 0;
          setTestDataLoading(true);
          try {
            await (
              await loadSeed?.()
            )?.autoFillIfEmpty(undefined, {
              asked: true,
              onProgress: (done, total) => {
                if (shown > 0 && done - shown < 500 && done !== total) return;
                shown = done;
                setProgress(tDev.load.busy(done, total));
              },
              onRowsWritten: () => setTestDataLoading(false),
            });
          } catch (e) {
            console.warn('[seed] test data not loaded', e);
            setFailed(true);
          } finally {
            setTestDataLoading(false);
            setBusy(false);
            setProgress(undefined);
          }
        }}
      >
        {busy ? (progress ?? tDev.offer.busy) : tDev.offer.button}
      </Button>
      {failed ? (
        <p className={styles.text} role="alert">
          {tDev.load.error}
        </p>
      ) : null}
    </div>
  );
}
