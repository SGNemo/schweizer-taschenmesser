import { describe, expect, it } from 'vitest';
import { entryFromPreset } from './config';
import { testConnection } from './testConnection';

function fetching(body: unknown): typeof fetch {
  return (async () =>
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })) as typeof fetch;
}

const entry = () => ({
  ...entryFromPreset('groq', []),
  model: 'llama-test',
});

describe('testConnection usage', () => {
  it('reports the token counts the provider returned', async () => {
    const res = await testConnection(
      entry(),
      'k',
      fetching({
        model: 'llama-test',
        choices: [{ message: { content: 'ok' } }],
        usage: { prompt_tokens: 12, completion_tokens: 1 },
      }),
    );
    expect(res).toMatchObject({ ok: true, inputTokens: 12, outputTokens: 1 });
    expect(res).not.toHaveProperty('unreported');
  });

  it('a provider without usage is a success flagged unreported (placeholders are 0)', async () => {
    const res = await testConnection(
      entry(),
      'k',
      fetching({ model: 'llama-test', choices: [{ message: { content: 'ok' } }] }),
    );
    expect(res).toMatchObject({ ok: true, unreported: true, inputTokens: 0, outputTokens: 0 });
  });
});
