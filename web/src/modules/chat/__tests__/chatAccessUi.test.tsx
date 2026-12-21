// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PreparedOp } from '@/core/ai/write/types';
import { db } from '@/core/db/db';
import { enableModule } from '@/core/modules/activation';
import { getManifest } from '@/core/modules/registry';
import { setSettings } from '@/core/settings/settings';
import { tChat } from '@/strings.chat';
import { ActionCard } from '../components/ActionCard';
import type * as ProposalModule from '../proposal';
import { LookupCard } from '../components/LookupCard';
import { LookupPreview } from '../components/LookupPreview';
import { ModulePicker } from '../components/ModulePicker';
import { ModulesButton, ModulesDialog } from '../components/ModulesButton';
import { shownLines } from '../components/ActionCard';
import { ALL_LEAVES_OUT, lookupItem, lookupStatus, lookupSummary } from '../lookupView';
import { messageRepo, threadRepo } from '../repo';
import type { PendingRound, StoredLookup, Thread } from '../schema';

const commitOps = vi.fn();
const prepareStored = vi.fn();
const writeAllowedNow = vi.fn();
vi.mock('@/core/ai/write/commit', () => ({
  commitOps: (...args: unknown[]) => commitOps(...args) as unknown,
  undoGroup: vi.fn(() => Promise.resolve({ kept: 0 })),
}));
vi.mock('../proposal', async (importOriginal) => ({
  PROPOSAL_OPS_MAX: 8,
  sameOps: (await importOriginal<typeof ProposalModule>()).sameOps,
  prepareStored: (...args: unknown[]) => prepareStored(...args) as unknown,
  writeAllowedNow: (...args: unknown[]) => writeAllowedNow(...args) as unknown,
}));

const MODULES = ['todos', 'calendar', 'notes', 'habits', 'lists', 'people', 'vault'];
const nameOf = (id: string) => getManifest(id)?.name ?? id;

const base: Thread = {
  title: 'T',
  autoTitle: false,
  pinned: false,
  archived: false,
  engine: 'router',
  contextModules: [],
  tokensIn: 0,
  tokensOut: 0,
  costUsd: 0,
};

beforeEach(async () => {
  for (const name of ['chat_thread', 'chat_message', '_settings', '_modules'])
    await db.table(name).clear();
  for (const id of MODULES) await enableModule(getManifest(id)!);
  commitOps.mockReset();
  prepareStored.mockReset();
  writeAllowedNow.mockReset().mockResolvedValue(true);
});
afterEach(cleanup);

/** The thread as the page reads it: live, so a tick shows at once. */
function LiveThread({ id, children }: { id: string; children: (t: never) => React.ReactNode }) {
  const thread = useLiveQuery(() => threadRepo.get(id), [id]);
  return thread ? <>{children(thread as never)}</> : null;
}

