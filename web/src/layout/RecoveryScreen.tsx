import { t } from '@/strings';
import { useRef, useState } from 'react';
import { scrub } from '@/core/diagnostics/errorLog';
import { reportBug } from '@/core/diagnostics/report';
import { dumpDb, repairDb, replaceWithEmptyDb, type DbProblem } from '@/core/db/health';
import { keepBrokenCopy, restoreIntoFreshDb } from '@/core/db/recovery';
import { NoReadAid } from '@/core/text/ReadableText';
import { tDiag } from '@/strings.diagnostics';
import { Button, Card, DoubleConfirmDialog, FileField, Logo, TextField } from '@/ui';
import styles from './RecoveryScreen.module.css';

/** Dexie repeats the error name inside its message; show the text after the last "<name>:" only. */
const shortMessage = (p: DbProblem): string => {
  const at = p.message.lastIndexOf(`${p.name}:`);
  return (at >= 0 ? p.message.slice(at + p.name.length + 1) : p.message).trim();
};

/**
 * Shown instead of the app when the local database cannot be opened or read. Every step that
 * changes something first asks for a copy of the defective state; nothing happens without it.
 */
export function RecoveryScreen({ problem }: { problem: DbProblem }) {
  const d = tDiag.use();
  const r = d.recovery;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | undefined>();
  const [pass, setPass] = useState('');
  const [needPass, setNeedPass] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const pending = useRef<string | undefined>(undefined);

  const copyMessage = (copy: 'cancelled' | 'read-failed') =>
    copy === 'read-failed' ? r.errors['read-failed'] : r.copyCancelled;

  const restart = () => void setTimeout(() => location.reload(), 600);

  async function safely(step: () => Promise<void>) {
    setBusy(true);
    setMessage(undefined);
    try {
      await step();
    } finally {
      setBusy(false);
    }
  }

  const repair = () =>
    safely(async () => {
      const copy = await keepBrokenCopy(await dumpDb());
      if (copy !== 'kept') return setMessage(copyMessage(copy));
      if (await repairDb()) return setMessage(r.repairFailed);
      setMessage(r.repairDone);
      restart();
    });

  const restore = (text: string, passphrase?: string) =>
    safely(async () => {
      const out = await restoreIntoFreshDb(text, passphrase);
      if (out.ok) {
        setMessage(r.repairDone);
        return restart();
      }
      if (out.reason === 'passphrase-required') setNeedPass(true);
      setMessage(r.errors[out.reason]);
    });

  async function onFile(f: File | undefined) {
    if (!f) return;
    pending.current = await f.text();
    setNeedPass(false);
    await restore(pending.current, pass || undefined);
  }

  async function resetEmpty() {
    const copy = await keepBrokenCopy(await dumpDb());
    if (copy !== 'kept') {
      setMessage(copyMessage(copy));
      return;
    }
    await replaceWithEmptyDb();
    location.reload();
  }

  return (
    <main className={styles.page}>
      <div className={styles.panel}>
        <div className={styles.head}>
          <Logo size={48} title={t.appName} />
          <h1>{r.title}</h1>
        </div>
        <p>{r.intro}</p>
        <NoReadAid>
          <p className={styles.detail} data-testid="recovery-detail">
            {r.details}: {problem.name}
            {problem.tables.length ? ` (${problem.tables.join(', ')})` : ''} –{' '}
            {scrub(shortMessage(problem))}
          </p>
        </NoReadAid>
        {message && (
          <p role="status" data-testid="recovery-message">
            {message}
          </p>
        )}
        <Card title={r.repair}>
          <p className={styles.hint}>{r.repairHint}</p>
          <Button variant="primary" disabled={busy} onClick={() => void repair()}>
            {r.repair}
          </Button>
        </Card>
        <Card title={r.restore}>
          <p className={styles.hint}>{r.restoreHint}</p>
          {needPass && (
            <TextField
              label={r.passphrase}
              type="password"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
            />
          )}
          {/* The card title already names the step: the field label is for screen readers only. */}
          <FileField
            id="recovery-file"
            label={r.restore}
            labelHidden
            accept=".json,application/json"
            disabled={busy}
            onFiles={(files) => void onFile(files[0])}
          />
          {needPass && (
            <div className={styles.row}>
              <Button disabled={busy || !pass} onClick={() => void restore(pending.current!, pass)}>
                {r.restore}
              </Button>
            </div>
          )}
        </Card>
        <Card title={r.reset}>
          <p className={styles.hint}>{r.resetHint}</p>
          <div className={styles.row}>
            <Button variant="danger" disabled={busy} onClick={() => setConfirm(true)}>
              {r.reset}
            </Button>
            <Button onClick={() => void reportBug(`${problem.name}: ${problem.message}`)}>
              {r.report}
            </Button>
          </div>
        </Card>
        <DoubleConfirmDialog
          open={confirm}
          onClose={() => setConfirm(false)}
          title={r.resetTitle}
          confirmLabel={r.resetConfirm}
          onConfirm={resetEmpty}
        >
          <p>{r.resetWarning}</p>
        </DoubleConfirmDialog>
      </div>
    </main>
  );
}
