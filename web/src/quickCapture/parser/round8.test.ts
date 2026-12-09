import { describe, expect, it } from 'vitest';
import { parseCapture } from './index';

// Wednesday, 2026-12-09, 10:00. Sentences from QA round 8 (docs/qa/round-8/PLAN.md, N3; T9-03).
const NOW = new Date(2026, 11, 9, 10, 0);
const parse = (text: string) => parseCapture(text, { now: NOW });

describe('no rests in the title (N3)', () => {
  it('„QA-Heute heute“: the day word inside a hyphenated name stays in the title', () => {
    const r = parse('QA-Heute heute');
    expect(r.type).toBe('todo');
    expect(r.fields.title).toBe('QA-Heute');
    expect(r.fields.date).toBe('2026-12-09');
  });

  it('„Präsentation fertig bis Freitag wichtig“: title, deadline Friday, high priority', () => {
    const r = parse('Präsentation fertig bis Freitag wichtig');
    expect(r.type).toBe('todo');
    expect(r.fields.title).toBe('Präsentation fertig');
    expect(r.fields.date).toBe('2026-12-11');
    expect(r.fields.deadline).toBe(true);
    expect(r.fields.priority).toBe(3);
  });

  it('keeps „wichtig“ in the title of a line that is no ToDo', () => {
    const r = parse('Meeting morgen 9 Uhr wichtig');
    expect(r.type).toBe('event');
    expect(r.fields.title).toBe('Meeting wichtig');
    expect(r.fields.priority).toBeUndefined();
  });

  it('keeps „wichtig“ in a sentence about it: „Das ist wichtig“', () => {
    expect(parse('Das ist wichtig').fields).toEqual({ title: 'Das ist wichtig' });
    expect(parse('Steuer ist dringend').fields.title).toBe('Steuer ist dringend');
  });

  it('a lone „Wichtig“ is the title, a hyphenated name next to a real day keeps both', () => {
    expect(parse('Wichtig').fields).toEqual({ title: 'Wichtig' });
    const r = parse('Heute-Show schauen morgen');
    expect(r.fields.title).toBe('Heute-Show schauen');
    expect(r.fields.date).toBe('2026-12-10');
  });
});
