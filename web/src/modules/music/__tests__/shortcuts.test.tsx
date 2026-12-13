// @vitest-environment jsdom
import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { writeShortcutPrefs } from '@/core/keyboard/prefs';
import { settings as moduleSettings } from '../settings';
import { useShortcuts } from '../useShortcuts';
import type { NowPlayingHandle } from '../useNowPlaying';

function Host(props: {
  np: Partial<NowPlayingHandle>;
  enabled?: boolean;
  openSearch?: () => void;
  trackId?: string;
}) {
  useShortcuts(
    props.np as NowPlayingHandle,
    props.enabled ?? true,
    props.openSearch ?? (() => {}),
    props.trackId,
  );
  return <input aria-label="feld" />;
}

const handle = (over: Partial<NowPlayingHandle> = {}) => {
  const control = vi.fn(async (_command: string) => {});
  return {
    control,
    np: {
      canControl: true,
      current: { title: 't', artist: 'a', playing: true },
      run: async (fn: () => Promise<void>) => (await fn(), true),
      control,
      ...over,
    } as Partial<NowPlayingHandle>,
  };
};

describe('music keyboard shortcuts', () => {
  it('S, L and / stay silent while single-key shortcuts are off app-wide; Space still plays', async () => {
    writeShortcutPrefs({ keys: {}, singleKeys: false });
    onTestFinished(() => writeShortcutPrefs({ keys: {} }));
    const setShuffle = vi.fn(async () => {});
    const save = vi.fn(async () => {});
    const state = vi.fn(async () => ({ volume: 50, shuffle: false }));
    const saved = vi.fn(async () => [false]);
    const { np, control } = handle({
      source: { state, setShuffle, save, saved } as never,
      ctx: {} as never,
    });
    const openSearch = vi.fn();
    render(<Host np={np} openSearch={openSearch} trackId="abc123" />);
    fireEvent.keyDown(window, { key: '/' });
    fireEvent.keyDown(window, { key: 's' });
    fireEvent.keyDown(window, { key: 'l' });
    fireEvent.keyDown(window, { key: ' ' });
    await vi.waitFor(() => expect(control).toHaveBeenCalledWith('pause'));
    expect(openSearch).not.toHaveBeenCalled();
    expect(setShuffle).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it('are on by default (a setting)', () => {
    expect(moduleSettings.defaults).toMatchObject({ shortcuts: true });
  });

  it('Space pauses what plays, Shift+arrows skip, "/" opens the search', () => {
    const { np, control } = handle();
    const openSearch = vi.fn();
    render(<Host np={np} openSearch={openSearch} />);
    fireEvent.keyDown(window, { key: ' ' });
    fireEvent.keyDown(window, { key: 'ArrowRight', shiftKey: true });
    fireEvent.keyDown(window, { key: 'ArrowLeft', shiftKey: true });
    fireEvent.keyDown(window, { key: '/' });
    expect(control.mock.calls.map((c) => c[0])).toEqual(['pause', 'next', 'previous']);
    expect(openSearch).toHaveBeenCalledOnce();
  });

  it('Space starts the player when it is paused', () => {
    const { np, control } = handle({ current: { title: 't', artist: 'a', playing: false } });
    render(<Host np={np} />);
    fireEvent.keyDown(window, { key: ' ' });
    expect(control).toHaveBeenCalledWith('play');
  });

  it('L saves the playing song, or removes it when it was saved', async () => {
    const save = vi.fn(async () => {});
    const saved = vi.fn(async () => [false]);
    const { np } = handle({ source: { saved, save } as never, ctx: {} as never });
    render(<Host np={np} trackId="abc123" />);
    fireEvent.keyDown(window, { key: 'l' });
    await vi.waitFor(() => expect(save).toHaveBeenCalledWith({}, ['abc123'], true));
    saved.mockResolvedValueOnce([true]);
    fireEvent.keyDown(window, { key: 'L' });
    await vi.waitFor(() => expect(save).toHaveBeenLastCalledWith({}, ['abc123'], false));
  });

  it('stay quiet while typing, with a modifier, when switched off or when nothing can be controlled', () => {
    const { np, control } = handle();
    const { getByLabelText, rerender } = render(<Host np={np} />);
    fireEvent.keyDown(getByLabelText('feld'), { key: ' ' });
    fireEvent.keyDown(window, { key: ' ', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'ArrowRight' }); // without Shift
    rerender(<Host np={np} enabled={false} />);
    fireEvent.keyDown(window, { key: ' ' });
    rerender(<Host np={handle({ canControl: false }).np} />);
    fireEvent.keyDown(window, { key: ' ' });
    expect(control).not.toHaveBeenCalled();
  });

  it('Shift+↑ / ↓ change the volume by 10 from what the player says now; S switches shuffle', async () => {
    const setVolume = vi.fn(async () => {});
    const setShuffle = vi.fn(async () => {});
    const state = vi.fn(async () => ({ volume: 95, shuffle: false }));
    const { np } = handle({ source: { state, setVolume, setShuffle } as never, ctx: {} as never });
    render(<Host np={np} />);
    fireEvent.keyDown(window, { key: 'ArrowUp', shiftKey: true });
    await vi.waitFor(() => expect(setVolume).toHaveBeenLastCalledWith({}, 100));
    state.mockResolvedValueOnce({ volume: 5, shuffle: false });
    fireEvent.keyDown(window, { key: 'ArrowDown', shiftKey: true });
    await vi.waitFor(() => expect(setVolume).toHaveBeenLastCalledWith({}, 0));
    fireEvent.keyDown(window, { key: 's' });
    await vi.waitFor(() => expect(setShuffle).toHaveBeenCalledWith({}, true));
  });

  it('after a volume or shuffle key the player is read again; a held key changes nothing more', async () => {
    const setShuffle = vi.fn(async () => {});
    const state = vi.fn(async () => ({ volume: 50, shuffle: false }));
    const onChanged = vi.fn();
    const { np } = handle({ source: { state, setShuffle } as never, ctx: {} as never });
    function Changed() {
      useShortcuts(np as NowPlayingHandle, true, () => {}, undefined, onChanged);
      return null;
    }
    render(<Changed />);
    fireEvent.keyDown(window, { key: 's' });
    await vi.waitFor(() => expect(onChanged).toHaveBeenCalledOnce());
    fireEvent.keyDown(window, { key: 's', repeat: true });
    await new Promise((r) => setTimeout(r, 20));
    expect(setShuffle).toHaveBeenCalledOnce();
  });
});
