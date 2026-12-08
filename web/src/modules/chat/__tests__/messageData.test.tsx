// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Stored } from '@/core/db/types';
import { tChat } from '@/strings.chat';
import { MessageView } from '../components/MessageView';
import type { ChatEngine, Message } from '../schema';

afterEach(cleanup);

const question = (extra: Partial<Message> = {}) =>
  ({
    id: 'q',
    threadId: 't',
    role: 'user',
    content: 'Wie viel?',
    createdAt: 1,
    updatedAt: 1,
    ...extra,
  }) as Stored<Message>;

function show(message: Stored<Message>, engine: ChatEngine | null) {
  render(
    <MessageView
      message={message}
      engine={engine}
      busy={false}
      isLastAnswer={false}
      onRegenerate={vi.fn()}
      onEdit={vi.fn()}
    />,
  );
}

describe('a question with attached data', () => {
  it('its editor says the data does not go along; one without data shows no hint', async () => {
    show(question({ context: '- Miete: 900 €', contextEngine: 'local' }), 'local');
    await userEvent.click(screen.getByRole('button', { name: tChat.edit }));
    expect(screen.getByText(tChat.context.editNoData)).toBeInTheDocument();
    cleanup();
    show(question(), 'local');
    await userEvent.click(screen.getByRole('button', { name: tChat.edit }));
    expect(screen.queryByText(tChat.context.editNoData)).toBeNull();
  });

  it('the badge says it went along when it was previewed for the thread’s engine', () => {
    show(question({ context: 'D', contextEngine: 'router' }), 'router');
    expect(screen.getByText(tChat.context.attached)).toBeInTheDocument();
    expect(screen.getByText('Mit Daten aus der App')).toBeInTheDocument();
    expect(screen.queryByText(tChat.context.notSent)).toBeNull();
  });

  it('the badge says „Daten nicht mitgeschickt“ for another engine or none on a router thread', () => {
    show(question({ context: 'D', contextEngine: 'local' }), 'router');
    expect(screen.getByText('Daten nicht mitgeschickt')).toBeInTheDocument();
    cleanup();
    // Older, synced question without `contextEngine` counts as local.
    show(question({ context: 'D' }), 'router');
    expect(screen.getByText(tChat.context.notSent)).toBeInTheDocument();
    expect(screen.queryByText(tChat.context.attached)).toBeNull();
  });
});
