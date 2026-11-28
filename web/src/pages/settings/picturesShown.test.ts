// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { allManifests } from '@/core/modules/registry';
import type { ModuleManifest } from '@/core/modules/types';
import { picturesOff, useUiStore } from '@/stores/ui';
import { hasKitPicture } from './ModuleSettingsPage';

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
    // package 1 gives no module a kit picture yet: no settings page changes
    expect(allManifests.filter(hasKitPicture)).toEqual([]);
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
