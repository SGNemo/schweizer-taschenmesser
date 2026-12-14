import { describe, expect, it } from 'vitest';
import real from '@/generated/changelog.json';
import { newToken, selectChangelog } from './select';
import { tokenFor } from './token';
import { changelogTokenData } from './tokenData';
import type { ChangelogData } from './types';

const entry = (en: string) => ({
  type: 'added' as const,
  area: 'app',
  breaking: false,
  highlight: false,
  de: `de ${en}`,
  en,
});
const released: ChangelogData = {
  areas: {},
  versions: [
    { version: '1.1.0', date: '2026-11-10', entries: [entry('b')] },
    { version: '1.0.0', date: '2026-10-07', entries: [] },
    { version: '0.3.1', date: '2026-10-01', entries: [entry('a')] },
    { version: 'not-semver', date: '', entries: [entry('x')] },
  ],
};
const preview: ChangelogData = {
  areas: {},
  versions: [{ version: 'unreleased', date: '', entries: [entry('open')] }, ...released.versions],
};
const emptyOpen: ChangelogData = {
  areas: {},
  versions: [{ version: 'unreleased', date: '', entries: [] }, ...released.versions],
};
const versions = ['1.1.0', 'v1.1.0', '1.1.0+abc', '1.0.0', '0.3.1', '1.2.0-dev.5+abc', '9.9.9', ''];

describe('changelog token data', () => {
  it.each([
    ['released', released],
    ['preview', preview],
    ['empty open notes', emptyOpen],
    ['the embedded changelog', real as ChangelogData],
  ])('gives the same token as the full data (%s)', (_, data) => {
    const small = changelogTokenData(data);
    for (const v of [...versions, ...data.versions.map((x) => x.version)])
      expect(tokenFor(small, v)).toBe(newToken(selectChangelog(data, v)));
  });
  it('is tiny compared to the full changelog', () => {
    const data = real as ChangelogData;
    expect(JSON.stringify(changelogTokenData(data)).length).toBeLessThan(1000);
  });
});
