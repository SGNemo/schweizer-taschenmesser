import { describe, expect, it } from 'vitest';
import { availableManifests } from '@/core/modules/available';
import { t } from '@/strings';

describe('collection labels', () => {
  it('has a catalog entry for every collection with an AI schema', () => {
    const labels = t.ai.collectionLabels as Record<string, string>;
    const missing = availableManifests().flatMap((m) =>
      Object.keys(m.aiSchema?.collections ?? {})
        .filter((c) => !labels[`${m.id}.${c}`])
        .map((c) => `${m.id}.${c}`),
    );
    expect(missing).toEqual([]);
  });
});
