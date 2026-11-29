// @vitest-environment jsdom
/** Living scenes, package 7b: the panorama reads a sky scene's colour (music's aurora) from its vars. */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ModuleManifest } from '@/core/modules/types';
import { useUiStore } from '@/stores/ui';
import { Panorama } from './Panorama';
import { resetPictureVars } from './usePictureVars';

const live = vi.hoisted(() => ({ vars: { aurora: [176, 79, 214] } as unknown }));

vi.mock('@/core/modules/available', () => {
  const music = {
    id: 'music',
    widgets: [
      {
        id: 'player',
        title: 'p',
        sizes: ['s'],
        defaultSize: 's',
        component: () => Promise.resolve({ default: () => null }),
        picture: { step: 2, vars: () => Promise.resolve({ default: () => live.vars }) },
      },
    ],
  } as unknown as ModuleManifest;
  return { availableManifests: () => [music] };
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
  live.vars = { aurora: [176, 79, 214] };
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
});

describe('the panorama and a sky scene', () => {
  it('hangs the aurora in the tone the vars give', async () => {
    render(<Panorama />);
    const pano = await screen.findByTestId('panorama');
    await waitFor(() => expect(pano.querySelectorAll('[data-part="aurora"]')).toHaveLength(3));
    expect(pano.querySelector('svg')!.getAttribute('style') ?? '').toContain('#b04fd6');
  });
  it('none while nothing plays (null) or with "Bild zeigen" off', async () => {
    live.vars = null;
    const r = render(<Panorama />);
    const pano = await screen.findByTestId('panorama');
    await waitFor(() => expect(pano.querySelector('svg')).not.toBeNull());
    expect(pano.querySelector('[data-part="aurora"]')).toBeNull();
    r.unmount();
    live.vars = { aurora: [176, 79, 214] };
    resetPictureVars();
    useUiStore.getState().setPictureShown('music', false);
    render(<Panorama />);
    const off = await screen.findByTestId('panorama');
    await waitFor(() => expect(off.querySelector('svg')).not.toBeNull());
    expect(off.querySelector('[data-part="aurora"]')).toBeNull();
  });
  it('ignores a tone given as text', async () => {
    live.vars = { aurora: '#b04fd6' };
    render(<Panorama />);
    const pano = await screen.findByTestId('panorama');
    await waitFor(() => expect(pano.querySelector('svg')).not.toBeNull());
    expect(pano.querySelector('[data-part="aurora"]')).toBeNull();
  });
});
