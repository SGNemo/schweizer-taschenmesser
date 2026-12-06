// @vitest-environment jsdom
/**
 * Music's aurora stays in the music card (maintainer 2026-12-02: no music veil in the overview's sky): with music on and
 * playing, the panorama "Mein Tag" draws its sky without a single aurora ribbon.
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeStoredNow } from '@/core/connectors/nowPlaying';
import { now } from '@/core/time/now';
import music from '@/modules/music/manifest';
import { useUiStore } from '@/stores/ui';
import { Panorama } from './Panorama';
import { resetPictureVars } from './usePictureVars';

vi.mock('@/core/modules/available', async () => {
  const m = await import('@/modules/music/manifest');
  return { availableManifests: () => [m.default] };
});
vi.mock('@/core/modules/activation', () => ({ useModuleStates: () => ({ music: true }) }));

class RO {
  constructor(private cb: () => void) {}
  observe() {
    this.cb();
  }
  disconnect() {}
}
beforeEach(() => {
  resetPictureVars();
  vi.stubGlobal('ResizeObserver', RO);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 1240,
    height: 240,
    top: 0,
    left: 0,
    right: 1240,
    bottom: 240,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
  useUiStore.getState().setPictures('playful');
  useUiStore.getState().setPictureShown('music', true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('the panorama and music', () => {
  it('music hands the panorama nothing: its picture has no vars', () => {
    const player = music.widgets.find((w) => w.id === 'player');
    expect(player?.picture).toEqual({ step: 2 });
  });
  it('draws no aurora while music plays', async () => {
    writeStoredNow({ playing: true, title: 't', artist: 'a' } as never, now());
    render(<Panorama />);
    const pano = await screen.findByTestId('panorama');
    await waitFor(() => expect(pano.querySelector('svg')).not.toBeNull());
    expect(pano.querySelector('[data-part="aurora"]')).toBeNull();
  });
});
