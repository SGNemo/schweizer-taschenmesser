import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NET_CATALOGUE } from './catalogue';
import { NOW_SHORT_FIELDS } from '@/core/weather/api';
import { CLOCK_WEATHER_FIELDS, describeRequest, type NetReason } from './netlog';

const SRC = resolve(__dirname, '../..');
const SKIP_DIRS = new Set(['__tests__', '__fixtures__', 'fixtures', 'locales']);

/** Every `http(s)://host` literal in the app's source, with the files it is in (tests and texts left out). */
function hostsInSource(): Map<string, string[]> {
  const found = new Map<string, string[]>();
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) {
        if (!SKIP_DIRS.has(name)) walk(path);
        continue;
      }
      if (!/\.tsx?$/.test(name) || /\.test\.|\.d\.ts$|^strings/.test(name)) continue;
      // Regex sources count too: `^https:\/\/i\.scdn\.co\/` reads as `https://i.scdn.co/`.
      const text = readFileSync(path, 'utf8').replace(/\\([./])/g, '$1');
      for (const m of text.matchAll(/https?:\/\/([a-z0-9.-]+\.[a-z]{2,}|localhost)(:\d+)?/gi)) {
        const host = `${m[1]!.toLowerCase()}${m[2] ?? ''}`;
        found.set(host, [...(found.get(host) ?? []), path.slice(SRC.length + 1)]);
      }
    }
  };
  walk(SRC);
  return found;
}

/**
 * Hosts a dependency calls, not our own code (D13: the Claude provider goes through the Anthropic
 * SDK, whose default base URL is api.anthropic.com). Each is checked in the dependency's source.
 */
const FROM_DEPENDENCY: Record<string, string> = {
  'api.anthropic.com': 'node_modules/@anthropic-ai/sdk/client.js',
};

const listed = new Map<string, NetReason>(
  NET_CATALOGUE.flatMap((u) => u.hosts.map((h) => [h, u.reason] as const)),
);
const reasonOf = (host: string) => describeRequest(`https://${host}/`).reason;

describe('"Was geht ins Netz" is derived from the code (D09)', () => {
  const source = hostsInSource();

  it('lists every address in the code that the connection log files under a reason', () => {
    const missing = [...source.keys()]
      .filter((host) => reasonOf(host) !== 'other' && listed.get(host) !== reasonOf(host))
      .map((host) => `${host} (${reasonOf(host)}) in ${source.get(host)!.join(', ')}`);
    expect(missing).toEqual([]);
  });

  it('lists nothing that is no longer in the code, each under the reason the log uses', () => {
    for (const [host, reason] of listed) {
      const dep = FROM_DEPENDENCY[host];
      const inCode = dep
        ? readFileSync(resolve(SRC, '..', dep), 'utf8').includes(`https://${host}`)
        : source.has(host);
      expect([host, inCode]).toEqual([host, true]);
      expect([host, reasonOf(host)]).toEqual([host, reason]);
    }
  });

  it('names the weather sources: forecast, official warnings, aurora forecast', () => {
    for (const host of ['api.open-meteo.com', 'maps.dwd.de', 'services.swpc.noaa.gov'])
      expect([host, listed.get(host)]).toEqual([host, 'weather']);
  });

  it("the clock's weather shares the forecast host and is told apart by its request", () => {
    for (const u of NET_CATALOGUE)
      for (const host of u.shared ?? []) expect([host, listed.has(host)]).toEqual([host, true]);
    const now = `https://api.open-meteo.com/v1/forecast?latitude=35.7&longitude=139.7&current=${encodeURIComponent(CLOCK_WEATHER_FIELDS)}&timezone=auto&forecast_days=1`;
    expect(describeRequest(now).reason).toBe('clock');
    expect(describeRequest(`${now}&hourly=temperature_2m`).reason).toBe('weather');
    expect(CLOCK_WEATHER_FIELDS).toBe(NOW_SHORT_FIELDS);
  });

  it("names the Claude provider's host (D13)", () => {
    expect(listed.get('api.anthropic.com')).toBe('ai');
  });

  it('names every reason of the connection log once', () => {
    const reasons = NET_CATALOGUE.map((u) => u.reason);
    expect(new Set(reasons).size).toBe(reasons.length);
    const all: NetReason[] = [
      'update',
      'sync',
      'push',
      'calendar',
      'connector',
      'ai',
      'weather',
      'clock',
      'maps',
      'currency',
      'ip',
      'breach',
      'download',
      'other',
    ];
    expect([...reasons].sort()).toEqual([...all].sort());
  });

  it('only the update check runs without a click or a setup', () => {
    expect(NET_CATALOGUE.filter((u) => u.when === 'auto').map((u) => u.reason)).toEqual(['update']);
  });
});
