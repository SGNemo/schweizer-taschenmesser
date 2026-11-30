// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { allManifests } from '@/core/modules/registry';
import type { ModuleManifest } from '@/core/modules/types';
import { picturesOff, useUiStore } from '@/stores/ui';
import { hasKitPicture, hasModulePage } from './hasModulePage';

afterEach(() => useUiStore.getState().setPictureShown('habits', true));

describe('"Bild zeigen" (living scenes, COPY §1)', () => {
  it("shows on the settings page of a module with a kit picture, never for the weather's own scene", () => {
    const weather = allManifests.find((m) => m.id === 'weather')!;
    expect(weather.widgets.some((w) => w.picture?.own)).toBe(true);
    expect(hasKitPicture(weather)).toBe(false);
    const demo = {
      widgets: [{ picture: { step: 2, spot: 'garden' } }],
    } as unknown as ModuleManifest;
    expect(hasKitPicture(demo)).toBe(true);
    // a panorama-only picture (living scenes 3b) needs the switch too
    expect(
      hasKitPicture({ widgets: [], scene: { spot: 'way' } } as unknown as ModuleManifest),
    ).toBe(true);
    // a module with a kit picture always has a settings page, so its switch is reachable
    expect(hasModulePage({ ...demo, settings: { fields: [] } } as unknown as ModuleManifest)).toBe(
      true,
    );
  });
  it('is stored device-locally in tm-pictures-off and read by picturesOff', () => {
    const { setPictureShown } = useUiStore.getState();
    setPictureShown('habits', false);
    expect(picturesOff('habits')).toBe(true);
    expect(useUiStore.getState().picturesOffList).toEqual(['habits']);
    setPictureShown('habits', true);
    expect(picturesOff('habits')).toBe(false);
    expect(localStorage.getItem('tm-pictures-off')).toBeNull();
  });
});
