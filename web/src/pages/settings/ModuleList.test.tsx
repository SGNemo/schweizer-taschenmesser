// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ModuleManifest } from '@/core/modules/types';
import { tComfort } from '@/strings.comfort';
import { tSettings2 } from '@/strings.settings2';

/** Three catalogue modules: `alpha` (on, page, 2 changed), `beta` (on, page, none changed), `gamma` (off, page). */
const fake = (id: string, name: string): ModuleManifest =>
  ({
    id,
    name,
    description: `${name} description`,
    icon: 'grid',
    identity: { hue: 'slate' },
    settings: { schema: {}, defaults: {} },
  }) as unknown as ModuleManifest;
const alpha = fake('alpha', 'Alpha');
const beta = fake('beta', 'Beta');
const gamma = fake('gamma', 'Gamma');
const catalog = [alpha, beta, gamma];
const states = { alpha: true, beta: true, gamma: false };
const set = vi.fn();

vi.mock('@/core/modules/activation', () => ({ useModuleStates: () => states }));
vi.mock('@/core/modules/available', () => ({
  availableManifests: () => catalog,
  useCatalogManifests: () => catalog,
}));
vi.mock('../library/useModuleSwitch', () => ({ useModuleSwitch: () => ({ set, node: null }) }));
vi.mock('./hasModulePage', () => ({ hasModulePage: () => true, hasKitPicture: () => false }));
vi.mock('@/core/settings/loadFields', () => ({ useSettingFields: () => 0 }));
vi.mock('@/core/settings/fields', () => ({
  settingFieldsPending: () => false,
  settingFieldsFailed: () => false,
  settingFieldsOf: () => [],
}));
vi.mock('@/core/settings/settings', () => ({
  getSettings: async () => ({}),
  useSettings: () => [undefined, () => undefined],
}));
vi.mock('@/core/settings/moduleBlocks', () => ({
  changedKeys: (_f: unknown, _v: unknown, defaults: unknown) =>
    defaults === alpha.settings.defaults ? ['a', 'b'] : [],
  fieldBlocks: () => [],
}));

const { ModuleList } = await import('./ModuleSettingsPage');

const o = tSettings2.get().modulePage;
const toggle = tComfort.get().library.toggle;
const row = (id: string) => screen.getByTestId(`module-row-${id}`);

describe('Einstellungen → Module: one list of all modules', () => {
  beforeEach(() => set.mockClear());

  it('lists every catalogue module with its switch, grouped with the "n von m an" count', () => {
    render(
      <MemoryRouter>
        <ModuleList />
      </MemoryRouter>,
    );
    for (const m of catalog)
      expect(
        within(row(m.id)).getByRole('switch', { name: toggle(m.name, states[m.id as 'alpha']) }),
      ).toBeInTheDocument();
    expect(screen.getByText(o.groupCount(2, 3))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: o.allModules })).toHaveAttribute('href', '/library');
  });

  it('shows "Einstellungen" only for a module that is on', () => {
    render(
      <MemoryRouter>
        <ModuleList />
      </MemoryRouter>,
    );
    const link = screen.getByTestId('module-link-alpha');
    expect(link).toHaveTextContent(o.settings);
    expect(link).toHaveAccessibleName(o.settingsOf('Alpha'));
    expect(link).toHaveAttribute('href', '/settings/modules/alpha');
    expect(screen.getByTestId('module-link-beta')).toBeInTheDocument();
    expect(screen.queryByTestId('module-link-gamma')).toBeNull();
  });

  it('says the changed count only when there is one', async () => {
    render(
      <MemoryRouter>
        <ModuleList />
      </MemoryRouter>,
    );
    expect(await within(row('alpha')).findByText(`· ${o.changed(2)}`)).toBeInTheDocument();
    expect(within(row('beta')).queryByText(/·/)).toBeNull();
    expect(within(row('gamma')).queryByText(/·/)).toBeNull();
  });

  it('switches through the library hook', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ModuleList />
      </MemoryRouter>,
    );
    await user.click(within(row('gamma')).getByRole('switch'));
    expect(set).toHaveBeenCalledWith(gamma, true);
    await user.click(within(row('alpha')).getByRole('switch'));
    expect(set).toHaveBeenCalledWith(alpha, false);
  });
});
