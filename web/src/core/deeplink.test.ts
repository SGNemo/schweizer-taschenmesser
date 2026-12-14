import { describe, expect, it } from 'vitest';
import { parseAppLink, toAppLink } from './deeplink';
import { settingsPath } from './settings/registry/paths';

describe('nemo:// deep links', () => {
  it('maps settings, library and tools addresses to in-app routes', () => {
    expect(parseAppLink('nemo://settings/appearance')).toBe('/settings/appearance');
    expect(parseAppLink('nemo://settings/appearance/appearance')).toBe(
      '/settings/appearance#appearance',
    );
    expect(parseAppLink('nemo://settings/appearance/appearance/theme')).toBe(
      '/settings/appearance#appearance--theme',
    );
    expect(parseAppLink('nemo://library')).toBe('/library');
    expect(parseAppLink('nemo://library/todos')).toBe('/library#module-todos');
    expect(parseAppLink('nemo://tools/calc')).toBe('/tools#tool-calc');
  });

  it('still opens an old German category id (links written before QA round 7)', () => {
    expect(parseAppLink('nemo://settings/darstellung')).toBe('/settings/appearance');
    expect(parseAppLink('nemo://settings/benachrichtigungen/automation-log')).toBe(
      '/settings/notifications#automation-log',
    );
    expect(toAppLink('/settings/notifications#automation-log')).toBe(
      'nemo://settings/notifications/automation-log',
    );
  });

  it('refuses everything that is not a plain id or a known category', () => {
    for (const bad of [
      'https://example.org/settings/ki',
      'nemo://settings/unbekannt',
      'nemo://settings/ai/../sync',
      'nemo://settings/ai/ai/model/extra',
      'nemo://library/a/b',
      'nemo://tools/%2e%2e',
      'nemo://settings/ai/ai?x=1',
      'nemo://vault/unlock',
      'nemo://',
    ])
      expect(parseAppLink(bad), bad).toBeUndefined();
  });

  it('round-trips the paths built by settingsPath', () => {
    for (const p of [
      settingsPath('sync'),
      settingsPath('sync', 'backup'),
      settingsPath('ki', 'ai', 'model'),
      '/library#module-todos',
      '/tools#tool-timer',
    ])
      expect(parseAppLink(toAppLink(p)!), p).toBe(p);
  });
});
