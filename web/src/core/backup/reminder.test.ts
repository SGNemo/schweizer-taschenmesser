import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TaschenmesserDB } from '@/core/db/db';
import { createTestDb } from '@/test-utils';
import { recordFileBackup } from './lastBackup';
import {
  BACKUP_REMIND_DAYS,
  backupReminderDue,
  loadBackupReminderState,
  type BackupReminderInput,
} from './reminder';

const DAY = 24 * 60 * 60 * 1000;
const START = 1_000_000_000_000;
const base: BackupReminderInput = {
  enabled: true,
  native: false,
  syncOn: false,
  hasEntries: true,
  since: START,
  last: undefined,
  at: START + BACKUP_REMIND_DAYS * DAY,
};

describe('backup reminder rule', () => {
  it('is due in the browser after two weeks of entries without any backup', () => {
    expect(backupReminderDue(base)).toBe(true);
    expect(backupReminderDue({ ...base, at: base.at - 1 })).toBe(false);
  });

  it('counts from the last good backup', () => {
    const last = { at: START + 10 * DAY, ok: true, kind: 'file' } as const;
    expect(backupReminderDue({ ...base, last })).toBe(false);
    expect(backupReminderDue({ ...base, last, at: last.at + BACKUP_REMIND_DAYS * DAY })).toBe(true);
  });

  it('never shows with the switch off, in the apps, with sync, without entries or before the first entry', () => {
    expect(backupReminderDue({ ...base, enabled: false })).toBe(false);
    expect(backupReminderDue({ ...base, native: true })).toBe(false);
    expect(backupReminderDue({ ...base, syncOn: true })).toBe(false);
    expect(backupReminderDue({ ...base, hasEntries: false })).toBe(false);
    expect(backupReminderDue({ ...base, since: undefined })).toBe(false);
  });
});

describe('backup reminder state', () => {
  let database: TaschenmesserDB;
  beforeEach(async () => {
    database = createTestDb();
    await database.open();
  });
  afterEach(async () => {
    database.close();
    await database.delete();
  });

  it('stores the first moment with entries once and keeps it', async () => {
    expect((await loadBackupReminderState(false, database, 5)).since).toBeUndefined();
    expect((await loadBackupReminderState(true, database, 10)).since).toBe(10);
    expect((await loadBackupReminderState(true, database, 99)).since).toBe(10);
  });

  it('reads the last backup', async () => {
    await recordFileBackup(database, 42);
    expect((await loadBackupReminderState(true, database, 50)).last).toEqual({
      at: 42,
      ok: true,
      kind: 'file',
    });
  });
});
