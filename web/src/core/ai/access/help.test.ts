import { describe, expect, it } from 'vitest';
import { HELP_TOPIC_IDS, HELP_TOPICS, helpText, MAX_HELP_CHARS } from './help';

describe('app help topics', () => {
  it('6–10 short topics', () => {
    expect(HELP_TOPIC_IDS.length).toBeGreaterThanOrEqual(6);
    expect(HELP_TOPIC_IDS.length).toBeLessThanOrEqual(10);
    for (const text of Object.values(HELP_TOPICS)) {
      expect(text.length).toBeGreaterThan(40);
      expect(text.length).toBeLessThanOrEqual(MAX_HELP_CHARS);
    }
  });

  it('unknown or inherited ids have no text', () => {
    expect(helpText('sync')).toBe(HELP_TOPICS.sync);
    expect(helpText('nope')).toBeUndefined();
    expect(helpText('toString')).toBeUndefined();
  });
});
