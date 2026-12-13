import { afterEach, describe, expect, it } from 'vitest';
import { loadCatalog } from './catalogs';
import { setLang } from './lang';
import { formatBytes, formatRate, formatUptime } from './format';

afterEach(() => setLang('de'));

describe('formatBytes (the one size helper)', () => {
  it('powers of 1024, one decimal below 100 of a unit, in the UI number format', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1,5 KB');
    expect(formatBytes(150 * 1024)).toBe('150 KB');
    expect(formatBytes(3.5 * 1024 ** 2)).toBe('3,5 MB');
    expect(formatBytes(16 * 1024 ** 3)).toBe('16 GB');
    expect(formatBytes(-1)).toBe('–');
    expect(formatBytes(Number.NaN)).toBe('–');
  });

  it('English uses the point', async () => {
    await loadCatalog('en');
    setLang('en');
    expect(formatBytes(1536)).toBe('1.5 KB');
  });
});

describe('formatRate (one rate text for drives and the device page)', () => {
  it('scales and survives missing values', () => {
    expect(formatRate(512)).toBe('512 B/s');
    expect(formatRate(2048)).toBe('2 KB/s');
    expect(formatRate(1.5 * 1024 ** 2)).toBe('1,5 MB/s');
    expect(formatRate(2 * 1024 ** 2)).toBe('2,0 MB/s');
    expect(formatRate(null)).toBe('–');
    expect(formatRate(undefined)).toBe('–');
    expect(formatRate(-5)).toBe('–');
  });

  it('English uses the point', async () => {
    await loadCatalog('en');
    setLang('en');
    expect(formatRate(1.5 * 1024 ** 2)).toBe('1.5 MB/s');
  });
});

describe('formatUptime (one text for system tab and device page)', () => {
  it('days with hours, else the long duration', () => {
    expect(formatUptime(3 * 86_400 + 5 * 3600 + 7 * 60 + 9)).toBe('3 Tagen, 5 Std');
    expect(formatUptime(86_400 + 60)).toBe('1 Tag, 0 Std');
    expect(formatUptime(2 * 3600 + 5 * 60)).toBe('2 Std 5 Min');
    expect(formatUptime(45 * 60)).toBe('45 Min');
    expect(formatUptime(-4)).toBe('0 Min');
  });

  it('English', async () => {
    await loadCatalog('en');
    setLang('en');
    expect(formatUptime(3 * 86_400 + 5 * 3600)).toBe('3 days, 5 h');
    expect(formatUptime(86_400)).toBe('1 day, 0 h');
  });
});
