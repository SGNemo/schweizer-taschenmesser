import { describe, expect, it, vi } from 'vitest';
import { AiError } from './types';

// The SDK chunk is online-only: offline before its first use the dynamic import fails.
vi.mock('@anthropic-ai/sdk', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});

describe('Claude provider offline before the SDK was loaded', () => {
  it('reports a network error, like a failed request', async () => {
    const { createClaudeProvider } = await import('./claude');
    const p = createClaudeProvider({ apiKey: 'sk-ant-test', fetch: vi.fn() as never });
    const err = await p
      .complete({ system: 's', user: 'u', tools: [] } as never)
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AiError);
    expect((err as AiError).code).toBe('network');
  });
});
