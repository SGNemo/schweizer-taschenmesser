/**
 * The vault and today's plan (planner day room 4, L7): `planToday` carries a plan row's title, so the vault never
 * provides it – and the collector skips it even if a manifest set it. A guard of its own beside `exclusion.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { collectPlanToday } from '@/core/modules/contributions';
import manifest from '../manifest';

describe('the vault and `planToday`', () => {
  it('provides no today’s plan, and a forged provider on the vault is never called', async () => {
    expect(manifest.contributions ?? {}).not.toHaveProperty('planToday');
    let called = false;
    const forged = {
      ...manifest,
      contributions: {
        ...manifest.contributions,
        planToday: async () => ({
          default: async () => {
            called = true;
            return { rows: 1, routinesOpen: 0, next: { key: 'accounts:x', title: 'Geheim' } };
          },
        }),
      },
    };
    expect(await collectPlanToday([forged])).toBeUndefined();
    expect(called).toBe(false);
  });
});
