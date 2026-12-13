import { describe, expect, it } from 'vitest';
import { availableManifests } from '@/core/modules/available';
import { t } from '@/strings';
import { aiSchemaOf, loadAiSchemas } from '@/core/ai/scope';

describe('collection labels', () => {
  it('has a catalog entry for every collection with an AI schema', async () => {
    await loadAiSchemas(availableManifests());
    const labels = t.ai.collectionLabels as Record<string, string>;
    const missing = availableManifests().flatMap((m) =>
      Object.keys(aiSchemaOf(m)?.collections ?? {})
        .filter((c) => !labels[`${m.id}.${c}`])
        .map((c) => `${m.id}.${c}`),
    );
    expect(missing).toEqual([]);
  });
});
