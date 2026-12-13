// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { prepareCreate } from '@/core/ai/query/create';
import { clearAll, ctxFor } from '@/core/ai/testing';
import { db } from '@/core/db/db';
import { readRecent } from '@/core/search/recent';
import { patchFocusSettings } from '@/core/settings/focus';
import { setSettings } from '@/core/settings/settings';
import { TOOLS_SCOPE } from '@/core/tools/layout';
import { setNow } from '@/core/time/now';
import { eventRepo } from '@/modules/calendar/repo';
import { eventSchema } from '@/modules/calendar/schema';
import { taskRepo } from '@/modules/todos/repo';
import { taskSchema } from '@/modules/todos/schema';
import { availableManifests } from '@/core/modules/available';
import { enableModule } from '@/core/modules/activation';
import accountsManifest from '@/modules/accounts/manifest';
import financeManifest from '@/modules/finance/manifest';
import { createVault, lockVault, resetAttempts, saveEntry } from '@/modules/accounts/vault';
import { t } from '@/strings';
import { tAi } from '@/strings.ai';
import { tComfort } from '@/strings.comfort';
import { useUiStore } from '@/stores/ui';
import { AnswerView } from './assistant/AnswerView';
import { readCaptureDraft } from '@/quickCapture/ui/draft';
import { CommandPalette, filterCommands, normalize, readQuery } from './CommandPalette';

async function patchToolsEnabled(enabled: Record<string, boolean>) {
  await setSettings(TOOLS_SCOPE, { enabled, order: [] });
}

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

beforeEach(async () => {
  localStorage.clear();
  await db.table('_settings').clear();
  useUiStore.setState({ paletteOpen: true });
});

