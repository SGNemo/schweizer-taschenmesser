import { describe, expect, it } from 'vitest';
import manifest from '../manifest';

/** What someone reads is personal: the assistant gets no schema for feeds (decision 2026-11-04, kept 2026-12-07). */
describe('feeds: no aiSchema on purpose', () => {
  it('has no aiSchema (so no assistant actions either)', () => {
    expect(manifest.aiSchema).toBeUndefined();
  });

  it('keeps the module out of the assistant context contributions', () => {
    expect(manifest.contributions?.chatContext).toBeUndefined();
  });
});
