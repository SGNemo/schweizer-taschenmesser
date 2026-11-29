/**
 * "Ordner für Bank-Exporte" (finance & saving package 4b, COPY §7): desktop only, off by default (no folder). "Ordner
 * wählen" opens the system dialog (Rust); a refused folder says why and nothing is stored; a chosen folder is named
 * with "Ordner nicht mehr beobachten" beside it. The folder path lives in Rust's config file, never in the settings.
 */
import { useState } from 'react';
import { getPlatform } from '@/core/platform';
import { t } from '@/strings';
import { Button, SettingRow } from '@/ui';
import { useUiStore } from '@/stores/ui';
import { chooseFolder, forgetFolder, useBankFolder } from '../intake/folderWatch';
import styles from './BankFolderRow.module.css';

export default function BankFolderRow() {
  const i = t.finance.import;
  const { folder, gone } = useBankFolder();
  const [refused, setRefused] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useUiStore((s) => s.toast);
  if (!getPlatform().bankFolder?.supported) return null;

  const choose = async () => {
    setBusy(true);
    try {
      const answer = await chooseFolder();
      setRefused(answer === 'refused');
    } finally {
      setBusy(false);
    }
  };
  const stop = async () => {
    await forgetFolder();
    setRefused(false);
    toast(i.folderStopped);
  };
  const description = folder
    ? `${folder} · ${gone ? i.folderGone : i.folderExisting}`
    : i.folderHint;

  return (
    <SettingRow id="module-finance--bankFolder" label={i.folder} description={description}>
      <span className={styles.acts}>
        <Button variant="secondary" size="sm" onClick={() => void choose()} disabled={busy}>
          {i.folderChoose}
        </Button>
        {folder ? (
          <Button variant="ghost" size="sm" onClick={() => void stop()}>
            {i.folderOff}
          </Button>
        ) : null}
      </span>
      <span className={styles.why} aria-live="polite" data-testid="bank-folder-why">
        {refused ? i.folderRefused : ''}
      </span>
    </SettingRow>
  );
}
