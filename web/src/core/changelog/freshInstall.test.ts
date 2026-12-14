import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { markChangelogReadOnFreshInstall } from './freshInstall';
import { isUnread, loadSeen } from './seen';
import { newToken, selectChangelog } from './select';
import type { ChangelogData } from './types';

const entry = {
  type: 'added' as const,
  area: 'app',
  breaking: false,
  highlight: false,
  de: 'd',
  en: 'e',
};
const data: ChangelogData = {
  areas: {},
  versions: [
    { version: '1.0.0', date: '2026-11-10', entries: [entry] },
    { version: '1.1.0', date: '2026-12-01', entries: [entry] },
  ],
};
let running = '1.0.0';
vi.mock('./load', () => ({ loadChangelog: async () => data }));
vi.mock('@/core/platform', () => ({
  getPlatform: () => ({ app: { version: async () => running } }),
}));

const token = (version: string) => newToken(selectChangelog(data, version));

beforeEach(async () => {
  running = '1.0.0';
  await db.table('_meta').clear();
});

describe('QA 8 R3: "Neu" only after an update', () => {
  it('a fresh installation has read the changes of the build it starts with; the next update is new', async () => {
    await markChangelogReadOnFreshInstall(true);
    expect(isUnread(await loadSeen(), token('1.0.0'))).toBe(false);
    // The update to 1.1.0 is not a fresh start: its changes stay unread until opened.
    running = '1.1.0';
    await markChangelogReadOnFreshInstall(false);
    expect(isUnread(await loadSeen(), token('1.1.0'))).toBe(true);
  });

  it('an installation with data keeps its unread changes', async () => {
    await markChangelogReadOnFreshInstall(false);
    expect(await loadSeen()).toEqual([]);
  });
});
