// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LOCAL_MODELS } from '@/core/ai/local/catalogue';
import { switchAiOff, switchAiOn } from '@/core/ai/switch';
import { writeLocalPrefs } from '@/core/ai/local/prefs';
import { db } from '@/core/db/db';
import { setPlatform } from '@/core/platform';
import { createFakeLocalModel } from '@/core/platform/fakeLocalModel';
import { createWebPlatform } from '@/core/platform/web';
import { tOnboarding } from '@/strings.onboarding';
import { tLegal } from '@/strings.legal';
import { messageRepo, threadRepo } from '../repo';
import ChatPage from '../routes/ChatView';
import { tChat } from '@/strings.chat';
const entry = LOCAL_MODELS[0]!;

beforeEach(async () => {
  for (const name of ['chat_thread', 'chat_message', '_aiUsage', '_settings'])
    await db.table(name).clear();
  localStorage.clear();
  setPlatform({
    ...createWebPlatform(),
    localModel: createFakeLocalModel({
      models: [{ file: entry.file, bytes: entry.bytes }],
      answer: () => 'Das ist **eine** Antwort.',
    }),
  });
  writeLocalPrefs({ file: entry.file, first: true, autoLoad: true });
});
afterEach(() => setPlatform(undefined));

const view = (path = '/chat') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <ChatPage />
    </MemoryRouter>,
  );

