/**
 * Package 5, rule 5: payment suggestions stay on the phone. They live only in the device-local `_meta` key
 * `finance.paymentSuggestions` – not in a backup, not in diagnostics, not in the full-text search, no `aiSchema`, no
 * data-API collection. "Not synced" and "no Local API" need no test of their own: `_meta` is never synced nor served
 * (only module tables are, `core/db/schema.ts` `syncedTableNames`; the line below pins that `_meta` is not one).
 */
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { buildSchemaText, buildSystemPrompt } from '@/core/ai/prompt';
import { aiSchemaOf } from '@/core/ai/scope';
import { searchEntries } from '@/core/ai/search/fulltext';
import { clearAll, ctxFor, seed, useFixedClock } from '@/core/ai/testing';
import { createBackup, serializeBackup } from '@/core/backup/backup';
import { apiCollections } from '@/core/dataapi/scope';
import { db } from '@/core/db/db';
import { setMeta } from '@/core/db/metaKv';
import { syncedTableNames } from '@/core/db/schema';
import { buildDiagnostics, renderDiagnostics } from '@/core/diagnostics/export';
import { allManifests } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import manifest from '../manifest';
import { SUGGESTIONS_KEY, type Suggestion } from '../notes/suggestions';

// Invented: a merchant no seed or fixture uses.
const MERCHANT = 'Zuckerbäckerei Schlehdorn';
const SUGGESTION: Suggestion = {
  id: 'sugg-1',
  app: 'wallet',
  amountMinor: 4321,
  currency: 'EUR',
  merchant: MERCHANT,
  day: '2026-09-28',
};

beforeEach(async () => {
  useFixedClock();
  await clearAll();
  await db.table('_meta').clear();
  await seed();
  await setMeta(SUGGESTIONS_KEY, [SUGGESTION]);
});
afterAll(() => setNow());

describe('payment suggestions never leave the device-local store', () => {
  it('are not in a backup', async () => {
    const text = serializeBackup(await createBackup(db));
    expect(text).not.toContain('Schlehdorn');
    expect(text).not.toContain('paymentSuggestions');
    expect(syncedTableNames(allManifests)).not.toContain('_meta');
  });

  it('are not in diagnostics', async () => {
    const text = renderDiagnostics(await buildDiagnostics());
    expect(text).not.toContain('Schlehdorn');
    expect(text).not.toContain('paymentSuggestions');
    expect(text).not.toContain('43,21');
  });

  it('are not searchable', async () => {
    const { manifests } = ctxFor();
    expect(await searchEntries('Schlehdorn', { manifests, database: db })).toEqual([]);
    expect(await searchEntries('Zuckerbäckerei', { manifests, database: db })).toEqual([]);
  });

  it('have no aiSchema and no data-API collection', () => {
    const schema = JSON.stringify(aiSchemaOf(manifest) ?? {});
    expect(schema).not.toMatch(/suggest|Vorschl|paymentNote|notification|Benachrichtigung/i);
    expect(buildSchemaText([manifest])).not.toMatch(/suggest|Vorschl|paymentNote/i);
    expect(buildSystemPrompt([manifest])).not.toMatch(/paymentSuggestions|Schlehdorn/);
    expect(apiCollections(manifest)).not.toContain('paymentSuggestions');
    expect(Object.keys(manifest.dataSchema.collections)).toEqual(
      expect.not.arrayContaining([expect.stringMatching(/suggest|note/i)]),
    );
  });
});
