// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOCAL_MODELS } from '@/core/ai/local/catalogue';
import { writeLocalPrefs } from '@/core/ai/local/prefs';
import { switchAiOff, switchAiOn } from '@/core/ai/switch';
import { db } from '@/core/db/db';
import { enableModule } from '@/core/modules/activation';
import { loadChatContext } from '@/core/modules/chatContext';
import { getManifest } from '@/core/modules/registry';
import { setPlatform } from '@/core/platform';
import { createFakeLocalModel } from '@/core/platform/fakeLocalModel';
import { createWebPlatform } from '@/core/platform/web';
import { setSettings } from '@/core/settings/settings';
import { setNow } from '@/core/time/now';
import { tChat } from '@/strings.chat';
import { tPlanner } from '@/strings.planner';
import { ProposalCard } from '../components/ProposalCard';
import { messageRepo, threadRepo } from '../repo';
import type { Thread } from '../schema';
import ChatPage from '../routes/ChatView';

const entry = LOCAL_MODELS[0]!;
const plannerManifest = getManifest('planner')!;
const PLAN = 'Hier mein Vorschlag:\n\nMorgen:\n- Bad putzen (30 Min)';
const PROSE = 'Das lässt sich so nicht sagen.';
let answer = PLAN;

beforeEach(async () => {
  setNow(() => new Date('2026-12-07T10:00:00').getTime());
  for (const name of ['chat_thread', 'chat_message', '_aiUsage', '_settings', '_modules'])
    await db.table(name).clear();
  localStorage.clear();
  answer = PLAN;
  setPlatform({
    ...createWebPlatform(),
    localModel: createFakeLocalModel({
      models: [{ file: entry.file, bytes: entry.bytes }],
      answer: () => answer,
    }),
  });
  writeLocalPrefs({ file: entry.file, first: true, autoLoad: true });
  await enableModule(plannerManifest);
  await setSettings('module.chat', { defaultEngine: 'local' });
});
afterEach(() => {
  cleanup();
  setPlatform(undefined);
  setNow();
});

const view = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <ChatPage />
    </MemoryRouter>,
  );

async function askAttached(user: ReturnType<typeof userEvent.setup>) {
  view('/chat?attach=planner');
  // The composer starts with the prefilled question and „Daten anhängen“ on; sending shows the text first.
  await screen.findByDisplayValue(tChat.context.attachPrefill);
  await user.click(await screen.findByRole('button', { name: tChat.send }));
  return screen.findByTestId('chat-context-preview');
}

describe('the planner attached to a chat (local engine)', () => {
  it('shows the plan text and the local estimate before sending, then offers the proposal for a plan answer', async () => {
    const user = userEvent.setup();
    const box = await askAttached(user);
    expect(box.textContent).toMatch(/Heute: Montag 2026-12-07\./);
    expect(screen.getByText(tChat.context.previewIntro(false))).toBeInTheDocument();
    expect(screen.getByTestId('chat-context-estimate')).toHaveTextContent(
      /Etwa .* Token · bleibt auf diesem Gerät, kostet nichts/,
    );
    await user.click(screen.getByRole('button', { name: tChat.context.previewSend }));
    const card = await screen.findByTestId('chat-proposal');
    expect(within(card).getByText(tPlanner.chatAi.proposalTitle)).toBeInTheDocument();
    // The button waits for the AI-write setting to load.
    expect(
      await within(card).findByRole('button', { name: tChat.context.proposalOpen }),
    ).toBeInTheDocument();
  });

  it('a plain-prose answer gets no card', async () => {
    answer = PROSE;
    const user = userEvent.setup();
    await askAttached(user);
    await user.click(screen.getByRole('button', { name: tChat.context.previewSend }));
    await screen.findByTestId('msg-assistant');
    await waitFor(() => expect(screen.getByTestId('msg-assistant')).toHaveTextContent(PROSE));
    expect(screen.queryByTestId('chat-proposal')).toBeNull();
  });

  it('a two-line answer that is no plan gets no card either', async () => {
    answer = 'Gern geschehen.\nMelde dich, wenn du mehr brauchst.';
    const user = userEvent.setup();
    await askAttached(user);
    await user.click(screen.getByRole('button', { name: tChat.context.previewSend }));
    await waitFor(() =>
      expect(screen.getByTestId('msg-assistant')).toHaveTextContent('Gern geschehen.'),
    );
    expect(screen.queryByTestId('chat-proposal')).toBeNull();
  });
});

