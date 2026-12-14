// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LOCAL_MODELS } from '@/core/ai/local/catalogue';
import { writeLocalPrefs } from '@/core/ai/local/prefs';
import { db } from '@/core/db/db';
import { setPlatform } from '@/core/platform';
import { createFakeLocalModel } from '@/core/platform/fakeLocalModel';
import { createWebPlatform } from '@/core/platform/web';
import { tChat } from '@/strings.chat';
import { profileRepo, threadRepo } from '../repo';
import ChatPage from '../routes/ChatView';
import type { Thread } from '../schema';

const entry = LOCAL_MODELS[0]!;
const base: Thread = {
  title: 'Profilchat',
  autoTitle: false,
  pinned: false,
  archived: false,
  engine: 'local',
  contextModules: [],
  tokensIn: 0,
  tokensOut: 0,
  costUsd: 0,
};

beforeEach(async () => {
  for (const name of ['chat_thread', 'chat_message', 'chat_profile', '_settings'])
    await db.table(name).clear();
  localStorage.clear();
  setPlatform({
    ...createWebPlatform(),
    localModel: createFakeLocalModel({
      models: [{ file: entry.file, bytes: entry.bytes }],
      answer: () => 'Kurz.',
    }),
  });
  writeLocalPrefs({ file: entry.file, first: true, autoLoad: true });
});
afterEach(() => setPlatform(undefined));

const view = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <ChatPage />
    </MemoryRouter>,
  );

const newProfile = () =>
  profileRepo.create({
    name: 'Knapp',
    baseModel: entry.id,
    instructions: 'Antworte in einem Satz.',
    examples: [],
    preset: 'exact',
    contextModules: ['todos'],
  });

describe('chat with a profile', () => {
  it('shows the profile instead of a model choice, no cloud hint, and the engine locked in the settings', async () => {
    const user = userEvent.setup();
    const profile = await newProfile();
    // Changed to „router“ on another device: the chat still runs on the built-in model.
    const thread = await threadRepo.create({ ...base, engine: 'router', profileId: profile.id });
    view(`/chat?t=${thread.id}`);
    await waitFor(() =>
      expect(screen.getByTestId('chat-profile-badge')).toHaveTextContent(
        tChat.profile.badge('Knapp', entry.label),
      ),
    );
    expect(screen.queryByTestId('chat-cloud-hint')).toBeNull();
    expect(screen.queryByTestId('chat-model-badge')).toBeNull();
    await user.click(screen.getByRole('button', { name: tChat.systemPrompt }));
    const lock = await screen.findByTestId('chat-profile-lock');
    expect(lock).toHaveTextContent(tChat.profile.option('Knapp'));
    expect(
      within(lock).getByRole('button', { name: tChat.profile.newWithout }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: tChat.engine })).toBeNull();
    expect(screen.queryByRole('textbox', { name: tChat.systemPrompt })).toBeNull();
  });

  it('is read-only without the runtime (browser, phone), with a note', async () => {
    setPlatform(createWebPlatform());
    const profile = await newProfile();
    const thread = await threadRepo.create({ ...base, profileId: profile.id });
    view(`/chat?t=${thread.id}`);
    expect(await screen.findByTestId('chat-profile-readonly')).toHaveTextContent(
      tChat.profile.noRuntime,
    );
    expect(screen.getByPlaceholderText(tChat.placeholder)).toBeDisabled();
    // The way out is next to the note, not hidden in the settings.
    expect(
      within(screen.getByTestId('chat-profile-readonly')).getByRole('button', {
        name: tChat.profile.newWithout,
      }),
    ).toBeInTheDocument();
  });

  it('names a missing base model and offers the models page, no provider choice', async () => {
    const user = userEvent.setup();
    const other = LOCAL_MODELS.find((m) => m.file !== entry.file)!;
    const profile = await profileRepo.create({
      name: 'Anders',
      baseModel: other.id,
      instructions: '',
      examples: [],
      preset: 'exact',
      contextModules: [],
    });
    const thread = await threadRepo.create({ ...base, profileId: profile.id });
    view(`/chat?t=${thread.id}`);
    await waitFor(() => expect(screen.getByPlaceholderText(tChat.placeholder)).toBeEnabled());
    await user.type(screen.getByPlaceholderText(tChat.placeholder), 'Hallo');
    await user.click(screen.getByRole('button', { name: tChat.send }));
    const card = await screen.findByTestId('chat-error');
    expect(card).toHaveTextContent(tChat.profile.modelMissing(other.label));
    expect(within(card).getByTestId('chat-error-models')).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: tChat.provider.pick })).toBeNull();
    expect(within(card).queryByRole('button', { name: tChat.provider.choose })).toBeNull();
  });

  it('is read-only when the profile is not on this device', async () => {
    const thread = await threadRepo.create({ ...base, profileId: 'made-on-another-pc' });
    view(`/chat?t=${thread.id}`);
    expect(await screen.findByTestId('chat-profile-readonly')).toHaveTextContent(
      tChat.profile.missing,
    );
    expect(screen.getByPlaceholderText(tChat.placeholder)).toBeDisabled();
  });

  it('a new, empty chat can take a profile: base model and module preset', async () => {
    const user = userEvent.setup();
    const profile = await newProfile();
    const thread = await threadRepo.create({ ...base, engine: 'router' });
    view(`/chat?t=${thread.id}`);
    await user.click(await screen.findByRole('button', { name: tChat.systemPrompt }));
    const select = await screen.findByRole('combobox', { name: tChat.engine });
    await within(select).findByRole('option', { name: tChat.profile.option('Knapp') });
    await user.selectOptions(select, `profile:${profile.id}`);
    await waitFor(async () =>
      expect(await threadRepo.get(thread.id)).toMatchObject({
        engine: 'local',
        profileId: profile.id,
        localModel: entry.id,
        contextModules: ['todos'],
      }),
    );
  });
});
