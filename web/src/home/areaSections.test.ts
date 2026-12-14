// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  groupByArea,
  openSections,
  readSectionState,
  SECTIONS_KEY,
  writeSectionState,
} from './areaSections';

const e = (key: string, area?: 'plan' | 'money' | 'vault' | 'system' | 'knowledge') => ({
  key,
  area,
});

describe('groupByArea', () => {
  it('puts the front cards in row 1 and groups the rest by area, keeping the order inside an area', () => {
    const list = [
      e('notes:a', 'knowledge'),
      e('finance:free', 'money'),
      e('calendar:x', 'plan'),
      e('todos:next', 'plan'),
      e('notes:b', 'knowledge'),
      e('foo:z'),
      e('calendar:y', 'plan'),
    ];
    const g = groupByArea(list, (x) => x.area);
    expect(g.front.map((x) => x.key)).toEqual(['finance:free', 'todos:next']);
    expect(g.sections.map((s) => s.id)).toEqual(['plan', 'knowledge', 'other']);
    expect(g.sections[0]!.entries.map((x) => x.key)).toEqual(['calendar:x', 'calendar:y']);
    expect(g.sections[1]!.entries.map((x) => x.key)).toEqual(['notes:a', 'notes:b']);
  });
  it('leaves out empty sections', () => {
    expect(groupByArea([], () => undefined)).toEqual({ front: [], sections: [] });
  });
});

describe('openSections', () => {
  const ids = ['plan', 'money', 'household', 'vault', 'system'] as const;
  it('wide: all open except vault and system', () => {
    expect(openSections(ids, {}, false)).toEqual({
      plan: true,
      money: true,
      household: true,
      vault: false,
      system: false,
    });
  });
  it('phone: only the first two visible sections', () => {
    expect(openSections(['vault', 'system', 'plan'], {}, true)).toEqual({
      vault: true,
      system: true,
      plan: false,
    });
  });
  it('the stored choice wins', () => {
    expect(openSections(ids, { plan: false, vault: true }, false).plan).toBe(false);
    expect(openSections(ids, { plan: false, vault: true }, false).vault).toBe(true);
  });
});

describe('section state storage', () => {
  beforeEach(() => localStorage.clear());
  it('round-trips and ignores garbage', () => {
    writeSectionState({ plan: false });
    expect(readSectionState()).toEqual({ plan: false });
    localStorage.setItem(SECTIONS_KEY, '[1]');
    expect(readSectionState()).toEqual({});
    localStorage.setItem(SECTIONS_KEY, '{"a":1,"b":true}');
    expect(readSectionState()).toEqual({ b: true });
  });
});
