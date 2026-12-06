// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider, useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';
import {
  CATEGORY_SLUGS,
  categoryOfSlug,
  legacySlugCategory,
  settingsPath,
} from '@/core/settings/registry/paths';
import { SETTINGS_CATEGORY_IDS } from '@/core/settings/registry/types';
import { legacySettingsRoutes } from './legacyRoutes';

function Where() {
  const { pathname, search, hash } = useLocation();
  return <output data-testid="where">{`${pathname}${search}${hash}`}</output>;
}

/** Stands in for the lazy settings layout: an old address must never render it (no "not found" frame). */
function Layout() {
  const { pathname } = useLocation();
  const [, , slug, rest] = pathname.split('/');
  if (legacySlugCategory(slug) || (slug === 'module' && rest))
    throw new Error(`${pathname} rendered the settings layout`);
  return <Outlet />;
}

/** The settings routes as `router.tsx` wires them, with a probe in place of the pages. */
function land(url: string): string {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        children: [
          {
            path: 'settings',
            element: <Layout />,
            children: [
              { index: true, element: <Where /> },
              { path: 'modules/:moduleId', element: <Where /> },
              { path: ':category', element: <Where /> },
            ],
          },
          ...legacySettingsRoutes(),
        ],
      },
    ],
    { initialEntries: [url] },
  );
  render(<RouterProvider router={router} />);
  const where = screen.getByTestId('where').textContent ?? '';
  expect(router.state.historyAction, 'redirect replaces the entry').toBe(
    where === url ? 'POP' : 'REPLACE',
  );
  cleanup();
  return where;
}

/** Every old German address and where it lives now (QA round 7, S5). */
const OLD_TO_NEW: ReadonlyArray<readonly [string, string]> = [
  ['/settings/einrichtung', '/settings/setup'],
  ['/settings/allgemein', '/settings/general'],
  ['/settings/darstellung', '/settings/appearance'],
  ['/settings/barrierefreiheit', '/settings/accessibility'],
  ['/settings/module', '/settings/modules'],
  ['/settings/werkzeuge', '/settings/tools'],
  ['/settings/benachrichtigungen', '/settings/notifications'],
  ['/settings/sicherheit', '/settings/security'],
  ['/settings/ki', '/settings/ai'],
  ['/settings/verbindungen', '/settings/connections'],
  ['/settings/schnellerfassung', '/settings/quick-capture'],
  ['/settings/entwickler', '/settings/developer'],
  ['/settings/ueber', '/settings/about'],
  ['/settings/module/finance', '/settings/modules/finance'],
];

describe('old German settings addresses', () => {
  for (const [from, to] of OLD_TO_NEW)
    it(`${from} redirects to ${to}`, () => {
      expect(land(from)).toBe(to);
    });

  it('keeps the section, field and query of a deep link', () => {
    expect(land('/settings/benachrichtigungen#automation-log')).toBe(
      '/settings/notifications#automation-log',
    );
    expect(land('/settings/darstellung?from=onboarding#appearance--theme')).toBe(
      '/settings/appearance?from=onboarding#appearance--theme',
    );
    expect(land('/settings/module/planner#planner-topics')).toBe(
      '/settings/modules/planner#planner-topics',
    );
  });

  it('leaves the new addresses, sync, updates and unknown slugs alone', () => {
    for (const url of [
      '/settings/notifications',
      '/settings/sync',
      '/settings/updates',
      '/settings/xyz',
    ])
      expect(land(url)).toBe(url);
  });
});

describe('category slugs', () => {
  it('cover every category, are unique, lowercase ASCII and never an old id of another category', () => {
    const slugs = SETTINGS_CATEGORY_IDS.map((id) => CATEGORY_SLUGS[id]);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const id of SETTINGS_CATEGORY_IDS) {
      const slug = CATEGORY_SLUGS[id];
      expect(slug).toMatch(/^[a-z][a-z-]*$/);
      expect(categoryOfSlug(slug)).toBe(id);
      expect(legacySlugCategory(slug)).toBeUndefined();
    }
    // Every old address that changed is covered by a redirect test above.
    const changed = SETTINGS_CATEGORY_IDS.filter((id) => CATEGORY_SLUGS[id] !== id);
    expect(changed.map((id) => `/settings/${id}`).sort()).toEqual(
      OLD_TO_NEW.map(([from]) => from)
        .filter((f) => f.split('/').length === 3)
        .sort(),
    );
  });

  it('settingsPath builds the language-neutral address', () => {
    expect(settingsPath('benachrichtigungen', 'notifications')).toBe(
      '/settings/notifications#notifications',
    );
    expect(settingsPath('module', 'module-mail', 'sound')).toBe(
      '/settings/modules/mail#module-mail--sound',
    );
  });
});
