import { useEffect, useState } from 'react';
import { useUiStore } from '@/stores/ui';
import { tAccounts } from '@/strings.accounts';
import { DoubleConfirmDialog } from '@/ui';
import { entryCount, resetVault } from '../vault';

/**
 * „Tresor zurücksetzen“: the one way out of a forgotten master password. It deletes, it never opens: the warning says
 * how many entries go (on every synced device) and that nothing brings them back; the app's double confirmation
 * (second, separate click after „Bist du sicher?“) guards the button. Afterwards the page shows the setup for a new
 * vault.
 */
export function ResetVaultDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [count, setCount] = useState<number>();
  useEffect(() => {
    if (!open) return;
    let live = true;
    void entryCount().then((n) => {
      if (live) setCount(n);
    });
    return () => {
      live = false;
    };
  }, [open]);
  const r = tAccounts.reset;
  return (
    <DoubleConfirmDialog
      open={open}
      onClose={onClose}
      title={r.title}
      confirmLabel={r.confirm}
      onConfirm={async () => {
        await resetVault();
        onClose();
        useUiStore.getState().toast(r.done);
      }}
    >
      <div data-testid="vault-reset-warning">
        <p>
          <strong>{r.noWayBack}</strong>
        </p>
        {count === undefined ? null : <p>{r.entries(count)}</p>}
        <p>{r.biometric}</p>
        <p>{r.next}</p>
      </div>
    </DoubleConfirmDialog>
  );
}
