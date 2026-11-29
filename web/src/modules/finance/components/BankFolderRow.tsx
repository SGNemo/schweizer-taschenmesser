/**
 * "Ordner für Bank-Exporte" (finance & saving package 4b, COPY §7, mockup p3-import-states §9): desktop only, off by
 * default (no folder). "Ordner wählen" opens the system dialog (Rust); a refused folder says why under the row and
 * nothing is stored; a chosen folder is named, with "Ordner nicht mehr beobachten" beside it and the note that files
 * already there are not read. The folder path lives in Rust's config file, never in the settings.
 */
import { useId, useState } from 'react';
import { getPlatform } from '@/core/platform';
import { t } from '@/strings';
import { Button, Icon, SettingRow } from '@/ui';
import { chooseFolder, forgetFolder, useBankFolder } from '../intake/folderWatch';
import styles from './BankFolderRow.module.css';

export default function BankFolderRow() {
  const i = t.finance.import;
  const { folder, gone } = useBankFolder();
  const [refused, setRefused] = useState(false);
  const [busy, setBusy] = useState(false);
  const noteId = useId();
  if (!getPlatform().bankFolder?.supported) return null;

  const choose = async () => {
    setBusy(true);
    try {
      setRefused((await chooseFolder()) === 'refused');
    } finally {
      setBusy(false);
    }
  };
  const stop = async () => {
    await forgetFolder();
    // The row itself shows it is off again; no toast (Rust cannot take the folder back without the dialog).
    setRefused(false);
  };
  const note = refused ? i.folderRefused : folder ? (gone ? i.folderGone : i.folderExisting) : '';

  return (
    <div className={styles.wrap}>
      <SettingRow
        id="module-finance--bankFolder"
        label={i.folder}
        // A long path may break after each separator (no overflow at 320 px; the buttons keep their words).
        description={folder ? folder.replace(/([\\/])/g, '$1\u200b') : i.folderHint}
      >
        <span className={styles.acts}>
          {folder ? null : <span className={styles.muted}>{t.ui.off}</span>}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void choose()}
            disabled={busy}
            aria-describedby={note ? noteId : undefined}
          >
            <Icon name="folder" size={20} />
            {i.folderChoose}
          </Button>
          {folder ? (
            <Button variant="ghost" size="sm" onClick={() => void stop()}>
              {i.folderOff}
            </Button>
          ) : null}
        </span>
      </SettingRow>
      {/* Exists before any message, so a refusal is announced once (A11Y §7: bound to the control). */}
      <p id={noteId} className={styles.note} aria-live="polite" data-testid="bank-folder-note">
        {note ? (
          <>
            <Icon name="info" size={16} />
            {note}
          </>
        ) : null}
      </p>
    </div>
  );
}