/** The button and its dialog as `ThreadView` holds them: the dialog outside the composer form. */
function WithDialog({ thread, onSubmit }: { thread: never; onSubmit?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit?.();
        }}
      >
        <button type="submit">senden</button>
        <ModulesButton thread={thread} onOpen={() => setOpen(true)} />
      </form>
      {open ? <ModulesDialog thread={thread} local={false} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

async function button(contextModules: string[]) {
  const thread = await threadRepo.create({ ...base, contextModules });
  render(
    <MemoryRouter>
      <LiveThread id={thread.id}>{(t) => <WithDialog thread={t} />}</LiveThread>
    </MemoryRouter>,
  );
  return thread;
}

describe('the modules button', () => {
  it('names the state: none, two names, a count; the accessible name is the visible label', async () => {
    await button([]);
    const none = await screen.findByTestId('chat-modules-button');
    await waitFor(() => expect(none).toHaveTextContent('KI sieht: keine Daten'));
    expect(none).toHaveAccessibleName('KI sieht: keine Daten');
    // Outlined (the secondary variant), not a text-like ghost button.
    expect(none).toHaveAttribute('data-variant', 'secondary');
    expect(none).toHaveAttribute('aria-haspopup', 'dialog');
    cleanup();

    await button(['todos', 'calendar']);
    const two = await screen.findByTestId('chat-modules-button');
    // Registry order, not the order of ticking.
    const names = `${nameOf('calendar')}, ${nameOf('todos')}`;
    await waitFor(() => expect(two).toHaveTextContent(`KI sieht: ${names}`));
    expect(two).toHaveAccessibleName(`KI sieht: ${names}`);
    cleanup();

    await button(['todos', 'calendar', 'notes', 'habits', 'lists']);
    const five = await screen.findByTestId('chat-modules-button');
    await waitFor(() => expect(five).toHaveTextContent('KI sieht: 5 Module'));
    expect(five).toHaveAccessibleName('KI sieht: 5 Module');
  });

  it('opens the dialog with the engine line', async () => {
    await button([]);
    await userEvent.click(await screen.findByTestId('chat-modules-button'));
    const dialog = await screen.findByTestId('chat-modules-dialog');
    expect(dialog).toHaveTextContent(tChat.access.router(tChat.access.providerFallback));
  });

  it('the dialog sits outside the composer form: Enter and „Fertig“ never send the message', async () => {
    const thread = await threadRepo.create({ ...base, contextModules: [] });
    const submit = vi.fn();
    render(
      <MemoryRouter>
        <LiveThread id={thread.id}>{(t) => <WithDialog thread={t} onSubmit={submit} />}</LiveThread>
      </MemoryRouter>,
    );
    await userEvent.click(await screen.findByTestId('chat-modules-button'));
    const dialog = await screen.findByTestId('chat-modules-dialog');
    expect(dialog.closest('form')).toBeNull();
    const box = within(dialog).getAllByRole('checkbox')[0]!;
    box.focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.click(screen.getByRole('button', { name: tChat.access.done }));
    await waitFor(() => expect(screen.queryByTestId('chat-modules-dialog')).toBeNull());
    expect(submit).not.toHaveBeenCalled();
  });
});

describe('the module list', () => {
  async function picker() {
    const thread = await threadRepo.create(base);
    render(
      <MemoryRouter>
        <LiveThread id={thread.id}>{(t) => <ModulePicker thread={t} />}</LiveThread>
      </MemoryRouter>,
    );
    await screen.findByRole('checkbox', { name: new RegExp(nameOf('todos')) });
    return thread;
  }

  it('„Alle“ ticks every module but the vault and people, which show why; „Keine“ clears', async () => {
    const thread = await picker();
    // The reason shows while such a module is unticked, also before „Alle“.
    expect(screen.getAllByText(tChat.access.leftOut)).toHaveLength(ALL_LEAVES_OUT.length);
    await userEvent.click(screen.getByRole('button', { name: tChat.access.all }));
    await waitFor(async () =>
      expect((await threadRepo.get(thread.id))!.contextModules).toContain('todos'),
    );
    const on = (await threadRepo.get(thread.id))!.contextModules;
    for (const id of ['todos', 'calendar', 'notes', 'habits', 'lists']) expect(on).toContain(id);
    expect(on).not.toContain('vault');
    expect(on).not.toContain('people');
    expect(on).not.toContain('accounts');
    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: new RegExp(nameOf('todos')) })).toBeChecked(),
    );
    for (const id of ALL_LEAVES_OUT)
      expect(screen.getByRole('checkbox', { name: new RegExp(nameOf(id)) })).not.toBeChecked();
    expect(screen.getAllByText(tChat.access.leftOut)).toHaveLength(ALL_LEAVES_OUT.length);
    expect(screen.getByRole('status')).toHaveTextContent(/^Sichtbar: /);

    await userEvent.click(screen.getByRole('button', { name: tChat.access.none }));
    await waitFor(async () =>
      expect((await threadRepo.get(thread.id))!.contextModules).toEqual([]),
    );
    expect(screen.getByRole('status')).toHaveTextContent(tChat.access.visibleNone);
  });

  it('a module ticked by itself loses its reason line', async () => {
    const thread = await picker();
    await userEvent.click(screen.getByRole('checkbox', { name: new RegExp(nameOf('people')) }));
    await waitFor(async () =>
      expect((await threadRepo.get(thread.id))!.contextModules).toEqual(['people']),
    );
    await waitFor(() => expect(screen.getAllByText(tChat.access.leftOut)).toHaveLength(1));
  });
});

const lookup = (extra: Partial<StoredLookup> = {}): StoredLookup => ({
  round: 1,
  tool: 'run_query',
  modules: ['todos'],
  text: '- Steuerordner sortieren',
  sent: false,
  ...extra,
});