describe('the attach switch and the preview', () => {
  const switchBox = () => screen.getByRole('checkbox', { name: new RegExp(tChat.context.attach) });

  it('switched off before sending: nothing is previewed, and it stays off after sending', async () => {
    const user = userEvent.setup();
    view('/chat?attach=planner');
    await screen.findByDisplayValue(tChat.context.attachPrefill);
    expect(switchBox()).toBeChecked();
    await user.click(switchBox());
    expect(switchBox()).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: tChat.send }));
    await screen.findByTestId('msg-assistant');
    expect(screen.queryByTestId('chat-context-preview')).toBeNull();
    // The user's choice is kept: the next question is not attached either.
    expect(switchBox()).not.toBeChecked();
    const [question] = (await messageRepo.active().toArray()).filter((m) => m.role === 'user');
    expect(question!.context).toBeUndefined();
    expect(question!.contextEngine).toBeUndefined();
  });

  it('the confirmed preview stores the engine it was shown for', async () => {
    const user = userEvent.setup();
    await askAttached(user);
    await user.click(screen.getByRole('button', { name: tChat.context.previewSend }));
    await screen.findByTestId('msg-assistant');
    const [question] = (await messageRepo.active().toArray()).filter((m) => m.role === 'user');
    expect(question!.context).toMatch(/Heute: Montag/);
    expect(question!.contextEngine).toBe('local');
  });

  it('a module that cannot be read is named in the preview, not reported as „nothing found“', async () => {
    const source = (await loadChatContext(plannerManifest))!;
    const spy = vi.spyOn(source, 'build').mockRejectedValue(new Error('boom'));
    try {
      const user = userEvent.setup();
      view('/chat?attach=planner');
      await screen.findByDisplayValue(tChat.context.attachPrefill);
      await user.click(await screen.findByRole('button', { name: tChat.send }));
      const failed = await screen.findByTestId('chat-context-failed');
      expect(failed).toHaveTextContent('konnte gerade nicht gelesen werden');
      expect(failed).toHaveTextContent(plannerManifest.name);
      expect(screen.queryByText(tChat.context.nothing)).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });

  it('the estimate line: local says it stays here; the cloud one counts only what is sent along (no answer)', async () => {
    const user = userEvent.setup();
    await askAttached(user);
    expect(screen.getByTestId('chat-context-estimate')).toHaveTextContent(
      'bleibt auf diesem Gerät, kostet nichts',
    );
    // The cloud line needs a priced provider, which this harness has none of: the wording is pinned directly.
    expect(tChat.context.estimateCloud('100', 'ca. 0,01 $')).toContain('(ohne Antwort)');
  });
});

describe('ProposalCard', () => {
  async function card() {
    const source = (await loadChatContext(plannerManifest))!;
    return render(
      <MemoryRouter>
        <ProposalCard manifest={plannerManifest} source={source} text={PLAN} />
      </MemoryRouter>,
    );
  }

  it('offers „Vorschau ansehen“ and the module’s own title while AI writing is on', async () => {
    await card();
    expect(
      await screen.findByRole('button', { name: tChat.context.proposalOpen }),
    ).toBeInTheDocument();
    expect(screen.getByText(tPlanner.chatAi.proposalTitle)).toBeInTheDocument();
    expect(screen.queryByText(tChat.context.writeOff)).toBeNull();
  });

  it('with AI writing switched off globally: the „ausgeschaltet“ line and no button', async () => {
    await setSettings('ai.write', { enabled: false });
    await card();
    expect(await screen.findByText(tChat.context.writeOff)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: tChat.context.proposalOpen })).toBeNull();
  });

  it('modulesOff does not gate the button any more: only the global AI-write switch does', async () => {
    await setSettings('ai.write', { enabled: true, modulesOff: ['planner'] });
    await card();
    expect(
      await screen.findByRole('button', { name: tChat.context.proposalOpen }),
    ).toBeInTheDocument();
    expect(screen.queryByText(tChat.context.writeOff)).toBeNull();
  });

  it('while the setting is still loading there is no button yet', async () => {
    await card();
    // First paint, before the settings arrived: neither the proposal button nor the „ausgeschaltet“ line.
    expect(screen.queryByRole('button', { name: tChat.context.proposalOpen })).toBeNull();
    expect(screen.queryByText(tChat.context.writeOff)).toBeNull();
    expect(
      await screen.findByRole('button', { name: tChat.context.proposalOpen }),
    ).toBeInTheDocument();
  });

  it('switched off: the line and a button to Settings → KI instead of the proposal button', async () => {
    await setSettings('ai.write', { enabled: false });
    await card();
    expect(await screen.findByText(tChat.context.writeOff)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: tChat.errorCard.openAiSettings }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: tChat.context.proposalOpen })).toBeNull();
  });

  it('another module in modulesOff leaves the planner’s card alone', async () => {
    await setSettings('ai.write', { enabled: true, modulesOff: ['todos'] });
    await card();
    expect(
      await screen.findByRole('button', { name: tChat.context.proposalOpen }),
    ).toBeInTheDocument();
  });
});