describe('command palette', () => {
  it('normalizes diacritics and case', () => {
    expect(normalize('  Übersicht ')).toBe('ubersicht');
  });

  it('filters commands', () => {
    const cmds = [
      { id: 'a', label: 'Einstellungen', icon: 'settings' as const, run: () => undefined },
      { id: 'b', label: 'Kalender', icon: 'calendar' as const, run: () => undefined },
    ];
    expect(filterCommands(cmds, 'kal').map((c) => c.id)).toEqual(['b']);
    expect(filterCommands(cmds, '')).toHaveLength(2);
  });

  it('finds commands by every typed word in any order, at word starts only', () => {
    const cmds = [
      {
        id: 'library',
        label: 'Bibliothek',
        icon: 'grid' as const,
        keywords: ['Modul ausschalten'],
        run: () => undefined,
      },
      {
        id: 'off',
        label: 'Vorräte in der Bibliothek einschalten',
        icon: 'grid' as const,
        phrase: 'Was zu Hause ist und was man einkaufen muss',
        run: () => undefined,
      },
    ];
    expect(filterCommands(cmds, 'modul ausschalten').map((c) => c.id)).toEqual(['library']);
    expect(filterCommands(cmds, 'ausschalten modul').map((c) => c.id)).toEqual(['library']);
    // A sentence to capture does not find a command by single words of its description …
    expect(filterCommands(cmds, 'zu hause muss')).toEqual([]);
    expect(filterCommands(cmds, 'milch kaufen')).toEqual([]);
    // … only by the description as typed.
    expect(filterCommands(cmds, 'zu hause ist').map((c) => c.id)).toEqual(['off']);
  });

  it('finds modules and pages by everyday words (QA 8 N6)', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Where />
        <CommandPalette />
      </MemoryRouter>,
    );
    const box = await screen.findByRole('combobox');
    for (const [typed, label] of [
      ['Einkaufsliste', t.lists.meta.route],
      ['Modul ausschalten', t.nav.library],
      ['Ausgaben', t.finance.meta.route],
    ] as const) {
      await user.clear(box);
      await user.type(box, typed);
      await waitFor(() => expect(screen.getAllByRole('option')[0]).toHaveTextContent(label));
    }
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('where')).toHaveTextContent('/finance');
    expect(useUiStore.getState().quickAddOpen).toBeFalsy();
  });

  it('puts settings hits before "Neu eintragen" and preselects them (QA 8 N5)', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Where />
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), 'Eingabefenst');
    await waitFor(() =>
      expect(screen.getAllByRole('option').map((o) => o.textContent)).toContainEqual(
        expect.stringContaining(t.palette.capture),
      ),
    );
    const options = screen.getAllByRole('option');
    const capture = options.findIndex((o) => o.textContent?.startsWith(t.palette.capture));
    expect(capture).toBeGreaterThan(0);
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    expect(options[0]?.textContent).not.toContain(t.palette.capture);
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('where')).toHaveTextContent('/settings');
    expect(useUiStore.getState().quickAddOpen).toBeFalsy();
  });

  it('navigates with the keyboard and closes', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Where />
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), 'einst{Enter}');
    expect(screen.getByTestId('where')).toHaveTextContent('/settings');
    expect(useUiStore.getState().paletteOpen).toBe(false);
  });

  it('opens the shortcut overview, the way that works with single-key shortcuts off too', async () => {
    const user = userEvent.setup();
    useUiStore.setState({ shortcutsOpen: false });
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), 'tastenkürzel');
    await waitFor(() =>
      expect(screen.getAllByRole('option')[0]).toHaveTextContent(t.palette.shortcutsCommand),
    );
    await user.keyboard('{Enter}');
    expect(useUiStore.getState().shortcutsOpen).toBe(true);
    expect(useUiStore.getState().paletteOpen).toBe(false);
  });

  it('offers the navigation areas next to the modules', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Where />
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), 'geld');
    await waitFor(() => expect(screen.getAllByRole('option')[0]).toHaveTextContent('Geld'));
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('where')).toHaveTextContent('/geld');
  });

  it('offers "new …" entries of the enabled modules', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Where />
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), 'neu: termin');
    await waitFor(() => expect(screen.getAllByRole('option')[0]).toHaveTextContent(/Termin/));
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('where')).toHaveTextContent(/\/calendar/);
  });

  it('lists the finance check under its own name, without "Neu:" (QA 8 D4)', async () => {
    await enableModule(financeManifest);
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), 'passt das');
    const names = async () =>
      (await screen.findAllByRole('option')).map((o) => o.textContent?.trim() ?? '');
    await waitFor(async () => expect(await names()).toContain(t.finance.check.title));
    expect(await names()).not.toContain(t.palette.newEntry(t.finance.check.title));
    // Every other quick add keeps its prefix.
    await user.clear(screen.getByRole('combobox'));
    await user.type(screen.getByRole('combobox'), t.finance.meta.quickAdd);
    await waitFor(async () =>
      expect(await names()).toContain(t.palette.newEntry(t.finance.meta.quickAdd)),
    );
  });

  it('names the pause commands by their long form and still finds them by the old name (QA 8 D4)', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    );
    const mute = tComfort.get().mute;
    await user.type(await screen.findByRole('combobox'), 'ruhe');
    expect(
      await screen.findByRole('option', { name: new RegExp(`${mute.command}: ${mute.hour}`) }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: new RegExp(`^${mute.title}:`) })).toBeNull();
  });

  it('offers the assistant when nothing matches', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), '?zzzzz');
    expect(screen.getAllByRole('option')[0]).toHaveTextContent(`${t.ai.palette.askLocal}: „zzzzz“`);
  });

  it('free text that is no question goes to quick capture on Enter, never to the assistant', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), 'zzzzz');
    const options = screen.getAllByRole('option');
    expect(options[0]).toHaveTextContent(`${t.palette.capture}: „zzzzz“`);
    expect(options[1]).toHaveTextContent(t.ai.palette.askLocal); // asking stays one step away
    expect(screen.getByText(t.palette.questionHint)).toBeInTheDocument();
    // QA 8 N5: nothing found – the first Enter only names what a second one creates. It waits for the search.
    expect(await screen.findByText(t.palette.nothingFound)).toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(useUiStore.getState().paletteOpen).toBe(true);
    expect(useUiStore.getState().quickAddOpen).toBeFalsy();
    expect(screen.getAllByRole('option')[0]).toHaveTextContent(t.palette.captureConfirm('„zzzzz“'));
    expect(screen.getByRole('status')).toHaveTextContent(t.palette.captureArmed('„zzzzz“'));
    await user.keyboard('{Enter}');
    expect(screen.queryByTestId('ai-answer')).toBeNull();
    expect(useUiStore.getState().paletteOpen).toBe(false);
    expect(useUiStore.getState().quickAddOpen).toBe(true);
    expect(readCaptureDraft()).toBe('zzzzz');
    expect(readRecent()).toEqual([]); // typed text is never remembered
    useUiStore.setState({ quickAddOpen: false });
  });

  it('"?" at the start or the end, a question word and a phrase the local parser knows ask first', () => {
    for (const q of ['?zzzzz', 'zzzzz?', 'Was steht heute an', 'offene Rechnungen'])
      expect(readQuery(q, []).asks, q).toBe(true);
    expect(readQuery('?  zzzzz', []).text).toBe('zzzzz');
    for (const q of ['zzzzz', 'Milch kaufen', 'Oma anrufen wegen Sonntag'])
      expect(readQuery(q, []).asks, q).toBe(false);
  });

  it('"?" puts the question before a command that shares a word with it', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), '?einst');
    expect(screen.getAllByRole('option')[0]).toHaveTextContent(`${t.ai.palette.askLocal}: „einst“`);
    expect(screen.queryByRole('option', { name: new RegExp(t.palette.capture) })).toBeNull();
  });

  it('calculates arithmetic on the spot, before the assistant, without leaving the palette', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), '240 + 19%');
    const options = screen.getAllByRole('option');
    expect(options[0]).toHaveTextContent('240 + 19% = 285,6');
    expect(options[1]).toHaveTextContent(t.ai.palette.askLocal); // an answered line is no entry
    await user.type(screen.getByRole('combobox'), '{Enter}');
    expect(useUiStore.getState().paletteOpen).toBe(true); // copying does not close it
  });

  it('answers "=" expressions with the full engine, and base and date phrases', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    );
    const box = await screen.findByRole('combobox');
    await user.type(box, '=sqrt(2)*3');
    expect(
      await screen.findByRole('option', { name: /sqrt\(2\)\*3 = 4,24264068711929/ }),
    ).toBeVisible();
    await user.clear(box);
    await user.type(box, '0x1F in dez');
    expect(screen.getByRole('option', { name: /0x1F = 31/ })).toBeVisible();
    await user.clear(box);
    await user.type(box, '15.03.2027 + 45 Tage');
    expect(screen.getByRole('option', { name: /15\.03\.2027 \+ 45 Tage = / })).toBeVisible();
    await user.clear(box);
    await user.type(box, '=2 +');
    expect(
      await screen.findByRole('option', { name: new RegExp(t.tools.calc.errors.syntax!) }),
    ).toBeVisible();
  });

  it('does not treat a plain number as a calculation', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), '2026');
    expect(screen.queryByRole('option', { name: /=/ })).toBeNull();
  });

  it('lists the navigation commands for an empty query', async () => {
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    );
    // Navigation commands (dashboard, library, settings) are always there.
    expect((await screen.findAllByRole('option')).length).toBeGreaterThanOrEqual(3);
  });

  it('names an option by its label only; the key caps are decorative', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), 'Timer');
    await screen.findAllByRole('option', { name: /Timer/ });
    const withKeys = screen.getAllByRole('option').filter((o) => o.querySelector('kbd'));
    expect(withKeys.length).toBeGreaterThan(0);
    for (const o of withKeys) {
      expect(o.querySelector('kbd')!.closest('[aria-hidden="true"]')).not.toBeNull();
      expect(o).toHaveAccessibleName(o.querySelector('span')!.textContent!.trim());
    }
  });
});

