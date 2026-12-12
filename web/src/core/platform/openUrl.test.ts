import { describe, expect, it } from 'vitest';
import { isOpenableUrl } from './openUrl';

describe('isOpenableUrl', () => {
  it('lets web pages, mail and phone numbers through on every platform', () => {
    for (const kind of ['web', 'android', 'desktop'] as const) {
      expect(isOpenableUrl('https://example.org/a', kind)).toBe(true);
      expect(isOpenableUrl('HTTP://example.org', kind)).toBe(true);
      expect(isOpenableUrl(' mailto:a@example.org', kind)).toBe(true);
      expect(isOpenableUrl('tel:+491701234567', kind)).toBe(true);
    }
  });

  it('never opens script, data, file or unknown app schemes', () => {
    for (const kind of ['web', 'android', 'desktop'] as const) {
      for (const url of [
        'javascript:alert(1)',
        'data:text/html,x',
        'file:///etc/passwd',
        'blob:https://app.example/1',
        'ftp://example.org',
        'intent://x#Intent;end',
        'https:example.org',
        '',
      ])
        expect(isOpenableUrl(url, kind)).toBe(false);
    }
  });

  it('opens Spotify and the Windows network settings in the desktop app only', () => {
    expect(isOpenableUrl('spotify:', 'desktop')).toBe(true);
    expect(isOpenableUrl('spotify:track:4uLU6hMCjMI75M1A2tKUQC', 'desktop')).toBe(true);
    expect(isOpenableUrl('ms-settings:network-status', 'desktop')).toBe(true);
    expect(isOpenableUrl('spotify:', 'web')).toBe(false);
    expect(isOpenableUrl('spotify:', 'android')).toBe(false);
    expect(isOpenableUrl('ms-settings:network-status', 'android')).toBe(false);
    // only the one settings page and well-formed Spotify addresses
    expect(isOpenableUrl('ms-settings:windowsupdate', 'desktop')).toBe(false);
    expect(isOpenableUrl('spotify:track:x/../../evil', 'desktop')).toBe(false);
  });
});
