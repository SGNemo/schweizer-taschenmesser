import { describe, expect, it } from 'vitest';
import type { Stored } from '@/core/db/types';
import {
  agentDefaults,
  autoTitle,
  CONTEXT_NOT_REPEATED,
  exportMarkdown,
  expiredThreads,
  inputCharsOf,
  toTurns,
} from '../logic';
import type { Message, Thread } from '../schema';

const msg = (id: string, role: 'user' | 'assistant', content: string, at: number, extra = {}) =>
  ({ id, threadId: 't', role, content, createdAt: at, updatedAt: at, ...extra }) as Stored<Message>;

describe('chat logic', () => {
  it('builds strictly alternating turns that start and end with the user', () => {
    const turns = toTurns(
      [
        msg('0', 'assistant', 'orphan', 1),
        msg('1', 'user', 'a', 2),
        msg('2', 'user', 'b', 3),
        msg('3', 'assistant', 'c', 4),
        msg('4', 'user', 'd', 5),
        msg('5', 'assistant', 'unanswered tail', 6),
      ],
      'local',
    );
    expect(turns.map((t) => t.role)).toEqual(['user', 'assistant', 'user']);
    expect(turns[0]!.content).toBe('a\n\nb');
  });

  it('puts attached data before the question', () => {
    const [turn] = toTurns(
      [msg('1', 'user', 'Wie viel?', 1, { context: '- Miete: 900 €', contextEngine: 'local' })],
      'local',
    );
    expect(turn!.content).toContain('- Miete: 900 €');
    expect(turn!.content.endsWith('Frage: Wie viel?')).toBe(true);
  });

  it('only the last question carries its attached data; earlier ones carry a fixed marker and no data', () => {
    const turns = toTurns(
      [
        msg('1', 'user', 'Erste Frage', 1, { context: 'GEHEIME PLANDATEN' }),
        msg('2', 'assistant', 'Antwort', 2),
        msg('3', 'user', 'Zweite Frage', 3, { context: 'NEUE DATEN' }),
      ],
      'local',
    );
    expect(turns).toHaveLength(3);
    expect(turns[0]!.content).toBe(`Erste Frage\n\n${CONTEXT_NOT_REPEATED}`);
    expect(turns[0]!.content).not.toContain('GEHEIME PLANDATEN');
    expect(turns[2]!.content).toContain('NEUE DATEN');
    expect(turns[2]!.content.endsWith('Frage: Zweite Frage')).toBe(true);
  });

  it('a later question without data leaves the earlier attachment out too, and a plain one gets no marker', () => {
    const turns = toTurns(
      [
        msg('1', 'user', 'Erste Frage', 1, { context: 'GEHEIME PLANDATEN' }),
        msg('2', 'assistant', 'Antwort', 2),
        msg('3', 'user', 'Und morgen?', 3),
      ],
      'local',
    );
    expect(turns.map((t) => t.content).join('\n')).not.toContain('GEHEIME PLANDATEN');
    expect(turns[2]!.content).toBe('Und morgen?');
    expect(toTurns([msg('1', 'user', 'Nur Frage', 1)], 'local')[0]!.content).toBe('Nur Frage');
  });

  it('inputCharsOf counts the same last question as toTurns, also when stored order and time order differ', () => {
    // Stored newest first: the array order must not decide which question is „the last“.
    const messages = [
      msg('q2', 'user', 'Neue Frage', 3, { context: 'NEUE DATEN', contextEngine: 'router' }),
      msg('a1', 'assistant', 'Antwort', 2),
      msg('q1', 'user', 'Alte Frage', 1, { context: 'ALTE DATEN LANG', contextEngine: 'router' }),
    ];
    const turns = toTurns(messages, 'router');
    expect(turns[2]!.content).toContain('NEUE DATEN');
    expect(turns[0]!.content).not.toContain('ALTE DATEN');
    const chars = inputCharsOf('sys', messages, turns, 'router');
    expect(chars.attachments).toBe('NEUE DATEN'.length);
    expect(chars.question).toBe('Neue Frage'.length);
    expect(chars.system + chars.history + chars.attachments + chars.question).toBe(
      'sys'.length + turns.reduce((n, t) => n + t.content.length, 0),
    );
    // For the other engine neither counts the data, and the turns carry none.
    const local = toTurns(messages, 'local');
    expect(local.map((t) => t.content).join('\n')).not.toContain('NEUE DATEN');
    expect(inputCharsOf('sys', messages, local, 'local').attachments).toBe(0);
    expect(inputCharsOf('sys', messages, local, 'local').question).toBe('Neue Frage'.length);
  });

  it('shortens the automatic title at a word', () => {
    expect(autoTitle('Kurz')).toBe('Kurz');
    const long = autoTitle(
      'Wie plane ich eine Woche mit drei Terminen und einem Einkauf im Herbst?',
    );
    expect(long.length).toBeLessThanOrEqual(45);
    expect(long.endsWith('…')).toBe(true);
  });

  it('exports Markdown without attached data', () => {
    const md = exportMarkdown(
      { title: 'Test' },
      [msg('1', 'user', 'Frage', 1, { context: 'GEHEIM' }), msg('2', 'assistant', 'Antwort', 2)],
      { user: 'Du', assistant: 'KI' },
    );
    expect(md).toContain('# Test');
    expect(md).toContain('**Du**');
    expect(md).toContain('Antwort');
    expect(md).not.toContain('GEHEIM');
  });

  it('expires only old unpinned chats', () => {
    const t = (id: string, updatedAt: number, pinned = false) =>
      ({ id, updatedAt, pinned }) as Stored<Thread>;
    const day = 86_400_000;
    const now = 100 * day;
    expect(
      expiredThreads([t('old', 0), t('pinned', 0, true), t('new', 99 * day)], 30, now).map(
        (x) => x.id,
      ),
    ).toEqual(['old']);
    expect(expiredThreads([t('old', 0)], 0, now)).toEqual([]);
  });
});

describe('message order', () => {
  it('puts a question before its answer when they share a millisecond', () => {
    const turns = toTurns([msg('a', 'assistant', 'A', 5), msg('q', 'user', 'Q', 5)], 'local');
    expect(turns).toEqual([{ role: 'user', content: 'Q' }]);
  });
});

describe('agentDefaults', () => {
  it("turns the module settings into a new chat's agent options", () => {
    expect(agentDefaults({ defaultEffort: 'high', defaultLength: '4096' })).toEqual({
      effort: 'high',
      maxTokens: 4096,
    });
    expect(agentDefaults({ defaultEffort: '', defaultLength: '' })).toEqual({});
    expect(agentDefaults(undefined)).toEqual({});
    expect(agentDefaults({ defaultEffort: 'bogus' })).toEqual({});
  });
});
