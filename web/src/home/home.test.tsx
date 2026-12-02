// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { getManifest } from '@/core/modules/registry';
import type { ModuleManifest } from '@/core/modules/types';
import { settingsRepo } from '@/core/settings/settings';
import { AutoWidgetBody, countableCollections, widgetsOf } from './AutoWidget';
import { COCKPIT_SCOPE, HOME_SCOPE, loadLayout, resetLayout, updateLayout } from './layout';

beforeEach(async () => {
  await db.table('_settings').clear();
  await db.table('_outbox').clear();
  await db.table('todos_task').clear();
});

describe('home layout storage', () => {
  it('keeps the cockpit layout apart from the overview (own scope, own dense/stats flags)', async () => {
    await updateLayout({ sizes: { 'todos:next': 'l' } });
    await updateLayout({ hidden: ['finance:balance'], dense: true, stats: true }, COCKPIT_SCOPE);
    expect(await loadLayout()).toMatchObject({ sizes: { 'todos:next': 'l' }, hidden: [] });
    expect((await loadLayout()).dense).toBeUndefined();
    expect(await loadLayout(COCKPIT_SCOPE)).toEqual({
      order: [],
      hidden: ['finance:balance'],
      sizes: {},
      pinned: [],
      dense: true,
      stats: true,
    });
    await resetLayout(COCKPIT_SCOPE);
    expect(await loadLayout(COCKPIT_SCOPE)).toEqual({
      order: [],
      hidden: [],
      sizes: {},
      pinned: [],
    });
    expect(await settingsRepo.get(HOME_SCOPE)).toMatchObject({ sizes: { 'todos:next': 'l' } });
  });

  it('migrates the old dashboard record on the first edit and leaves it untouched', async () => {
    await settingsRepo.upsert('dashboard', { order: ['todos:next'], hidden: ['finance:balance'] });
    expect(await loadLayout()).toEqual({
      order: ['todos:next'],
      hidden: ['finance:balance'],
      sizes: {},
      pinned: [],
    });
    expect(await settingsRepo.get(HOME_SCOPE)).toBeUndefined();

    await updateLayout({ sizes: { 'todos:next': 'l' } });
    expect(await loadLayout()).toEqual({
      order: ['todos:next'],
      hidden: ['finance:balance'],
      sizes: { 'todos:next': 'l' },
      pinned: [],
    });
    expect(await settingsRepo.get('dashboard')).toMatchObject({ hidden: ['finance:balance'] });
  });

  it('resets to the defaults without touching other records', async () => {
    await updateLayout({ order: ['a:b'], hidden: ['c:d'], sizes: { 'a:b': 'm' } });
    await resetLayout();
    expect(await loadLayout()).toEqual({ order: [], hidden: [], sizes: {}, pinned: [] });
  });

  it('adds pinning to a record from an older build without losing any field (migration)', async () => {
    // As written before `pinned` existed: three fields only.
    await settingsRepo.upsert(HOME_SCOPE, {
      order: ['todos:next', 'finance:balance'],
      hidden: ['notes:recent'],
      sizes: { 'todos:next': 'm' },
    });
    expect(await loadLayout()).toEqual({
      order: ['todos:next', 'finance:balance'],
      hidden: ['notes:recent'],
      sizes: { 'todos:next': 'm' },
      pinned: [],
    });

    await updateLayout({ pinned: ['finance:balance'] });
    expect(await loadLayout()).toEqual({
      order: ['todos:next', 'finance:balance'],
      hidden: ['notes:recent'],
      sizes: { 'todos:next': 'm' },
      pinned: ['finance:balance'],
    });
  });

  it('keeps the position and visibility of a module that is switched off', async () => {
    await updateLayout({ order: ['todos:next', 'gone:w'], hidden: ['gone:w'] });
    const layout = await loadLayout();
    expect(layout.order).toContain('gone:w');
    expect(layout.hidden).toContain('gone:w');
  });
});

describe('fallback widget', () => {
  const bare: ModuleManifest = {
    ...getManifest('todos')!,
    id: 'todos',
    name: 'Extern',
    description: 'Ein Modul ohne eigenes Widget.',
    widgets: [],
  };

  it('is generated for a module without widgets, and only then', () => {
    const [w] = widgetsOf(bare);
    expect(w).toMatchObject({ id: 'auto', title: 'Extern', defaultSize: 's' });
    expect(widgetsOf(getManifest('todos')!)[0]!.id).not.toBe('auto');
  });

  it('counts live entries of the module collections and links into the module', async () => {
    await db.table('todos_task').bulkAdd([
      { id: 'a', title: 'x', deletedAt: null },
      { id: 'b', title: 'y', deletedAt: null },
      { id: 'c', title: 'z', deletedAt: 123 },
    ]);
    render(
      <MemoryRouter>
        <AutoWidgetBody manifest={bare} />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/Ein Modul ohne eigenes Widget/)).toBeInTheDocument();
    expect(await screen.findByText(/^\d+ Einträge?$/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Extern öffnen' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/todos/),
    );
  });

  it('counts nothing for modules without countable data', () => {
    expect(countableCollections(getManifest('disk')!)).toEqual([]);
    expect(countableCollections(getManifest('accounts')!)).toEqual([]);
  });
});

describe('„Noch einzurichten“ (QA round 7 H1)', () => {
  it('only the cards that can be empty for a new person say whether they are set up', async () => {
    const { allManifests } = await import('@/core/modules/registry');
    const keys = allManifests.flatMap((m) =>
      m.widgets.filter((w) => w.setup).map((w) => `${m.id}:${w.id}`),
    );
    expect(keys.sort()).toEqual(['accounts:status', 'music:player', 'weather:today']);
  });

  it('the vault says "not set up" from its header only, never from an entry', async () => {
    const src = (await import('../modules/accounts/widgets/setup.ts?raw')).default;
    expect(src).toMatch(/useHeaderState/);
    expect(src).not.toMatch(/entr(y|ies)Repo|decrypt|session/i);
  });

  it('lists each card with its name and one step of full touch height', async () => {
    const { SetupRow } = await import('./SetupRow');
    render(
      <MemoryRouter>
        <SetupRow
          items={[
            {
              key: 'weather:today',
              title: 'Wetter heute',
              hue: 'moss',
              icon: 'sun',
              step: { action: 'Ort wählen', to: '/weather' },
            },
          ]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Noch einzurichten' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Wetter heute: Ort wählen' })).toBeInTheDocument();
  });

  it('draws nothing without such cards', async () => {
    const { SetupRow } = await import('./SetupRow');
    const { container } = render(
      <MemoryRouter>
        <SetupRow items={[]} />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
