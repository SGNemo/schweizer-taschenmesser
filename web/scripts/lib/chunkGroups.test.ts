import { describe, expect, it } from 'vitest';
import { chunkGroupOf } from './chunkGroups';

const settings = (file: string) => `/repo/web/src/pages/settings/${file}`;

describe('chunk groups', () => {
  it('keeps files the start imports statically out of the settings group', () => {
    expect(chunkGroupOf(settings('legacyRoutes.tsx'))).toBeUndefined();
    expect(chunkGroupOf(settings('modulePath.ts'))).toBeUndefined();
    expect(chunkGroupOf('C:\\repo\\web\\src\\pages\\settings\\legacyRoutes.tsx')).toBeUndefined();
  });

  it('puts the settings page itself into the settings group', () => {
    expect(chunkGroupOf(settings('SettingsLayout.tsx'))).toBe('settings');
    expect(chunkGroupOf(settings('sections.tsx'))).toBe('settings');
  });

  it('puts sections into the small-sections group', () => {
    expect(chunkGroupOf(settings('AppearanceSection.tsx'))).toBe('settings-small');
  });

  it('puts all module assistant schemas into one chunk', () => {
    expect(chunkGroupOf('/repo/web/src/modules/todos/ai.ts')).toBe('ai-schemas');
    expect(chunkGroupOf('/repo/web/src/modules/todos/aiActions.ts')).toBeUndefined();
    expect(chunkGroupOf('/repo/web/src/core/ai/scope.ts')).toBe('lazy-parts');
  });

  it('puts the module settings rows into one lazy group', () => {
    expect(chunkGroupOf('/repo/web/src/modules/notes/settingsFields.ts')).toBe('settings-fields');
    expect(chunkGroupOf('/repo/web/src/modules/notes/settings.ts')).toBeUndefined();
    expect(chunkGroupOf('/repo/web/src/core/settings/fields.ts')).toBe('lazy-parts');
  });

  it('puts the start libraries into the vendor group', () => {
    expect(chunkGroupOf('/repo/web/node_modules/react-dom/client.js')).toBe('vendor');
    expect(chunkGroupOf('/repo/web/node_modules/date-fns/locale/_lib/buildMatchFn.js')).toBe(
      'vendor',
    );
    expect(
      chunkGroupOf('/repo/web/node_modules/date-fns/locale/en-GB/_lib/localize.js'),
    ).toBeUndefined();
    expect(chunkGroupOf('/repo/web/src/pages/ModuleLibrary.tsx')).toBeUndefined();
  });
});
