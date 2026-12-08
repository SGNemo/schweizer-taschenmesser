// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { noteRunningBuild } from './lastBuild';

beforeEach(async () => {
  await db.table('_meta').delete('changelog.builds');
});

describe('noteRunningBuild', () => {
  it('returns undefined on the first run', async () => {
    expect(await noteRunningBuild(100)).toBeUndefined();
  });
  it('returns the build that ran before after an update, and stays put on a repeat', async () => {
    await noteRunningBuild(100);
    expect(await noteRunningBuild(105)).toBe(100);
    expect(await noteRunningBuild(105)).toBe(100);
    expect(await noteRunningBuild(105)).toBe(100);
  });
  it('follows a chain of updates', async () => {
    await noteRunningBuild(100);
    await noteRunningBuild(105);
    expect(await noteRunningBuild(110)).toBe(105);
  });
  it('forgets the previous build after a downgrade', async () => {
    await noteRunningBuild(105);
    expect(await noteRunningBuild(100)).toBeUndefined();
    expect(await noteRunningBuild(100)).toBeUndefined();
  });
  it('ignores a corrupt stored value', async () => {
    await db.table('_meta').put({ key: 'changelog.builds', value: 'junk' });
    expect(await noteRunningBuild(7)).toBeUndefined();
    expect(await noteRunningBuild(9)).toBe(7);
  });
});
