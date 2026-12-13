// @vitest-environment jsdom
/**
 * A throw outside the engine's own answer (here: the router cannot be built) must not leave the chat
 * „busy“: the error card shows and the composer takes a new question.
 */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultAiConfig, entryFromPreset, saveAiConfig } from '@/core/ai/config';
import type * as ConfigModule from '@/core/ai/config';
import { switchAiOn } from '@/core/ai/switch';
import { db } from '@/core/db/db';
import { tChat } from '@/strings.chat';
import { threadRepo } from '../repo';
import { ThreadView } from '../components/ThreadView';

vi.mock('@/core/ai/config', async (importOriginal) => {
  const actual = await importOriginal<typeof ConfigModule>();
  return {
    ...actual,
    createRouterProvider: async () => {
      throw new Error('router broke');
    },
  };
});

beforeEach(async () => {
  for (const name of ['chat_thread', 'chat_message', '_aiUsage', '_settings'])
    await db.table(name).clear();
  await switchAiOn();
  const a = { ...entryFromPreset('anthropic'), label: 'Claude Test', keySet: true };
  await saveAiConfig({ ...defaultAiConfig(), providers: [a] });
});
afterEach(cleanup);

describe('chat: a throw while answering', () => {
  it('shows the error card and leaves the chat ready for the next question', async () => {
    const user = userEvent.setup();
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
    await user.type(await screen.findByPlaceholderText(tChat.placeholder), 'Und weiter?');
    await user.click(screen.getByRole('button', { name: tChat.send }));

    expect(await screen.findByTestId('chat-error')).toHaveAttribute('data-code', 'unavailable');
    expect(screen.queryByRole('button', { name: tChat.stop })).toBeNull();
    await user.type(screen.getByPlaceholderText(tChat.placeholder), 'Noch mal');
    expect(screen.getByRole('button', { name: tChat.send })).toBeEnabled();
  });
});
