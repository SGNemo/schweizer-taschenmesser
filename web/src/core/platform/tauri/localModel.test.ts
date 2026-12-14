import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(async (_cmd: string, _args?: unknown): Promise<unknown> => ({ text: '' })),
}));

vi.mock('@tauri-apps/api/core', () => ({
  invoke: mocks.invoke,
  Channel: class {
    onmessage: (msg: unknown) => void = () => {};
  },
}));

import { createLocalModel } from './localModel';

beforeEach(() => vi.clearAllMocks());

const argsOf = () => mocks.invoke.mock.calls[0]![1] as Record<string, unknown>;

describe('native local model bridge: llm_generate', () => {
  it('sends no sampling when none is given (the shell stays greedy)', async () => {
    await createLocalModel(true).generate({ prompt: 'p', grammar: 'g', maxTokens: 9 });
    expect(mocks.invoke.mock.calls[0]![0]).toBe('llm_generate');
    expect(argsOf()).toMatchObject({ prompt: 'p', grammar: 'g', maxTokens: 9, sampling: null });
  });

  it('passes the sampling parameters in the shell’s field names', async () => {
    const sampling = { temperature: 0.7, topP: 0.9, repeatPenalty: 1.1, seed: 42 };
    await createLocalModel(true).generate({ prompt: 'p', maxTokens: 9, sampling });
    expect(argsOf()).toMatchObject({ grammar: null, sampling });
  });
});