describe('ChatPage', () => {
  it('creates no chat by itself in an empty profile: the example chat comes only from the seed (U38)', async () => {
    view();
    expect(await screen.findByText(tChat.empty)).toBeInTheDocument();
    expect(await threadRepo.active().count()).toBe(0);
  });

  it('keeps „Archivierte anzeigen“ in the page’s ⋯, not as a control above the list (QA 7 HD3)', async () => {
    view();
    await screen.findByText(tChat.empty);
    expect(screen.queryByRole('checkbox', { name: tChat.showArchived })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: tOnboarding.pageMenu }));
    const item = await screen.findByRole('menuitemcheckbox', { name: tChat.showArchived });
    expect(item).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(item);
    await userEvent.click(screen.getByRole('button', { name: tOnboarding.pageMenu }));
    expect(
      await screen.findByRole('menuitemcheckbox', { name: tChat.showArchived }),
    ).toHaveAttribute('aria-checked', 'true');
  });

  const noModel = () =>
    setPlatform({
      ...createWebPlatform(),
      localModel: createFakeLocalModel({ models: [], answer: () => '' }),
    });
  const aChat = (title: string) =>
    threadRepo.create({
      title,
      autoTitle: false,
      pinned: false,
      archived: false,
      engine: 'router',
      contextModules: [],
      tokensIn: 0,
      tokensOut: 0,
      costUsd: 0,
    });

  it('keeps the search one step below the setup hint, from the second chat on (U52, QA 8 D3 §4)', async () => {
    noModel();
    await aChat('Eins');
    const { unmount } = view();
    await screen.findByTestId('chat-setup-hint');
    await screen.findByText('Eins');
    // One chat: nothing to search yet.
    expect(screen.queryByRole('searchbox')).toBeNull();
    unmount();
    await aChat('Zwei');
    view();
    const hint = await screen.findByTestId('chat-setup-hint');
    const search = await screen.findByRole('searchbox');
    expect(search.closest('[data-after-hint]')).not.toBeNull();
    // The order stays: the set-up step first, the search below it.
    expect(hint.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('starts with an empty state that holds the one filled button; the head steps back (Identity 4.0, was C23)', async () => {
    view();
    const empty = await screen.findByTestId('chat-empty');
    expect(within(empty).getByText(tChat.empty)).toBeInTheDocument();
    const buttons = screen.getAllByRole('button', { name: new RegExp(tChat.newChat) });
    expect(buttons).toHaveLength(2);
    // One filled button on the view: the empty state's; "Neuer Chat" in the head is secondary meanwhile.
    expect(buttons.filter((b) => b.getAttribute('data-variant') === 'primary')).toHaveLength(1);
    expect(within(empty).getByRole('button', { name: tChat.newChat })).toHaveAttribute(
      'data-variant',
      'primary',
    );
  });

  it('shows no „Neuer Chat“ while the set-up empty state is the one action (QA 8 T4-O21, was C23)', async () => {
    noModel();
    view();
    const hint = await screen.findByTestId('chat-setup-hint');
    expect(within(hint).getByText(tChat.setup.sentence)).toBeInTheDocument();
    expect(within(hint).getByRole('button', { name: tChat.setup.action })).toHaveAttribute(
      'data-variant',
      'primary',
    );
    // Without an AI a chat could not answer: the action is not shown (no greyed button, no greyed plus).
    expect(screen.queryByRole('button', { name: new RegExp(tChat.newChat) })).toBeNull();
    expect(screen.queryByTestId('chat-empty')).toBeNull();
  });

  it('points „KI einrichten“ to the local model download until a model or provider is set up', async () => {
    noModel();
    render(
      <MemoryRouter initialEntries={['/chat']}>
        <Routes>
          <Route path="/chat" element={<ChatPage />} />
          <Route path="/chat/models" element={<p>models page</p>} />
        </Routes>
      </MemoryRouter>,
    );
    const hint = await screen.findByTestId('chat-setup-hint');
    await userEvent.click(within(hint).getByRole('button', { name: tChat.setup.action }));
    expect(await screen.findByText('models page')).toBeInTheDocument();
  });

  it('without an AI: exactly one button to the AI set-up, none disabled, the example chat reachable', async () => {
    noModel();
    await aChat(tChat.seed.title);
    view();
    const hint = await screen.findByTestId('chat-setup-hint');
    const setupButtons = screen.getAllByRole('button', { name: tChat.setup.action });
    expect(setupButtons).toHaveLength(1);
    expect(hint).toContainElement(setupButtons[0]!);
    expect(screen.getAllByRole('button').filter((b) => b.hasAttribute('disabled'))).toEqual([]);
    expect(await screen.findByRole('heading', { name: tChat.chats })).toBeInTheDocument();
    await userEvent.click(await screen.findByText(tChat.seed.title));
    // The chat opens: its own set-up line stands above it.
    await waitFor(() => expect(screen.queryByRole('heading', { name: tChat.chats })).toBeNull());
    expect(await screen.findByTestId('chat-setup-hint')).toBeInTheDocument();
  });

  it('shows no setup hint once a model is downloaded', async () => {
    view();
    expect(await screen.findByText(tChat.empty)).toBeInTheDocument();
    expect(screen.queryByTestId('chat-setup-hint')).toBeNull();
  });

  it('shows a calm notice instead of the chat while "KI abschalten" is on', async () => {
    await threadRepo.create({
      title: 'Alt',
      autoTitle: false,
      pinned: false,
      archived: false,
      engine: 'local',
      contextModules: [],
      tokensIn: 0,
      tokensOut: 0,
      costUsd: 0,
    });
    await switchAiOff('device');
    try {
      view();
      expect(await screen.findByText(tChat.aiOff)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: tChat.newChat })).toBeNull();
    } finally {
      await switchAiOn();
    }
  });

  it('creates a chat, asks the local model and shows the formatted answer', async () => {
    const user = userEvent.setup();
    await threadRepo.create({
      title: 'Test',
      autoTitle: true,
      pinned: false,
      archived: false,
      engine: 'local',
      contextModules: [],
      tokensIn: 0,
      tokensOut: 0,
      costUsd: 0,
    });
    view();
    await user.click(await screen.findByRole('button', { name: /Test/ }));
    await user.type(await screen.findByPlaceholderText(tChat.placeholder), 'Hallo Welt');
    await user.click(screen.getByRole('button', { name: tChat.send }));
    const answer = await screen.findByTestId('msg-assistant');
    expect(within(answer).getByText('eine').tagName).toBe('STRONG');
    expect(within(answer).getByText(tChat.stageLocal)).toBeInTheDocument();
    await waitFor(async () => expect((await messageRepo.active().toArray()).length).toBe(2));
  });

  it('shows a clear message instead of a reply when no engine is set up, and keeps the question', async () => {
    const user = userEvent.setup();
    const thread = await threadRepo.create({
      title: 'Cloud',
      autoTitle: true,
      pinned: false,
      archived: false,
      engine: 'router',
      contextModules: [],
      tokensIn: 0,
      tokensOut: 0,
      costUsd: 0,
    });
    view(`/chat?t=${thread.id}`);
    await user.type(await screen.findByPlaceholderText(tChat.placeholder), 'Frage ohne Anbieter');
    await user.click(screen.getByRole('button', { name: tChat.send }));
    expect(await screen.findByTestId('chat-error')).toHaveTextContent(tChat.errors['no-engine']!);
    expect(await screen.findByText('Frage ohne Anbieter')).toBeInTheDocument();
  });

  it('tells that text leaves the device with a provider, and offers "KI abschalten" (not with the local model)', async () => {
    const base = {
      autoTitle: true,
      pinned: false,
      archived: false,
      contextModules: [],
      tokensIn: 0,
      tokensOut: 0,
      costUsd: 0,
    };
    const cloud = await threadRepo.create({ ...base, title: 'Cloud', engine: 'router' });
    const local = await threadRepo.create({ ...base, title: 'Lokal', engine: 'local' });
    view(`/chat?t=${cloud.id}`);
    const hint = await screen.findByTestId('chat-cloud-hint');
    expect(hint).toHaveTextContent(tLegal.de.chat.cloudHint);
    expect(
      within(hint).getByRole('button', { name: tLegal.de.chat.offAction }),
    ).toBeInTheDocument();
    cleanup();
    view(`/chat?t=${local.id}`);
    await screen.findByPlaceholderText(tChat.placeholder);
    expect(screen.queryByTestId('chat-cloud-hint')).toBeNull();
  });

  it('deletes a chat only after confirmation', async () => {
    const user = userEvent.setup();
    const thread = await threadRepo.create({
      title: 'Weg damit',
      autoTitle: false,
      pinned: false,
      archived: false,
      engine: 'router',
      contextModules: [],
      tokensIn: 0,
      tokensOut: 0,
      costUsd: 0,
    });
    view(`/chat?t=${thread.id}`);
    // Rarely used actions sit in the head's one ⋯ menu (the list page has a ⋯ of its own: wait for the chat).
    await screen.findByRole('heading', { name: 'Weg damit' });
    await user.click(screen.getByRole('button', { name: tChat.more }));
    await user.click(await screen.findByRole('menuitem', { name: tChat.delete }));
    expect(await threadRepo.get(thread.id)).toBeDefined();
    await user.click(await screen.findByTestId('chat-delete-confirm'));
    await waitFor(async () => expect(await threadRepo.get(thread.id)).toBeUndefined());
  });
});