describe('the preview before sending', () => {
  const pending = (round = 1): PendingRound => ({
    engine: 'router',
    turn: 'Nachschlagen: run_query {}',
    round,
    lookups: [
      lookup(),
      lookup({
        tool: 'search',
        text: 'Nachschlagen nicht möglich (budget).',
        failed: true,
        modules: [],
      }),
    ],
  });

  function show(round = 1) {
    const onDecide = vi.fn();
    render(
      <MemoryRouter>
        <LookupPreview
          pending={pending(round)}
          providerName="Claude"
          nameOf={nameOf}
          stale={false}
          onDecide={onDecide}
        />
      </MemoryRouter>,
    );
    return onDecide;
  }

  it('„Senden“ answers true, „Nicht senden“ false; the focus lands on its title', async () => {
    const onDecide = show();
    const title = screen.getByRole('heading', { name: tChat.access.previewTitle });
    expect(document.activeElement).toBe(title);
    expect(screen.getByRole('group', { name: tChat.access.previewTitle })).toBeInTheDocument();
    // The scrolling results carry their own name, not the group's title.
    expect(screen.getByRole('region', { name: tChat.access.previewRegion })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: tChat.access.previewTitle })).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(tChat.access.previewAnnounce);
    expect(screen.getByText(tChat.access.previewBody('Claude'))).toBeInTheDocument();
    expect(screen.getByText('- Steuerordner sortieren')).toBeInTheDocument();
    expect(screen.queryByText(/Nachschlagen nicht möglich/)).toBeNull();
    expect(screen.getByText(tChat.access.lookupFailed('budget'))).toBeInTheDocument();
    expect(screen.queryByText(tChat.access.previewLast)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: tChat.access.send }));
    expect(onDecide).toHaveBeenLastCalledWith(true);
    await userEvent.click(screen.getByRole('button', { name: tChat.access.dontSend }));
    expect(onDecide).toHaveBeenLastCalledWith(false);
  });

  it('the second round says it is the last follow-up', () => {
    show(2);
    expect(screen.getByText(tChat.access.previewLast)).toBeInTheDocument();
  });
});

describe('the lookup card', () => {
  it('never shows the raw failure line, only its translation', async () => {
    const lookups = [
      lookup({ sent: true }),
      lookup({ failed: true, text: 'Nachschlagen nicht möglich (not-visible).', modules: [] }),
      lookup({ failed: true, text: 'Nachschlagen nicht möglich (boom).', tool: 'search' }),
    ];
    render(
      <MemoryRouter>
        <LookupCard
          summary={lookupSummary(lookups, nameOf)}
          items={lookups.map((l) => lookupItem(l, nameOf, ['todos']))}
          status={lookupStatus({ lookups, stage: 'cloud', providerLabel: 'Claude' })}
        />
      </MemoryRouter>,
    );
    const card = screen.getByTestId('chat-lookup-card');
    expect(card).toHaveTextContent(tChat.access.lookedUp(nameOf('todos')));
    await userEvent.click(screen.getByText(tChat.access.lookedUp(nameOf('todos'))));
    expect(card).not.toHaveTextContent('Nachschlagen nicht möglich');
    expect(within(card).getByText(tChat.access.lookupFailed('not-visible'))).toBeInTheDocument();
    expect(within(card).getByText(tChat.access.lookupFailed('boom'))).toBeInTheDocument();
    expect(within(card).getByText(tChat.access.sentTo('Claude'))).toBeInTheDocument();
  });

  it('a module switched off since then reads greyed with its line; declined data says so', () => {
    const lookups = [lookup({ sent: false })];
    render(
      <MemoryRouter>
        <LookupCard
          summary={lookupSummary(lookups, nameOf)}
          items={lookups.map((l) => lookupItem(l, nameOf, []))}
          status={lookupStatus({ lookups, stage: 'cloud' })}
        />
      </MemoryRouter>,
    );
    const item = screen.getByText(tChat.access.hidden).closest('li')!;
    expect(item).toHaveAttribute('data-hidden', 'true');
    expect(screen.getByText(tChat.access.declined)).toBeInTheDocument();
    expect(screen.queryByText(tChat.access.sentTo(tChat.access.providerFallback))).toBeNull();
  });

  it('names at most three modules, then a count; help only for app help that answered', () => {
    const ids = ['todos', 'calendar', 'notes', 'habits', 'lists'];
    expect(lookupSummary([{ modules: ids }], nameOf)).toBe(
      tChat.access.lookedUp(`${ids.slice(0, 3).map(nameOf).join(', ')} + 2`),
    );
    expect(lookupSummary([{ modules: [], tool: 'app_help' }], nameOf)).toBe(
      'Nachgeschlagen: Hilfe zur App',
    );
    expect(lookupSummary([{ modules: [], tool: 'app_help', failed: true }], nameOf)).toBe(
      'Nicht nachgeschlagen',
    );
    expect(lookupSummary([{ modules: [], tool: 'search', failed: true }], nameOf)).toBe(
      'Nicht nachgeschlagen',
    );
  });

  it('a failed lookup without a module is headed „Nicht nachgeschlagen“, app help „Hilfe zur App“', () => {
    const l = (extra: Partial<StoredLookup>): StoredLookup => ({
      round: 1,
      tool: 'search',
      modules: [],
      text: 'Nachschlagen nicht möglich (not-visible).',
      sent: true,
      ...extra,
    });
    expect(lookupItem(l({ failed: true }), nameOf).heading).toBe('Nicht nachgeschlagen');
    expect(lookupItem(l({ tool: 'app_help', failed: true }), nameOf).heading).toBe(
      'Nicht nachgeschlagen',
    );
    expect(lookupItem(l({ tool: 'app_help', text: 'Hilfe' }), nameOf).heading).toBe(
      'Hilfe zur App',
    );
  });
});

