import { describe, expect, it } from 'vitest';
import { allManifests } from '@/core/modules/registry';
import { scenePictures } from '@/ui/scene/usePictureVars';

/** Living scenes, package 3b: the vault never has a panorama-only picture, and the kit never asks one of it. */
describe('accounts and `ModuleManifest.scene`', () => {
  it('the vault has none; only the planner has one', () => {
    const manifests = allManifests;
    expect(manifests.find((m) => m.id === 'accounts')?.scene).toBeUndefined();
    expect(manifests.filter((m) => m.scene).map((m) => m.id)).toContain('planner');
    expect(scenePictures(manifests).some((p) => p.manifest.id === 'accounts')).toBe(false);
    expect(scenePictures(manifests).map((p) => p.key)).toContain('planner:scene');
  });
});
