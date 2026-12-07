// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { entryFromPreset, keyName, providerRef } from '@/core/ai/config';
import { db } from '@/core/db/db';
import { defaultChatEntry, repairProviderModels } from '../providerChoice';
import { threadRepo } from '../repo';
import type { Thread } from '../schema';

const base: Thread = {
  title: 'Chat',
  autoTitle: true,
  pinned: false,
  archived: false,
  engine: 'router',
  contextModules: [],
  tokensIn: 0,
  tokensOut: 0,
  costUsd: 0,
};

const ollama = { ...entryFromPreset('ollama'), id: 'ollama' };
const claude = { ...entryFromPreset('anthropic'), id: 'anthropic', keySet: true };

const fakeSecrets = {
  protection: 'device-key' as const,
  get: async (name: string) => (name === keyName('anthropic') ? 'sk-test' : undefined),
  has: async () => false,
  set: async () => undefined,
  delete: async () => undefined,
};

beforeEach(async () => {
  for (const name of ['chat_thread', 'chat_message', '_secrets']) await db.table(name).clear();
});

describe('defaultChatEntry', () => {
  it('prefers the entry with a stored key over a keyless first one', () => {
    const entries = [
      { entry: ollama, key: '' },
      { entry: claude, key: 'sk-test' },
    ];
    expect(defaultChatEntry(entries)?.entry.id).toBe('anthropic');
  });

  it('falls back to the first entry when none has a key', () => {
    const entries = [
      { entry: ollama, key: '' },
      { entry: { ...claude, id: 'other' }, key: '' },
    ];
    expect(defaultChatEntry(entries)?.entry.id).toBe('ollama');
    expect(defaultChatEntry([])).toBeUndefined();
  });
});

describe('repairProviderModels', () => {
  it('clears a chat model its provider cannot serve and keeps a fitting one', async () => {
    await db
      .table('_secrets')
      .put({ key: 'aiConfig', value: { v: 2, providers: [ollama, claude] } });
    const pin = { providerId: 'ollama', providerRef: providerRef(ollama) };
    const bad = await threadRepo.create({ ...base, ...pin, model: 'claude-sonnet-5-5' });
    const good = await threadRepo.create({ ...base, ...pin, model: 'llama3.1' });
    expect(await repairProviderModels(fakeSecrets)).toBe(1);
    expect((await threadRepo.get(bad.id))?.model).toBeUndefined();
    expect((await threadRepo.get(good.id))?.model).toBe('llama3.1');
  });
});
