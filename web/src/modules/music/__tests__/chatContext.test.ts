import { describe, expect, it, vi } from 'vitest';
import type { ConnectorContext, NowPlayingSource } from '@/core/connectors/types';
import { musicText, readMusic } from '../chatContext';

const source = (): NowPlayingSource => ({
  read: vi.fn(() =>
    Promise.resolve({ title: 'Song A', artist: 'Band', album: 'Album', playing: true }),
  ),
  control: vi.fn(() => Promise.resolve()),
  recent: vi.fn(() =>
    Promise.resolve([{ kind: 'track' as const, id: 't1', name: 'Song B', subtitle: 'Künstlerin' }]),
  ),
  playlists: vi.fn(() => Promise.resolve([{ id: 'p1', name: 'Laufen' }])),
});
const ctx = {} as ConnectorContext;

describe('music chat context', () => {
  it('reads only what the connection has switched on, never controls', async () => {
    const s = source();
    const parts = await readMusic(s, ctx, ['show']);
    expect(parts.recent).toBeNull();
    expect(parts.playlists).toBeNull();
    expect(s.recent).not.toHaveBeenCalled();
    expect(s.playlists).not.toHaveBeenCalled();
    expect(s.control).not.toHaveBeenCalled();
    expect(musicText(parts, 2000).text).toBe('Läuft gerade: Song A – Band (Album)');
  });

  it('now, the last songs and playlist names; a failed reading is left out', async () => {
    const s = source();
    s.playlists = vi.fn(() => Promise.reject(new Error('offline')));
    const parts = await readMusic(s, ctx, ['show', 'history', 'playlists']);
    const { text } = musicText(parts, 2000);
    expect(text).toBe(
      'Läuft gerade: Song A – Band (Album)\nZuletzt gespielt:\n- Song B – Künstlerin',
    );
    expect(text).not.toContain('t1');
  });

  it('many playlists: a count; over the budget: lines dropped', () => {
    const playlists = Array.from({ length: 20 }, (_, i) => ({ id: `p${i}`, name: `Liste ${i}` }));
    expect(musicText({ now: undefined, recent: null, playlists }, 2000).text).toContain(
      '(+ 5 weitere)',
    );
    const small = musicText({ now: undefined, recent: null, playlists }, 30);
    expect(small).toEqual({ text: 'Läuft gerade: nichts', dropped: '1 Zeilen' });
  });
});
