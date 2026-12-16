// @vitest-environment jsdom
/**
 * QA 7 P14 (docs/design/qa7-planner-ways/PLAN.md W3): the row ⋯ of a normal thing shows at most six entries on its
 * first level – the day's steps and „Mehr …“ – and every entry it had before is still there, behind „Mehr …“.
 */
import { renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { RowMenuItem } from '@/ui';
import type { BoardRow } from '../board';
import { withLinks } from '../components/RowLinks';
import { useRowMenu } from '../components/rowMenu';

const TODAY = '2026-11-09';
const all = () => true;

function menuOf(opts: { tick: boolean; steps: boolean }) {
  const { result } = renderHook(
    () =>
      useRowMenu({
        today: TODAY,
        titles: {},
        abilities: {
          canDone: all,
          canAssign: all,
          canRemove: all,
          canEstimate: all,
          canSplit: all,
          canStepAdd: all,
          canLater: all,
          ready: true,
        },
        why: undefined,
        setWhy: () => undefined,
        setChoice: () => undefined,
        topic: () => [{ id: 'topic', label: 'Thema …', onSelect: () => undefined }],
      }),
    { wrapper: MemoryRouter },
  );
  const row = {
    unitId: 'todos:a#0',
    itemKey: 'todos:a',
    title: 'Steuer',
    minutes: 30,
    k: 0,
    of: 1,
    reason: 'new',
    approx: false,
    pinned: false,
    entry: {
      moduleId: 'todos',
      id: 'a',
      kind: 'task',
      title: 'Steuer',
      to: '/todos?open=a',
      ...(opts.steps ? { steps: [{ id: 's1', title: 'Belege', done: false }] } : {}),
    },
  } as unknown as BoardRow;
  return result.current(row, TODAY, 'neu, nach Priorität', {
    tick: opts.tick,
    lockInMenu: true,
  });
}

const link: RowMenuItem = {
  id: 'link-n1',
  label: 'Zur Notiz: Belege',
  group: 'Verknüpft',
  onSelect: () => undefined,
};
const flat = (items: RowMenuItem[]): string[] =>
  items.flatMap((i) => (i.items ? flat(i.items) : [i.label]));

describe('QA 7 P14: the row ⋯ in two levels', () => {
  it('a normal row (tick, a step left, a link) shows at most six entries first; nothing is lost', () => {
    const before = menuOf({ tick: true, steps: true });
    const shown = withLinks(before, [], [link]);
    const first = shown.map((i) => i.label);
    expect(first).toEqual(['Los', 'Verschieben …', 'Erinnern um …', 'Später', 'Dauer …', 'Mehr …']);
    expect(first.length).toBeLessThanOrEqual(6);
    // Every entry of the flat list (and the link) is reachable: first level or behind „Mehr …“.
    expect(flat(shown).sort()).toEqual([...before.map((i) => i.label), link.label].sort());
    expect(shown.at(-1)!.items!.map((i) => i.label)).toEqual([
      'Aufteilen …',
      'Thema …',
      'Tagesabschnitt …',
      'Bleibt am Mo',
      'Nicht planen',
      'Als Frist markieren: Mo',
      'Als Pause …',
      'Warum hier?',
      'Fokus starten',
      'Öffnen',
      'Zur Notiz: Belege',
    ]);
  });

  it('a row without a tick keeps „Erledigt“ on the first level, as its action word', () => {
    const shown = withLinks(menuOf({ tick: false, steps: false }), [], []);
    expect(shown.map((i) => i.label)).toEqual([
      'Verschieben …',
      'Erinnern um …',
      'Erledigt',
      'Später',
      'Dauer …',
      'Mehr …',
    ]);
  });
});
