// @vitest-environment jsdom
import { lazy, type ComponentType } from 'react';
import { act, render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settingsPath } from '@/core/settings/registry/paths';
import type { SettingsSectionDef } from '@/core/settings/registry/types';
import { CategoryPage, TAB_SETTLE_MS } from './SettingsLayout';

/** A section whose code arrives when the test says so (like a lazy settings chunk). */
const pending = vi.hoisted(() => ({ sections: [] as SettingsSectionDef[] }));
vi.mock('./useSections', () => ({ useSettingsSections: () => pending.sections }));

function lazySection(id: string, text: string, deferred: boolean) {
  let resolve!: () => void;
  const ready = new Promise<{ default: ComponentType }>((r) => {
    resolve = () => r({ default: () => <p>{text}</p> });
  });
  const Section = lazy(() => ready);
  const def: SettingsSectionDef = {
    id,
    category: 'ueber',
    order: id === 'first' ? 1 : 2,
    title: id,
    maturity: 'stable',
    render: () => <Section />,
    ...(deferred ? { deferred: true } : {}),
  };
  return {
    def,
    arrive: async () => {
      resolve();
      await act(async () => {
        await ready;
      });
    },
  };
}

const draw = () =>
  render(
    <MemoryRouter initialEntries={[settingsPath('ueber')]}>
      <Routes>
        <Route path="/settings/:category" element={<CategoryPage />} />
      </Routes>
    </MemoryRouter>,
  );
const shown = (c: HTMLElement) =>
  c.querySelector('[data-shown]')?.getAttribute('data-shown') === 'true';
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  pending.sections = [];
});

describe('a deferred section does not hold its tab back', () => {
  it('the tab shows once the other sections are there; the deferred one appears in place later', async () => {
    const first = lazySection('first', 'FIRST-TEXT', false);
    const far = lazySection('far', 'FAR-TEXT', true);
    pending.sections = [first.def, far.def];
    const { container } = draw();
    advance(TAB_SETTLE_MS * 3);
    // the first one's code is still missing: the tab waits for it
    expect(shown(container)).toBe(false);
    await first.arrive();
    advance(TAB_SETTLE_MS);
    // the deferred one is still loading, the tab is shown anyway
    expect(shown(container)).toBe(true);
    expect(container.textContent).toContain('FIRST-TEXT');
    expect(container.textContent).not.toContain('FAR-TEXT');
    await far.arrive();
    expect(shown(container)).toBe(true);
    expect(container.textContent).toContain('FAR-TEXT');
  });

  it('the same section without `deferred` does hold the tab back', async () => {
    const first = lazySection('first', 'FIRST-TEXT', false);
    const far = lazySection('far', 'FAR-TEXT', false);
    pending.sections = [first.def, far.def];
    const { container } = draw();
    await first.arrive();
    advance(TAB_SETTLE_MS * 3);
    expect(shown(container)).toBe(false);
    await far.arrive();
    advance(TAB_SETTLE_MS);
    expect(shown(container)).toBe(true);
  });
});
