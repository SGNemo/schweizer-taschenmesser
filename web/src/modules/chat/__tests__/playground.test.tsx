// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LOCAL_MODELS } from '@/core/ai/local/catalogue';
import { writeLocalPrefs } from '@/core/ai/local/prefs';
import { db } from '@/core/db/db';
import { setPlatform } from '@/core/platform';
import { createFakeLocalModel } from '@/core/platform/fakeLocalModel';
import { createWebPlatform } from '@/core/platform/web';
import { tChat } from '@/strings.chat';
import ChatPlayground from '../routes/ChatPlayground';

const entry = LOCAL_MODELS[0]!;
const p = tChat.playground;

const view = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/chat/playground" element={<ChatPlayground />} />
        <Route path="/chat" element={<p>chat</p>} />
      </Routes>
    </MemoryRouter>,
  );

/** Narrow layout: the two panes are tabs; the wide layout shows both. */
async function openTab(name: string) {
  const tab = screen.queryByRole('button', { name });
  if (tab) await userEvent.setup().click(tab);
}

beforeEach(async () => {
  for (const name of ['chat_thread', 'chat_message', 'chat_profile', '_settings'])
    await db.table(name).clear();
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => setPlatform(undefined));

function useFake() {
  setPlatform({
    ...createWebPlatform(),
    localModel: createFakeLocalModel({
      models: [{ file: entry.file, bytes: entry.bytes }],
      answer: () => 'FAKE-ANTWORT',
    }),
  });
  writeLocalPrefs({ file: entry.file, first: true, autoLoad: true });
}

describe('chat playground', () => {
  it('shows one note and no form without a local runtime', async () => {
    setPlatform(createWebPlatform());
    view('/chat/playground?profile=new');
    expect(await screen.findByTestId('playground-no-runtime')).toBeInTheDocument();
    expect(screen.queryByTestId('profile-name')).toBeNull();
  });

  it('starts empty, saves a new profile and then offers to use it', async () => {
    useFake();
    const user = userEvent.setup();
    const first = view('/chat/playground');
    expect(await screen.findByTestId('playground-empty')).toBeInTheDocument();
    first.unmount();

    view('/chat/playground?profile=new');
    await user.type(await screen.findByTestId('profile-name'), 'Knapp');
    await user.click(screen.getByTestId('profile-save'));
    await waitFor(async () => expect(await db.table('chat_profile').count()).toBe(1));
    expect((await db.table('chat_profile').toArray())[0]).toMatchObject({ name: 'Knapp' });
    expect(await screen.findByTestId('profile-use')).toBeInTheDocument();
  });

  it('tries the profile and, with the switch, the base model beside it', async () => {
    useFake();
    const user = userEvent.setup();
    view('/chat/playground?profile=new');
    await screen.findByTestId('profile-name');
    await openTab(p.tabTry);
    await user.type(await screen.findByTestId('profile-try-question'), 'Wie geht es?');
    await user.click(screen.getByTestId('profile-try-run'));
    const answer = await screen.findByTestId('profile-try-answer');
    await waitFor(() => expect(answer).toHaveTextContent('FAKE-ANTWORT'));
    await waitFor(() =>
      expect(screen.getByTestId('profile-try-answer-figures')).toHaveTextContent(/Tokens/),
    );
    expect(screen.queryByTestId('profile-try-base')).toBeNull();

    await user.click(screen.getByLabelText(p.compare));
    await user.click(screen.getByTestId('profile-try-run'));
    const baseAnswer = await screen.findByTestId('profile-try-base');
    await waitFor(() => expect(baseAnswer).toHaveTextContent('FAKE-ANTWORT'));
  });

  it('warns when instructions and examples do not fit the budget', async () => {
    useFake();
    const user = userEvent.setup();
    view('/chat/playground?profile=new');
    fireEvent.change(await screen.findByTestId('profile-instructions'), {
      target: { value: 'x'.repeat(2400) },
    });
    await user.click(screen.getByTestId('profile-add-example'));
    const example = await screen.findByTestId('profile-example');
    const [question, answer] = Array.from(example.querySelectorAll('textarea, input'));
    fireEvent.change(question!, { target: { value: 'q'.repeat(100) } });
    fireEvent.change(answer!, { target: { value: 'a'.repeat(100) } });
    expect(await screen.findByTestId('profile-example-not-sent')).toBeInTheDocument();
    expect(screen.getByTestId('profile-budget-over')).toBeInTheDocument();
  });
});