const emptyThread: Thread = {
  title: 'Neuer Chat',
  autoTitle: true,
  pinned: false,
  archived: false,
  engine: 'local',
  contextModules: ['planner'],
  tokensIn: 0,
  tokensOut: 0,
  costUsd: 0,
};

describe('the proposal card sits under answers only', () => {
  it('a user message whose text looks like a plan gets no card; the answer under it does', async () => {
    const thread = await threadRepo.create(emptyThread);
    await messageRepo.create({ threadId: thread.id, role: 'user', content: PLAN });
    await messageRepo.create({ threadId: thread.id, role: 'assistant', content: PLAN });
    view(`/chat?t=${thread.id}`);
    const user = await screen.findByTestId('msg-user');
    const answer = await screen.findByTestId('msg-assistant');
    // Exactly one card, and it is in the answer's article, not in the question's.
    expect(await screen.findAllByTestId('chat-proposal')).toHaveLength(1);
    expect(within(user).queryByTestId('chat-proposal')).toBeNull();
    expect(within(answer).queryByTestId('chat-proposal')).not.toBeNull();
  });

  it('after applying, the status line says so in a live region', async () => {
    const user = userEvent.setup();
    const source = (await loadChatContext(plannerManifest))!;
    render(
      <MemoryRouter>
        <ProposalCard manifest={plannerManifest} source={source} text={PLAN} />
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole('button', { name: tChat.context.proposalOpen }));
    const apply = await screen.findByRole('button', { name: tPlanner.chatAi.apply });
    await waitFor(() => expect(apply).toBeEnabled());
    await user.click(apply);
    const card = screen.getByTestId('chat-proposal');
    const line = await within(card).findByText(tPlanner.chatAi.proposalDone);
    expect(line).toHaveAttribute('role', 'status');
  });
});

describe('?attach=planner', () => {
  it('uses the existing empty chat with exactly the planner attached instead of creating a second one', async () => {
    const thread = await threadRepo.create(emptyThread);
    view('/chat?attach=planner');
    await screen.findByDisplayValue(tChat.context.attachPrefill);
    expect(await threadRepo.active().count()).toBe(1);
    expect((await threadRepo.active().toArray())[0]!.id).toBe(thread.id);
  });

  it('creates one when the existing chat has been asked already', async () => {
    const thread = await threadRepo.create(emptyThread);
    await messageRepo.create({ threadId: thread.id, role: 'user', content: 'Hallo' });
    view('/chat?attach=planner');
    await screen.findByDisplayValue(tChat.context.attachPrefill);
    expect(await threadRepo.active().count()).toBe(2);
  });

  it('does nothing while AI is off', async () => {
    await switchAiOff('device');
    try {
      view('/chat?attach=planner');
      expect(await screen.findByText(tChat.aiOff)).toBeInTheDocument();
      expect(screen.queryByDisplayValue(tChat.context.attachPrefill)).toBeNull();
      expect(await threadRepo.active().count()).toBe(0);
    } finally {
      await switchAiOn();
    }
  });
});
