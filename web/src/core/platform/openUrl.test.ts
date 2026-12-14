import { afterEach, describe, expect, it, vi } from 'vitest';
import { isOpenableUrl, warnRefused } from './openUrl';

describe('isOpenableUrl', () => {
  afterEach(() => vi.restoreAllMocks());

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
    expect(isOpenableUrl('ms-settings:network-status', 'desktop')).toBe(true);
    expect(isOpenableUrl('spotify:', 'web')).toBe(false);
    expect(isOpenableUrl('spotify:', 'android')).toBe(false);
    expect(isOpenableUrl('ms-settings:network-status', 'android')).toBe(false);
    // only these two exact addresses
    expect(isOpenableUrl('ms-settings:windowsupdate', 'desktop')).toBe(false);
    expect(isOpenableUrl('spotify:track:x/../../evil', 'desktop')).toBe(false);
  });

  it('opens a map position (geo:) in the Android app only, in the shape the maps module builds', () => {
    // placeLink('geo', …) in modules/maps/logic.ts (its test checks the same shape)
    const link = 'geo:47.37689,-8.54169?q=47.37689,-8.54169(Caf%C3%A9%20(Z%C3%BCrich)%20%26%20Co)';
    expect(isOpenableUrl(link, 'android')).toBe(true);
    expect(isOpenableUrl('geo:-33.9,151.2?q=-33.9,151.2', 'android')).toBe(true);
    expect(isOpenableUrl(link, 'desktop')).toBe(false);
    expect(isOpenableUrl(link, 'web')).toBe(false);
    for (const url of [
      'geo:',
      'geo:47.3,8.5?q=x',
      'geo:47.3,8.5?z=20',
      'geo:47.3,8.5?q=47.3,8.5(a b)',
      'geo:47.3,8.5?q=47.3,8.5(a)&x=javascript:alert(1)',
      'geo:47.3,8.5#x',
      'GEO:47.3,8.5/../x',
      'spotify:',
    ])
      expect(isOpenableUrl(url, 'android')).toBe(false);
  });

  it('a refused address leaves only its scheme in the console, never the rest of the link', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    warnRefused('FTP://user:secret@example.org/geheim');
    expect(warn).toHaveBeenCalledWith('openUrl: refused an address with the scheme "ftp"');
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/secret|example|geheim/);
  });
});
