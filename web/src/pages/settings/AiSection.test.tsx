// @vitest-environment jsdom
import { render as rtlRender, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadAiConfig } from '@/core/ai/config';
import { clearCooldown } from '@/core/ai/router';
import { recordUsage } from '@/core/ai/usage';
import { db } from '@/core/db/db';
import { setPlatform } from '@/core/platform';
import { createFakeLocalModel } from '@/core/platform/fakeLocalModel';
import { createWebPlatform } from '@/core/platform/web';
import { useLocalModel } from '@/core/ai/local/state';
import { t } from '@/strings';
import { tAi } from '@/strings.ai';
import { tSettingsConnect } from '@/strings.settingsConnect';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { AiSection } from './AiSection';

const render = (ui: ReactElement) => rtlRender(<MemoryRouter>{ui}</MemoryRouter>);

const s = t.ai.settings;
const c = tSettingsConnect.get().ai;

beforeEach(async () => {
  clearCooldown();
  await db.table('_secrets').clear();
  await db.table('_aiUsage').clear();
});
afterEach(() => setPlatform(undefined));

/** The provider card once its form is open (the card renders a moment before it expands). */
async function cardOf(id: string) {
  const card = await screen.findByTestId(`provider-${id}`);
  await within(card).findByLabelText(s.model);
  return card;
}

/** "Anbieter hinzufügen" → the preset's tile → "Hinzufügen" (the picker is open by itself while the list is empty). */
async function addProvider(label: string) {
  const user = userEvent.setup();
  const toggle = await screen.findByRole('button', { name: s.addProvider });
  if (toggle.getAttribute('aria-expanded') !== 'true') await user.click(toggle);
  await user.click(await screen.findByRole('radio', { name: label }));
  await user.click(await screen.findByRole('button', { name: t.actions.add }));
  // `add` saves asynchronously and then closes the picker: wait for that, or the next call picks a
  // tile in a picker that is about to close (flaky under CI load).
  await waitFor(() => expect(toggle).toHaveAttribute('aria-expanded', 'false'));
  return user;
}

/** The installed app with Ollama not running; `withModel` = this build can download the local model. */
function nativeWithoutOllama(withModel: boolean) {
  const web = createWebPlatform();
  useLocalModel.setState({ status: undefined });
  setPlatform({
    ...web,
    isNative: true,
    fetch: (async () => Promise.reject(new Error('offline'))) as typeof fetch,
    ...(withModel ? { localModel: createFakeLocalModel() } : {}),
  });
}

