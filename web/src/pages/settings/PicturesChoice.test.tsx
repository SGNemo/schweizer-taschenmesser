// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SETTINGS_CATEGORIES } from '@/core/settings/registry/categories';
import { searchSettings } from '@/core/settings/registry/search';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { tFocus } from '@/strings.focus';
import { AppearanceSection } from './AppearanceSection';
import { FocusSection } from './FocusSection';
import { CORE_SECTIONS } from './sections';

/** Settings → Darstellung → "Bilder" (living scenes, package 0). */
beforeEach(() => {
  localStorage.clear();
  useUiStore.getState().setPictures('playful');
});
afterEach(cleanup);

const renderAppearance = () =>
  render(
    <MemoryRouter>
      <AppearanceSection />
    </MemoryRouter>,
  );

describe('settings group "Bilder"', () => {
  it('is the first group of Darstellung and names the current choice', () => {
    renderAppearance();
    const groups = screen.getAllByTestId(/^appearance-group-/);
    expect(groups[0]).toHaveAttribute('data-testid', 'appearance-group-pictures');
    expect(groups[0]).toHaveTextContent(
      `${t.settings.pictures.title}: ${t.settings.pictures.playful}`,
    );
  });

  it('is open on arrival, the others stay folded (QA 7, E1)', () => {
    renderAppearance();
    const groups = screen.getAllByTestId(/^appearance-group-/);
    expect(groups[0]).toHaveAttribute('open');
    expect(groups.slice(1).some((g) => g.hasAttribute('open'))).toBe(false);
    expect(screen.getByRole('radio', { name: t.settings.pictures.tidy })).toBeVisible();
  });

  it('radio semantics: one tab stop, arrows move and apply, each hint is the description', async () => {
    const user = userEvent.setup();
    renderAppearance();
    const group = screen.getByRole('group', { name: t.settings.pictures.title });
    const radios = within(group).getAllByRole('radio');
    expect(radios.map((r) => r.getAttribute('name'))).toEqual(
      Array(3).fill(radios[0]!.getAttribute('name')),
    );
    expect(
      screen.getByRole('radio', { name: t.settings.pictures.tidy }),
    ).toHaveAccessibleDescription(t.settings.pictures.tidyHint);
    expect(
      screen.getByRole('radio', { name: t.settings.pictures.subtle }),
    ).toHaveAccessibleDescription(t.settings.pictures.subtleHint);
    const playful = screen.getByRole('radio', { name: t.settings.pictures.playful });
    playful.focus();
    await user.keyboard('{ArrowUp}');
    expect(useUiStore.getState().pictures).toBe('subtle');
    expect(screen.getByRole('radio', { name: t.settings.pictures.subtle })).toHaveFocus();
  });

  it('the settings search finds it by "Grafiken" and "aufgeräumt"', () => {
    for (const q of ['Grafiken', 'aufgeräumt', 'Bilder']) {
      const hits = searchSettings(CORE_SECTIONS, SETTINGS_CATEGORIES, q);
      expect(
        hits.some((h) => h.sectionId === 'appearance' && h.fieldKey === 'pictures'),
        q,
      ).toBe(true);
    }
  });

  it('"Fokus & Aufmerksamkeit" links to the group', () => {
    render(
      <MemoryRouter>
        <FocusSection />
      </MemoryRouter>,
    );
    const link = screen.getByRole('link', { name: tFocus.settings.picturesLink });
    expect(link.getAttribute('href')).toMatch(/appearance--pictures$/);
  });

  it('the previews use tokens only, no hex', () => {
    const css = readFileSync(resolve(__dirname, 'PicturesChoice.module.css'), 'utf8');
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });
});
