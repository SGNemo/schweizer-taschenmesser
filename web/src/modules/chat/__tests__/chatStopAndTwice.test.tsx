// @vitest-environment jsdom
/**
 * Regression: one question sent twice at once (Enter + click) is stored and answered once; "Stoppen"
 * frees the chat even if the provider ignores the signal; an answer arriving after "Stoppen" is dropped.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultAiConfig, entryFromPreset, saveAiConfig } from '@/core/ai/config';
import type * as ConfigModule from '@/core/ai/config';
import type { CompletionRequest } from '@/core/ai/providers/types';
import { switchAiOn } from '@/core/ai/switch';
import { db } from '@/core/db/db';
import { messageRepo, threadRepo } from '../repo';
import { ThreadView } from '../components/ThreadView';
import { tChat } from '@/strings.chat';

type Behaviour = (req: CompletionRequest) => Promise<string>;
const seen: CompletionRequest[] = [];
let behaviour: Behaviour = async () => 'Antwort';

vi.mock('@/core/ai/config', async (importOriginal) => {
  const actual = await importOriginal<typeof ConfigModule>();
  return {
    ...actual,
    routerEntries: async (config: ConfigModule.AiConfig) =>
      config.providers.map((entry) => ({ entry, key: 'k' })),
    createRouterProvider: async () => ({
      id: 'router',
      model: 'm',
      async complete(req: CompletionRequest) {
        seen.push(req);
        const text = await behaviour(req);
        return {
          toolCalls: [],
          text,
          usage: { inputTokens: 3, outputTokens: 2 },
          model: 'm',
          providerId: 'anthropic',
          providerLabel: 'Claude Test',
          providerRef: req.pin?.ref,
        };
      },
    }),
  };
});

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function openThread() {
  const thread = await threadRepo.create({
    title: 'Daten',
    autoTitle: false,
    pinned: false,
    archived: false,
    engine: 'router',
    contextModules: [],
    tokensIn: 0,
    tokensOut: 0,
    costUsd: 0,
    providerId: 'anthropic',
    providerLabel: 'Claude Test',
  });
  render(
    <MemoryRouter>
      <ThreadView threadId={thread.id} onBack={() => {}} />
    </MemoryRouter>,
  );
  return thread;
}

beforeEach(async () => {
  for (const name of ['chat_thread', 'chat_message', '_aiUsage', '_settings'])
    await db.table(name).clear();
  seen.length = 0;
  behaviour = async () => 'Antwort';
  await switchAiOn();
  const a = { ...entryFromPreset('anthropic'), label: 'Claude Test', keySet: true };
  await saveAiConfig({ ...defaultAiConfig(), providers: [a] });
});
afterEach(cleanup);

describe('chat: the same question sent twice at once', () => {
  it('is stored and answered once', async () => {
    behaviour = async () => {
      await sleep(50);
      return 'Antwort';
    };
    const user = userEvent.setup();
    await openThread();
    const box = await screen.findByPlaceholderText(tChat.placeholder);
    await user.type(box, 'Wie spät ist es?');
    const sendButton = screen.getByRole('button', { name: tChat.send });
    // Enter and the click land in the same tick, before the first send has finished.
    act(() => {
      fireEvent.keyDown(box, { key: 'Enter' });
      fireEvent.click(sendButton);
    });

    await screen.findByTestId('msg-assistant');
    await waitFor(() => expect(screen.queryByRole('button', { name: tChat.stop })).toBeNull());
    expect(seen).toHaveLength(1);
    const stored = await messageRepo.active().toArray();
    expect(stored.map((m) => m.role).sort()).toEqual(['assistant', 'user']);
    expect(screen.getAllByTestId('msg-assistant')).toHaveLength(1);
  });
});

describe('chat: "Stoppen"', () => {
  it('frees the chat even if the provider ignores the signal', async () => {
    behaviour = () => new Promise<string>(() => {});
    const user = userEvent.setup();
    await openThread();
    await user.type(await screen.findByPlaceholderText(tChat.placeholder), 'Hallo');
    await user.click(screen.getByRole('button', { name: tChat.send }));

    await user.click(await screen.findByRole('button', { name: tChat.stop }));

    expect(await screen.findByRole('button', { name: tChat.send })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: tChat.stop })).toBeNull();
    expect(screen.queryByTestId('chat-error')).toBeNull();
  });

  it('drops an answer that arrives after it', async () => {
    let release: () => void = () => {};
    behaviour = () =>
      new Promise<string>((resolve) => {
        release = () => resolve('Zu spät');
      });
    const user = userEvent.setup();
    const thread = await openThread();
    await user.type(await screen.findByPlaceholderText(tChat.placeholder), 'Hallo');
    await user.click(screen.getByRole('button', { name: tChat.send }));
    await user.click(await screen.findByRole('button', { name: tChat.stop }));
    await screen.findByRole('button', { name: tChat.send });

    release();
    await act(() => sleep(100));

    const stored = await messageRepo.active().toArray();
    expect(stored.filter((m) => m.threadId === thread.id).map((m) => m.role)).toEqual(['user']);
    expect(screen.queryByTestId('msg-assistant')).toBeNull();
    expect(screen.queryByTestId('chat-error')).toBeNull();
  });
});