describe('AI settings', () => {
  it('points a missing Ollama to the built-in model only when this build has one', async () => {
    nativeWithoutOllama(true);
    const first = render(<AiSection />);
    await addProvider(t.ai.providerOllama);
    expect(await screen.findByText(s.ollamaHelpNative)).toBeInTheDocument();
    first.unmount();
    await db.table('_secrets').clear();

    nativeWithoutOllama(false);
    render(<AiSection />);
    await addProvider(t.ai.providerOllama);
    expect(await screen.findByText(s.ollamaHelpNoLocal)).toBeInTheDocument();
    expect(screen.queryByText(s.ollamaHelpNative)).toBeNull();
  });

  it('starts without providers and explains the local-only mode', async () => {
    render(<AiSection />);
    expect(await screen.findByText(c.offLine)).toBeInTheDocument();
    expect(screen.getByText(s.privacy)).toBeInTheDocument();
    // Nothing set up yet: the preset tiles are open, nothing is chosen, so nothing can be added.
    expect(screen.getByRole('button', { name: s.addProvider })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByRole('button', { name: t.actions.add })).toBeDisabled();
  });

  it('shows each provider as a tile with its priority, a state word and one button', async () => {
    render(<AiSection />);
    const user = await addProvider('Groq');
    await addProvider(t.ai.providerOllama);
    const groq = await screen.findByTestId('provider-groq');
    // Ollama is put first (local before free); Groq has no key yet.
    expect(await within(groq).findByRole('img', { name: c.rank(2) })).toBeInTheDocument();
    expect(within(groq).getByText(c.stateNoKey)).toBeInTheDocument();
    // Closed: one button and no form; the open tile (the one just added) shows its form.
    expect(within(groq).getAllByRole('button')).toHaveLength(1);
    expect(within(groq).queryByLabelText(s.model)).toBeNull();
    await user.click(within(groq).getByRole('button', { name: s.edit }));
    expect(await within(groq).findByLabelText(s.model)).toBeInTheDocument();
    expect(within(groq).getByRole('button', { name: s.collapse })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('adds a free provider from a preset (with the training notice) and opens its form', async () => {
    render(<AiSection />);
    await addProvider('Groq');
    const card = await cardOf('groq');
    expect(within(card).getByText(s.tiers.free!)).toBeInTheDocument();
    expect(within(card).getByText(s.trainingNotice)).toBeInTheDocument();
    expect(await within(card).findByLabelText(s.model)).toHaveValue('llama-3.3-70b-versatile');
    expect(within(card).getByLabelText(s.baseUrl)).toHaveValue('https://api.groq.com/openai/v1');
    expect(within(card).getByText(s.browserNote)).toBeInTheDocument(); // web build
    expect((await loadAiConfig()).providers.map((p) => p.id)).toEqual(['groq']);
  });

  it('stores the key encrypted, remembers only that one exists, and never shows it again', async () => {
    render(<AiSection />);
    const user = await addProvider('Groq');
    const card = await cardOf('groq');
    await user.type(within(card).getByLabelText(s.apiKey), 'gsk-super-secret');
    await user.click(within(card).getByRole('button', { name: s.save }));
    await waitFor(async () => expect((await loadAiConfig()).providers[0]!.keySet).toBe(true));

    expect(JSON.stringify(await db.table('_secrets').toArray())).not.toContain('gsk-super-secret');
    await waitFor(() => {
      expect(within(card).getByLabelText(s.apiKey)).toHaveValue('');
      expect(within(card).getByText(new RegExp(s.apiKeySet))).toBeInTheDocument();
    });
  });

  it('keeps the providers in priority order: local first, moved with the buttons', async () => {
    render(<AiSection />);
    await addProvider('Claude (Anthropic)');
    await addProvider('Groq');
    await addProvider(t.ai.providerOllama);
    await waitFor(async () =>
      expect((await loadAiConfig()).providers.map((p) => p.id)).toEqual([
        'ollama',
        'groq',
        'anthropic',
      ]),
    );
    const user = userEvent.setup();
    // The order buttons sit in the open tile.
    await user.click(
      within(await screen.findByTestId('provider-groq')).getByRole('button', { name: s.edit }),
    );
    await user.click(await screen.findByRole('button', { name: s.moveDown('Groq') }));
    await waitFor(async () =>
      expect((await loadAiConfig()).providers.map((p) => p.id)).toEqual([
        'ollama',
        'anthropic',
        'groq',
      ]),
    );
    // the list re-renders after the stored config changed
    await waitFor(() => {
      expect(screen.getByRole('button', { name: s.moveDown('Groq') })).toBeDisabled();
      expect(
        within(screen.getByTestId('provider-groq')).getByRole('img', { name: c.rank(3) }),
      ).toBeInTheDocument();
    });
  });

  it('switches a provider off without deleting it', async () => {
    render(<AiSection />);
    const user = await addProvider(t.ai.providerOllama);
    const card = await cardOf('ollama');
    await user.click(within(card).getByRole('switch', { name: s.enabled }));
    await waitFor(async () => expect((await loadAiConfig()).providers[0]!.enabled).toBe(false));
  });

  it('saving the form does not undo the on/off switch', async () => {
    render(<AiSection />);
    const user = await addProvider(t.ai.providerOllama);
    const card = await cardOf('ollama');
    await user.click(within(card).getByRole('switch', { name: s.enabled }));
    await waitFor(async () => expect((await loadAiConfig()).providers[0]!.enabled).toBe(false));
    await user.click(within(card).getByRole('button', { name: s.save }));
    await waitFor(() => expect(within(card).getByText(s.saved)).toBeInTheDocument());
    expect((await loadAiConfig()).providers[0]!.enabled).toBe(false);
  });

  it('saves limits and prices as numbers (German decimal comma accepted)', async () => {
    render(<AiSection />);
    const user = await addProvider('Mistral');
    const card = await cardOf('mistral');
    const requests = within(card).getByLabelText(s.limitRequests);
    await user.clear(requests);
    await user.type(requests, '40');
    const cost = within(card).getByLabelText(s.limitCost);
    await user.clear(cost);
    await user.type(cost, '1,5');
    const priceIn = within(card).getByLabelText(s.priceIn);
    await user.clear(priceIn);
    await user.type(priceIn, '0,25');
    await user.click(within(card).getByRole('button', { name: s.save }));
    await waitFor(async () => {
      const entry = (await loadAiConfig()).providers[0]!;
      expect(entry.limits).toEqual({ requestsPerDay: 40, costUsdPerMonth: 1.5 });
      expect(entry.price).toMatchObject({ inputPerMTok: 0.25 });
    });
  });

  it('shows statistics per provider from the usage log', async () => {
    render(<AiSection />);
    await addProvider('Groq');
    await recordUsage(
      {
        provider: 'groq',
        model: 'm',
        inputTokens: 700,
        outputTokens: 30,
        cacheHit: false,
        outcome: 'ok',
        viaFallback: true,
        costUsd: 0,
      },
      db,
    );
    await recordUsage(
      {
        provider: 'groq',
        model: 'm',
        inputTokens: 0,
        outputTokens: 0,
        cacheHit: false,
        outcome: 'error',
        errorCode: 'rate-limit',
      },
      db,
    );
    const stats = await screen.findByTestId('stats-groq');
    await waitFor(() => expect(stats).toHaveTextContent(s.stats(1, 1, 1)));
    expect(stats).toHaveTextContent(s.statsTokens(700, 30));
  });

  it('the test line shows no token counts when the provider reports no usage', async () => {
    setPlatform({
      ...createWebPlatform(),
      fetch: vi.fn(
        async () =>
          new Response(
            JSON.stringify({ model: 'llama-test', choices: [{ message: { content: 'ok' } }] }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          ),
      ) as typeof fetch,
    });
    render(<AiSection />);
    const user = await addProvider('Groq');
    const card = await cardOf('groq');
    await user.type(within(card).getByLabelText(s.apiKey), 'gsk-typed');
    await user.click(within(card).getByRole('button', { name: s.test }));
    const line = await within(card).findByTestId('test-groq');
    await waitFor(() => expect(line).toHaveTextContent(/^Verbindung steht · \d+ ms · llama-test$/));
    expect(line).not.toHaveTextContent('Token');
    // No zero count either (the latency itself may contain a 0, e.g. "10 ms").
    expect(line).not.toHaveTextContent(/·\s*0(?![\d\s]*ms)/);
  });

  it('tests the connection with the entered key – success and a rejected key', async () => {
    const calls: RequestInit[] = [];
    let status = 200;
    setPlatform({
      ...createWebPlatform(),
      fetch: vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        calls.push(init ?? {});
        return new Response(
          JSON.stringify(
            status === 200
              ? {
                  model: 'llama-test',
                  choices: [{ message: { content: 'ok' } }],
                  usage: { prompt_tokens: 12, completion_tokens: 1 },
                }
              : { error: { message: 'bad key' } },
          ),
          { status, headers: { 'content-type': 'application/json' } },
        );
      }) as typeof fetch,
    });
    render(<AiSection />);
    const user = await addProvider('Groq');
    const card = await cardOf('groq');
    await user.type(within(card).getByLabelText(s.apiKey), 'gsk-typed');
    await user.click(within(card).getByRole('button', { name: s.test }));
    expect(await within(card).findByTestId('test-groq')).toHaveTextContent(
      /^Verbindung steht · \d+ ms · llama-test · 12 \+ 1 Token$/,
    );
    expect(String((calls[0]!.headers as Record<string, string>).authorization)).toBe(
      'Bearer gsk-typed',
    );
    expect(String(calls[0]!.body)).toContain('ping');

    status = 401;
    await user.click(within(card).getByRole('button', { name: s.test }));
    // The same words as the chat's error card: what happened and where to fix it; the provider's
    // message stays folded.
    await waitFor(() =>
      expect(within(card).getByTestId('test-groq')).toHaveTextContent(tAi.failure.auth.title),
    );
    const result = within(card).getByTestId('test-groq');
    expect(result).toHaveTextContent(tAi.failure.auth.body);
    expect(result).toHaveTextContent('HTTP 401 · HTTP 401: bad key');
  });

  it('removes a provider after confirmation, together with its key', async () => {
    render(<AiSection />);
    const user = await addProvider('Groq');
    const card = await cardOf('groq');
    await user.type(within(card).getByLabelText(s.apiKey), 'gsk-x');
    await user.click(within(card).getByRole('button', { name: s.save }));
    await waitFor(async () => expect((await loadAiConfig()).providers[0]!.keySet).toBe(true));
    await user.click(within(card).getByRole('button', { name: s.remove }));
    await user.click(within(card).getByRole('button', { name: s.confirmRemove }));
    await waitFor(async () => expect((await loadAiConfig()).providers).toEqual([]));
    expect(JSON.stringify(await db.table('_secrets').toArray())).not.toContain(
      'secret:ai-key:groq',
    );
  });
});
