import { describe, expect, it } from 'vitest';
import type { MailFinding } from '@/core/connectors/types';
import { mailCandidates } from './mail';

const finding = (over: Partial<MailFinding>): MailFinding => ({
  kind: 'invoice',
  ref: 'gmail:1',
  title: 'Stadtwerke',
  mailDate: '2026-12-01',
  ...over,
});

describe('mailCandidates', () => {
  it('builds one kind, adds ref and the source note, counts skipped findings', () => {
    const input = {
      kind: 'connector' as const,
      findings: [
        finding({ url: 'https://mail.example.test/1', amountMinor: 1200 }),
        finding({ ref: 'gmail:2' }),
        finding({ kind: 'event', ref: 'gmail:3' }),
      ],
    };
    const notes: (string | undefined)[] = [];
    const { candidates, skipped } = mailCandidates(input, 'invoice', (f, note) => {
      notes.push(note);
      if (f.amountMinor === undefined) return 'skip';
      return { collection: 'invoice', data: { note }, label: f.title, dedupeKey: f.ref };
    });
    expect(candidates).toHaveLength(1);
    expect(candidates[0]!.ref).toBe('gmail:1');
    expect(notes[0]).toContain('https://mail.example.test/1');
    expect(notes[1]).toBeUndefined();
    expect(skipped).toBe(1);
  });

  it('ignores findings the module drops and input that is not from a connector', () => {
    const input = { kind: 'connector' as const, findings: [finding({})] };
    expect(mailCandidates(input, 'invoice', () => null)).toEqual({ candidates: [], skipped: 0 });
    expect(mailCandidates({ kind: 'text', text: 'x' }, 'invoice', () => 'skip')).toEqual({
      candidates: [],
      skipped: 0,
    });
  });
});
