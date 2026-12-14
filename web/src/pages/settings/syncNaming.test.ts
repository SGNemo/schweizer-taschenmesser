import { describe, expect, it } from 'vitest';
import { tSync } from '@/strings.sync';
import { tSettingsConnect } from '@/strings.settingsConnect';

describe('one word per thing in Sync & Backup (D12)', () => {
  it('the server step names the token like its field', () => {
    expect(tSettingsConnect.get().sync.stepServerHint).toContain(tSync.token);
  });
});