describe('assistant in the palette', () => {
  beforeEach(async () => {
    setNow(() => new Date(2026, 8, 29, 10, 0).getTime());
    await clearAll();
  });
  afterEach(() => setNow());

  it('answers a stage-1 question locally and shows the tier', async () => {
    await taskRepo.create(
      taskSchema.parse({ listId: 'inbox', title: 'Milch kaufen', dueDate: '2026-09-29' }),
    );
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), 'Was steht heute an?{Enter}');
    expect(await screen.findByText('Milch kaufen')).toBeInTheDocument();
    expect(screen.getByTestId('ai-tier')).toHaveTextContent(tAi.tier.local);

    await user.click(screen.getByRole('button', { name: t.ai.palette.back }));
    expect(await screen.findByRole('combobox')).toBeInTheDocument();
  });

  it('lists live full text hits and opens the module', async () => {
    await eventRepo.create(
      eventSchema.parse({ title: 'Miete überweisen', startDate: '2026-10-01' }),
    );
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Where />
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), 'miete');
    const hit = await screen.findByRole('option', { name: /Miete überweisen/ });
    await user.click(hit);
    expect(screen.getByTestId('where')).toHaveTextContent('/calendar');
  });

  it('puts an entry whose title is exactly the typed text before "Neu eintragen", and Enter opens it', async () => {
    await eventRepo.create(
      eventSchema.parse({ title: 'Zahnarzt Termin', startDate: '2026-10-01' }),
    );
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Where />
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), 'zahnarzt termin');
    await waitFor(() =>
      expect(screen.getAllByRole('option')[0]).toHaveTextContent('Zahnarzt Termin'),
    );
    expect(screen.getAllByRole('option')[1]).toHaveTextContent(
      `${t.palette.capture}: „zahnarzt termin“`,
    );
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('where')).toHaveTextContent('/calendar');
    expect(useUiStore.getState().quickAddOpen).toBeFalsy();
  });

  it('an exact title keeps its place for a question and matches with doubled spaces', async () => {
    await eventRepo.create(
      eventSchema.parse({ title: 'Zahnarzt Termin', startDate: '2026-10-01' }),
    );
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Where />
        <CommandPalette />
      </MemoryRouter>,
    );
    const box = await screen.findByRole('combobox');
    // A question is never captured: the hit does not move before the assistant.
    await user.type(box, '?zahnarzt termin');
    await waitFor(() =>
      expect(
        screen.getAllByRole('option').some((o) => /Zahnarzt Termin/.test(o.textContent ?? '')),
      ).toBe(true),
    );
    expect(screen.getAllByRole('option')[0]).toHaveTextContent(`${t.ai.palette.askLocal}:`);
    await user.clear(box);
    await user.type(box, 'zahnarzt  termin');
    await waitFor(() =>
      expect(screen.getAllByRole('option')[0]).toHaveTextContent('Zahnarzt Termin'),
    );
  });

  it('confirms before creating an entry', async () => {
    const prepared = await prepareCreate(
      { module: 'todos', collection: 'task', data: { title: 'Brot kaufen' } },
      ctxFor(),
    );
    render(
      <MemoryRouter>
        <AnswerView
          response={{
            ok: true,
            tier: 'model',
            result: { kind: 'create', prepared },
            usage: { inputTokens: 420, outputTokens: 30, model: 'm' },
          }}
          onDone={() => undefined}
        />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('ai-tier')).toHaveTextContent('KI · 420 + 30 Token');
    expect(await db.table('todos_task').count()).toBe(0); // nothing saved yet
    await userEvent.setup().click(screen.getByRole('button', { name: tAi.create.confirm }));
    await waitFor(async () => expect(await db.table('todos_task').count()).toBe(1));
  });

  it('shows friendly errors', () => {
    render(
      <MemoryRouter>
        <AnswerView response={{ ok: false, error: 'auth' }} onDone={() => undefined} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(tAi.errors.auth!);
  });

  it('remembers what was used and shows it first, labelled, the next time', async () => {
    const user = userEvent.setup();
    const first = render(
      <MemoryRouter>
        <Where />
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), 'einst{Enter}');
    expect(readRecent().map((e) => e.key)).toEqual(['settings']);
    first.unmount();

    useUiStore.setState({ paletteOpen: true });
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    );
    const options = await screen.findAllByRole('option');
    expect(options[0]).toHaveTextContent(t.nav.settings);
    expect(options[0]).toHaveTextContent('Zuletzt benutzt');
    // It is not listed twice.
    expect(
      screen.getAllByRole('option').filter((o) => o.textContent?.startsWith(t.nav.settings)),
    ).toHaveLength(1);
  });

  it('a question is never remembered and an old stored one is removed', async () => {
    localStorage.setItem(
      'tm-recent-search',
      JSON.stringify([{ kind: 'query', key: 'q-a', label: 'offene Rechnungen' }]),
    );
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    );
    await screen.findByRole('combobox');
    expect(screen.queryByRole('option', { name: /offene Rechnungen/ })).toBeNull();
    await user.type(screen.getByRole('combobox'), 'meine frage?{Enter}');
    expect(localStorage.getItem('tm-recent-search') ?? '').not.toMatch(/offene|frage/);
  });

  it('does not remember anything when the history is switched off', async () => {
    await patchFocusSettings({ searchHistory: false });
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Where />
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), 'einst');
    await waitFor(() => expect(screen.getAllByRole('option').length).toBeGreaterThan(0));
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('where')).toHaveTextContent('/settings');
    expect(readRecent()).toEqual([]);
  });
  it('never shows or remembers a password vault entry, unlocked or locked', async () => {
    // Where the "Zuletzt" list comes from: commands (id + label of the command), settings hits and
    // full-text hits. Full text only covers modules with `aiSchema` (`core/ai/scope.ts`), which
    // `accounts` never has, and its entries are ciphertext at rest – so no vault title can get in.
    const SECRET = 'Streng-Geheimes-Bankkonto';
    await enableModule(accountsManifest);
    lockVault();
    resetAttempts();
    await createVault('Master-Passwort-Nr-1', { m: 64, t: 1, p: 1 });
    await saveEntry({ title: SECRET, username: 'alice', password: 'pw-123456' }); // gitleaks:allow (test fixture)
    const user = userEvent.setup();
    const first = render(
      <MemoryRouter>
        <Where />
        <CommandPalette />
      </MemoryRouter>,
    );
    const box = await screen.findByRole('combobox');
    await user.type(box, 'Streng-Geheimes');
    // Live hits are debounced; give them time to arrive, then nothing of the entry is offered.
    await new Promise((r) => setTimeout(r, 400));
    expect(screen.queryByRole('option', { name: /Bankkonto/ })).toBeNull();
    // Opening the password page is remembered as the command (its label only), never an entry.
    await user.clear(box);
    await user.type(box, accountsManifest.name);
    const page = await screen.findByRole('option', { name: accountsManifest.name });
    await user.click(page);
    expect(screen.getByTestId('where')).toHaveTextContent('/accounts');
    expect(readRecent().every((e) => e.kind === 'command')).toBe(true);
    first.unmount();

    lockVault();
    useUiStore.setState({ paletteOpen: true });
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    );
    await screen.findAllByRole('option');
    const stored = localStorage.getItem('tm-recent-search') ?? '';
    expect(stored).not.toMatch(/Bankkonto|alice|pw-123456/);
    expect(document.body.textContent).not.toMatch(/Bankkonto|alice/);
  });

  it('switches a quick setting straight from the palette without leaving the page', async () => {
    useUiStore.getState().setTheme('system');
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Where />
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), 'dunkel');
    await user.click(await screen.findByRole('option', { name: new RegExp(t.settings.themeDark) }));
    expect(useUiStore.getState().theme).toBe('dark');
    expect(screen.getByTestId('where')).toHaveTextContent('/');
    expect(screen.getByTestId('where')).not.toHaveTextContent('/settings');
    expect(useUiStore.getState().toasts.at(-1)?.action).toBeDefined();
    useUiStore.getState().setTheme('system');
  });

  it('finds settings without the "Einstellung" prefix, by everyday words, and opens the row', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Where />
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), 'sicherung');
    const hits = await screen.findAllByRole('option', { name: /Sicherung|Backup/ });
    await user.click(hits[0]!);
    expect(screen.getByTestId('where')).toHaveTextContent('/settings/');
  });

  it('offers modules that are switched off by name and leads to their library card', async () => {
    const off = availableManifests().find((m) => !m.defaultEnabled)!;
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Where />
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), off.name);
    const entry = await screen.findByRole('option', {
      name: tComfort.get().library.enable(off.name),
    });
    await user.click(entry);
    expect(screen.getByTestId('where')).toHaveTextContent('/library');
  });

  it('answers a unit conversion on the spot and Enter copies it', async () => {
    await patchToolsEnabled({ units: true });
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), 'umrechnen 5 km');
    await screen.findByRole('option', { name: /^5 km = / });
    await user.keyboard('{Enter}');
    await waitFor(async () => expect(await navigator.clipboard.readText()).toBe('5000'));
  });

  it('does not offer a tool answer while the tool is switched off', async () => {
    await patchToolsEnabled({ units: false });
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    );
    await user.type(await screen.findByRole('combobox'), 'umrechnen 5 km');
    expect(screen.queryByRole('option', { name: /5 km = / })).not.toBeInTheDocument();
  });
});
