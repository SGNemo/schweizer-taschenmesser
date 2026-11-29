// @vitest-environment jsdom
/** The panorama's aurora follows the music card's stored reading at once (no second poller). */
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeStoredNow } from '@/core/connectors/nowPlaying';
import { now } from '@/core/time/now';
import useAuroraVars from '../pictureVars';

vi.mock('../useNowPlaying', () => ({ def: undefined, useNowPlayingAvailable: () => true }));
vi.mock('../useCover', () => ({
  COVER_PX: { widget: 56 },
  coverFor: (item: { coverUrl?: string } | undefined) => item?.coverUrl,
  useCover: (_ctx: unknown, url: string | undefined) => (url ? `blob:${url}` : undefined),
}));
vi.mock('@/ui/identity', () => ({
  useCoverTone: (src: string | undefined) => (src ? { r: 176, g: 79, b: 214 } : undefined),
}));

const reading = (playing: boolean) => ({
  title: 'Beispiel-Lied',
  artist: 'Beispiel-Band',
  playing,
  coverUrl: 'https://i.scdn.co/image/beispiel',
});

afterEach(() => localStorage.clear());

describe('useAuroraVars', () => {
  it('follows play and pause as soon as the card stores its reading', () => {
    const { result } = renderHook(() => useAuroraVars());
    expect(result.current).toBeNull();
    act(() => writeStoredNow(reading(true), now()));
    expect(result.current).toEqual({ aurora: [176, 79, 214] });
    act(() => writeStoredNow(reading(false), now()));
    expect(result.current).toBeNull();
    act(() => writeStoredNow(reading(true), now()));
    act(() => writeStoredNow(undefined, now()));
    expect(result.current).toBeNull();
  });
  it('ignores a reading that went stale', () => {
    writeStoredNow(reading(true), now() - 10 * 60_000);
    const { result } = renderHook(() => useAuroraVars());
    expect(result.current).toBeNull();
  });
});
