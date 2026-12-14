// @vitest-environment jsdom
/**
 * The head badge prices a model with the provider entry's own price when it is the entry's own model
 * (also when the chat stores that model itself), not only with the built-in table.
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { entryFromPreset, saveAiConfig, type AiConfig } from '@/core/ai/config';
import { db } from '@/core/db/db';
import { SetupBadges } from '../components/SetupBadges';
import { useThreadSetup } from '../components/useThreadSetup';
import type { Thread } from '../schema';

type Props = Pick<Thread, 'engine' | 'providerId' | 'model' | 'effort'>;

function Head({ thread }: { thread: Props }) {
  const setup = useThreadSetup(thread);
  return (
    <SetupBadges
      thread={thread}
      threadId="t1"
      setup={setup}
      modelOpen={false}
      onModelOpen={() => {}}
      onOtherModel={() => {}}
    />
  );
}

async function configWith(price?: { inputPerMTok: number; outputPerMTok: number }) {
  const entry = {
    ...entryFromPreset('custom', []),
    baseUrl: 'https://llm.example.org/v1',
    model: 'house-model-1',
    ...(price ? { price } : {}),
  };
  await saveAiConfig({ v: 2, providers: [entry] } as AiConfig);
  return entry;
}

beforeEach(async () => {
  await db.table('_secrets').clear();
});
afterEach(cleanup);

describe("model badge: price of the entry's own model", () => {
  it('uses the entry price for the entry model stored on the chat (custom price gives a tier)', async () => {
    const entry = await configWith({ inputPerMTok: 3, outputPerMTok: 20 }); // output 20 -> high
    render(
      <MemoryRouter>
        <Head
          thread={{
            engine: 'router',
            providerId: entry.id,
            model: 'house-model-1',
            effort: undefined,
          }}
        />
      </MemoryRouter>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('chat-model-badge')).toHaveAttribute('data-tier', 'high'),
    );
  });

  it('uses the entry price when the chat stores no model of its own', async () => {
    const entry = await configWith({ inputPerMTok: 0.1, outputPerMTok: 0.5 }); // low
    render(
      <MemoryRouter>
        <Head
          thread={{ engine: 'router', providerId: entry.id, model: undefined, effort: undefined }}
        />
      </MemoryRouter>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('chat-model-badge')).toHaveAttribute('data-tier', 'low'),
    );
  });

  it("a model that is not the entry's own stays unknown (no entry price borrowed)", async () => {
    const entry = await configWith({ inputPerMTok: 3, outputPerMTok: 20 });
    render(
      <MemoryRouter>
        <Head
          thread={{
            engine: 'router',
            providerId: entry.id,
            model: 'other-model',
            effort: undefined,
          }}
        />
      </MemoryRouter>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('chat-model-badge')).toHaveAttribute('data-tier', 'unknown'),
    );
  });
});