describe('the action card', () => {
  const op = (extra: Partial<PreparedOp> = {}): PreparedOp => ({
    index: 0,
    source: { module: 'todos', action: 'create', data: { title: 'Milch' } } as PreparedOp['source'],
    module: 'todos',
    moduleName: nameOf('todos'),
    moduleIcon: 'checklist',
    action: 'create',
    actionLabel: 'Aufgabe anlegen',
    kind: 'create',
    collection: 'task',
    collectionLabel: 'Aufgabe',
    candidates: [],
    data: { title: 'Milch' },
    lines: [{ field: 'title', label: 'Titel', to: 'Milch' }],
    missing: [],
    defaulted: [],
    hints: [],
    needsTarget: false,
    ready: true,
    ...extra,
  });

  function LiveMessage({ id }: { id: string }) {
    const m = useLiveQuery(() => messageRepo.get(id), [id]);
    return m ? <ActionCard message={m} visible={['todos']} router /> : null;
  }

  async function card() {
    const m = await messageRepo.create({
      threadId: 't',
      role: 'assistant',
      content: '',
      proposal: { intent: { type: 'write', ops: [] }, state: 'open' },
    });
    render(
      <MemoryRouter>
        <LiveMessage id={m.id} />
      </MemoryRouter>,
    );
    return m;
  }

  it('confirm writes once (a double click too) and the card says it was applied', async () => {
    prepareStored.mockResolvedValue({ ok: true, ops: [op()] });
    commitOps.mockResolvedValue({ groupId: 'g', batches: [], conflicts: 0, written: 1 });
    const m = await card();
    const apply = await screen.findByRole('button', { name: tChat.access.apply });
    expect(screen.getByText(tChat.access.actionTitle(1))).toBeInTheDocument();
    expect(screen.getByText(tChat.access.actionNothing)).toBeInTheDocument();
    await userEvent.dblClick(apply);
    const cardEl = screen.getByTestId('chat-action-card');
    await waitFor(() => expect(cardEl).toHaveTextContent(tChat.access.applied(1)));
    // No live region of its own: the message list announces the new title once.
    expect(within(cardEl).queryByRole('status')).toBeNull();
    expect(commitOps).toHaveBeenCalledTimes(1);
    // Prepared again right before writing.
    expect(prepareStored).toHaveBeenCalledTimes(2);
    expect((await messageRepo.get(m.id))!.proposal).toMatchObject({
      state: 'confirmed',
      confirmed: 1,
    });
    expect(document.activeElement).toBe(cardEl);
  });

  it('a new entry lists only the fields the proposal set or the module filled in', () => {
    const lines = [
      { field: 'title', label: 'Titel', to: 'Milch' },
      { field: 'done', label: 'Erledigt', to: 'Nein' },
      { field: 'priority', label: 'Priorität', to: '0' },
      { field: 'list', label: 'Liste', to: 'Einkauf' },
    ];
    expect(shownLines(op({ lines, defaulted: ['list'] })).map((l) => l.field)).toEqual([
      'title',
      'list',
    ]);
    // An update shows every changed line.
    expect(shownLines(op({ kind: 'update', lines })).map((l) => l.field)).toHaveLength(4);
  });

  it('deletes name themselves on the confirm button', async () => {
    prepareStored.mockResolvedValue({
      ok: true,
      ops: [op({ kind: 'delete', action: 'delete', targetTitle: 'Alt', lines: [] })],
    });
    await card();
    expect(
      await screen.findByRole('button', { name: tChat.access.applyDelete }),
    ).toBeInTheDocument();
  });

  it('discard writes nothing', async () => {
    prepareStored.mockResolvedValue({ ok: true, ops: [op()] });
    const m = await card();
    await userEvent.click(await screen.findByRole('button', { name: tChat.access.discard }));
    await waitFor(() =>
      expect(screen.getByTestId('chat-action-card')).toHaveTextContent(tChat.access.discarded),
    );
    expect(commitOps).not.toHaveBeenCalled();
    expect((await messageRepo.get(m.id))!.proposal!.state).toBe('cancelled');
  });

  it('with AI writing switched off there is no confirm button', async () => {
    await setSettings('ai.write', { enabled: false });
    prepareStored.mockResolvedValue({ ok: true, ops: [op()] });
    await card();
    expect(await screen.findByText(tChat.context.writeOff)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: tChat.access.apply })).toBeNull();
  });

  it('a target that no longer resolves shows the calm line and writes nothing', async () => {
    prepareStored.mockResolvedValue({ ok: false });
    await card();
    expect(await screen.findByText(tChat.access.stale)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: tChat.access.apply })).toBeNull();
    expect(commitOps).not.toHaveBeenCalled();
  });

  it('stale between showing and writing: nothing is written', async () => {
    prepareStored.mockResolvedValueOnce({ ok: true, ops: [op()] }).mockResolvedValue({ ok: false });
    await card();
    await userEvent.click(await screen.findByRole('button', { name: tChat.access.apply }));
    expect(await screen.findByText(tChat.access.stale)).toBeInTheDocument();
    expect(commitOps).not.toHaveBeenCalled();
  });

  it('changed between showing and writing: the fresh preview shows, a second confirm writes', async () => {
    const fresh = op({ lines: [{ field: 'title', label: 'Titel', to: 'Brot' }] });
    prepareStored
      .mockResolvedValueOnce({ ok: true, ops: [op()] })
      .mockResolvedValue({ ok: true, ops: [fresh] });
    commitOps.mockResolvedValue({ groupId: 'g', batches: [], conflicts: 0, written: 1 });
    await card();
    await userEvent.click(await screen.findByRole('button', { name: tChat.access.apply }));
    expect(await screen.findByText(tChat.access.proposalChanged)).toBeInTheDocument();
    expect(screen.getByText('Brot')).toBeInTheDocument();
    expect(commitOps).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: tChat.access.apply }));
    await waitFor(() => expect(commitOps).toHaveBeenCalledTimes(1));
    expect((commitOps.mock.calls[0]![0] as PreparedOp[])[0]!.lines[0]!.to).toBe('Brot');
  });

  it('settled elsewhere before writing: nothing is written, the card shows that state', async () => {
    prepareStored.mockResolvedValue({ ok: true, ops: [op()] });
    const m = await messageRepo.create({
      threadId: 't',
      role: 'assistant',
      content: '',
      proposal: { intent: { type: 'write', ops: [] }, state: 'open' },
    });
    // The prop still says open (not live); the stored message was confirmed meanwhile.
    render(
      <MemoryRouter>
        <ActionCard message={m} visible={['todos']} router />
      </MemoryRouter>,
    );
    const apply = await screen.findByRole('button', { name: tChat.access.apply });
    await messageRepo.update(m.id, {
      proposal: { intent: m.proposal!.intent, state: 'confirmed', confirmed: 1 },
    });
    await userEvent.click(apply);
    await waitFor(() =>
      expect(screen.getByTestId('chat-action-card')).toHaveTextContent(tChat.access.applied(1)),
    );
    expect(commitOps).not.toHaveBeenCalled();
  });

  it('writing switched off between showing and writing: nothing is written, the write-off line shows', async () => {
    prepareStored.mockResolvedValue({ ok: true, ops: [op()] });
    writeAllowedNow.mockResolvedValue(false);
    await card();
    await userEvent.click(await screen.findByRole('button', { name: tChat.access.apply }));
    expect(await screen.findByText(tChat.context.writeOff)).toBeInTheDocument();
    expect(writeAllowedNow).toHaveBeenCalledWith(true);
    expect(commitOps).not.toHaveBeenCalled();
  });

  it('writing switched back on after such a block: the confirm button is back', async () => {
    prepareStored.mockResolvedValue({ ok: true, ops: [op()] });
    writeAllowedNow.mockResolvedValue(false);
    await card();
    await userEvent.click(await screen.findByRole('button', { name: tChat.access.apply }));
    expect(await screen.findByText(tChat.context.writeOff)).toBeInTheDocument();
    await act(() => setSettings('ai.write', { enabled: false }));
    await act(() => setSettings('ai.write', { enabled: true }));
    expect(await screen.findByRole('button', { name: tChat.access.apply })).toBeInTheDocument();
    expect(screen.queryByText(tChat.context.writeOff)).not.toBeInTheDocument();
  });
});
