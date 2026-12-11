// @vitest-environment jsdom
import { render as rtlRender, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findModel } from '@/core/ai/local/catalogue';
import { getLocalPrefs, writeLocalPrefs } from '@/core/ai/local/prefs';
import { useLocalModel } from '@/core/ai/local/state';
import { setPlatform } from '@/core/platform';
import { createFakeLocalModel } from '@/core/platform/fakeLocalModel';
import { createWebPlatform } from '@/core/platform/web';
import { tAi } from '@/strings.ai';
import { ModelsHub, type ModelsHubProps } from './ModelsHub';
import { OLLAMA_RECHECK_MS, OllamaPanel } from './OllamaPanel';

const render = (ui: ReactElement) => rtlRender(<MemoryRouter>{ui}</MemoryRouter>);

const m = tAi.models;
const GIB = 1024 ** 3;
const QWEN = findModel('qwen3-4b')!;
const LIGHT = findModel('qwen3.5-2b')!;

function install(
  options: Parameters<typeof createFakeLocalModel>[0] = {},
  platform: { fetch?: typeof fetch } = {},
) {
  const fake = createFakeLocalModel(options);
  setPlatform({
    ...createWebPlatform(),
    kind: 'desktop',
    localModel: fake,
    system: {
      supported: true,
      info: async () => ({ memory: { totalBytes: 16 * GIB, usedBytes: 4 * GIB } }) as never,
      processes: async () => [],
      diskIo: async () => [],
      openTaskManager: async () => undefined,
    },
    ...platform,
  });
  return fake;
}

beforeEach(() => {
  localStorage.clear();
  writeLocalPrefs({ file: '', speed: undefined });
  useLocalModel.setState({
    status: undefined,
    busy: undefined,
    progress: undefined,
    downloadFile: undefined,
    error: undefined,
  });
});
afterEach(() => setPlatform(undefined));

function renderHub(props: ModelsHubProps = {}) {
  return render(<ModelsHub {...props} />);
}

describe('ModelsHub: find', () => {
  it('marks exactly one model as recommended', async () => {
    install();
    renderHub();
    await screen.findByTestId('models-find');
    await waitFor(() => expect(screen.getAllByText(m.fit.recommended)).toHaveLength(1));
    expect(
      within(screen.getByTestId(`models-card-${QWEN.id}`)).getByText(m.fit.recommended),
    ).toBeTruthy();
  });

  it('narrows the list by size and offers a reset when nothing matches', async () => {
    const user = userEvent.setup();
    install();
    renderHub();
    const find = await screen.findByTestId('models-find');
    const all = within(find).getAllByTestId(/^models-card-/).length;
    await user.click(within(find).getByRole('button', { name: m.filter.sizeSmall }));
    const small = within(find).getAllByTestId(/^models-card-/).length;
    expect(small).toBeGreaterThan(0);
    expect(small).toBeLessThan(all);
    expect(within(find).queryByTestId(`models-card-${QWEN.id}`)).toBeNull();

    // No large model is meant for weak machines: the combination matches nothing.
    await user.click(within(find).getByRole('button', { name: m.filter.sizeLarge }));
    await user.click(within(find).getByRole('button', { name: m.purpose.light! }));
    expect(await within(find).findByText(m.filter.none)).toBeTruthy();
    await user.click(within(find).getByRole('button', { name: m.filter.reset }));
    expect(within(find).getAllByTestId(/^models-card-/)).toHaveLength(all);
  });
});

describe('ModelsHub: use', () => {
  it('installed model: "Nutzen" sets the device default', async () => {
    const user = userEvent.setup();
    install({ models: [{ file: QWEN.file, bytes: QWEN.bytes }] });
    renderHub();
    await user.click(await screen.findByTestId(`models-use-${QWEN.id}`));
    expect(getLocalPrefs().file).toBe(QWEN.file);
  });

  it('with onUse the callback gets the model and the device default stays', async () => {
    const user = userEvent.setup();
    const onUse = vi.fn();
    writeLocalPrefs({ file: LIGHT.file });
    install({
      models: [
        { file: LIGHT.file, bytes: LIGHT.bytes },
        { file: QWEN.file, bytes: QWEN.bytes },
      ],
    });
    renderHub({ onUse });
    await user.click(await screen.findByTestId(`models-use-${QWEN.id}`));
    expect(onUse).toHaveBeenCalledWith({ kind: 'builtin', model: QWEN });
    expect(getLocalPrefs().file).toBe(LIGHT.file);
  });
});

describe('ModelsHub: download consent', () => {
  it('locks the confirm button and says why when the space is too small', async () => {
    const user = userEvent.setup();
    install({ freeBytes: GIB });
    renderHub();
    await user.click(await screen.findByTestId(`models-download-${QWEN.id}`));
    const confirm = await screen.findByTestId('local-consent-confirm');
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('local-consent-short').textContent).toContain('Zu wenig Platz');
  });

  it('downloads after consent when there is room', async () => {
    const user = userEvent.setup();
    const fake = install();
    renderHub();
    await user.click(await screen.findByTestId(`models-download-${QWEN.id}`));
    expect(screen.getByTestId('local-consent-space')).toBeTruthy();
    await user.click(screen.getByTestId('local-consent-confirm'));
    await waitFor(() => expect(fake.downloads).toEqual([QWEN.file]));
  });
});

describe('ModelsHub: gap', () => {
  it('in a browser shows the notice and no download button', async () => {
    setPlatform({ ...createWebPlatform() }); // no local model in a browser
    renderHub();
    expect((await screen.findByTestId('models-unavailable')).textContent).toContain(
      tAi.local.unavailable.browser,
    );
    expect(screen.queryByTestId(`models-download-${QWEN.id}`)).toBeNull();
    expect(screen.queryByRole('button', { name: m.actions.download })).toBeNull();
  });
});

describe('Ollama on the models page', () => {
  const noop = () => undefined;

  it('not found: three steps and a retry', async () => {
    const user = userEvent.setup();
    const onSearch = vi.fn();
    render(
      <OllamaPanel
        entry={undefined}
        state={{ phase: 'down' }}
        onSearch={onSearch}
        useLabel={m.actions.use}
        onUse={noop}
      />,
    );
    const down = screen.getByTestId('models-ollama-down');
    expect(within(down).getAllByRole('listitem')).toHaveLength(3);
    await user.click(within(down).getByRole('button', { name: m.actions.retry }));
    expect(onSearch).toHaveBeenCalledTimes(1);
  });

  it('blocked: says Ollama refused this app and offers no download', () => {
    render(
      <OllamaPanel
        entry={undefined}
        state={{ phase: 'down', blocked: true }}
        onSearch={noop}
        useLabel={m.actions.use}
        onUse={noop}
      />,
    );
    const down = screen.getByTestId('models-ollama-down');
    expect(down.textContent).toContain(m.ollama.blocked.title);
    expect(down.textContent).toContain('OLLAMA_ORIGINS');
    expect(within(down).queryByRole('button', { name: m.ollama.down.get })).toBeNull();
  });

  it('found with models: one row per model, "Nutzen" passes entry and model', async () => {
    const user = userEvent.setup();
    const onUse = vi.fn();
    render(
      <OllamaPanel
        entry={{ id: 'e1', baseUrl: 'http://127.0.0.1:11434' } as never}
        state={{ phase: 'found', models: ['qwen3:4b', 'llama3.2:3b'] }}
        onSearch={noop}
        activeModel="qwen3:4b"
        useLabel={m.actions.use}
        onUse={onUse}
      />,
    );
    const rows = within(screen.getByTestId('models-ollama-list')).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText(m.card.active)).toBeTruthy();
    await user.click(within(rows[1]!).getByRole('button', { name: m.actions.use }));
    expect(onUse).toHaveBeenCalledWith('e1', 'llama3.2:3b');
  });

  it('found but empty: shows the pull hint', () => {
    render(
      <OllamaPanel
        entry={undefined}
        state={{ phase: 'found', models: [] }}
        onSearch={noop}
        useLabel={m.actions.use}
        onUse={noop}
      />,
    );
    expect(screen.getByTestId('models-ollama-empty').textContent).toContain('ollama pull');
  });

  it('without a provider entry nothing is probed before the click', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => {
      throw new Error('refused');
    });
    install(
      { models: [{ file: QWEN.file, bytes: QWEN.bytes }] },
      { fetch: fetchMock as unknown as typeof fetch },
    );
    renderHub();
    const search = await screen.findByTestId('models-ollama-search');
    expect(fetchMock).not.toHaveBeenCalled();
    await user.click(search);
    expect(await screen.findByTestId('models-ollama-down')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('unreachable: asks again by itself and shows the models once Ollama answers', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      let running = false;
      const fetchMock = vi.fn(async () => {
        if (!running) throw new Error('refused');
        return new Response(JSON.stringify({ models: [{ name: 'qwen3:4b' }] }));
      });
      install(
        { models: [{ file: QWEN.file, bytes: QWEN.bytes }] },
        { fetch: fetchMock as unknown as typeof fetch },
      );
      renderHub();
      await user.click(await screen.findByTestId('models-ollama-search'));
      expect(await screen.findByTestId('models-ollama-down')).toBeTruthy();
      running = true;
      await vi.advanceTimersByTimeAsync(OLLAMA_RECHECK_MS);
      expect(await screen.findByTestId('models-ollama-list')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('ModelsHub: compare', () => {
  it('picks up to three, compares side by side and asks the installed one the trial question', async () => {
    const user = userEvent.setup();
    install({
      models: [{ file: QWEN.file, bytes: QWEN.bytes }],
      answer: () => 'Kartons, Ummeldung, Strom, Internet, Schlüssel.',
    });
    writeLocalPrefs({ file: QWEN.file, autoLoad: true });
    renderHub();
    await user.click(await screen.findByRole('button', { name: m.tabs.find }));
    const find = await screen.findByTestId('models-find');
    // The first nine cards; the rest wait behind "Weitere Modelle" (stimulus budget).
    expect(within(find).getAllByTestId(/^models-card-/)).toHaveLength(9);
    await user.click(within(find).getByTestId('models-more'));
    expect(within(find).queryByTestId('models-more')).toBeNull();
    const cards = within(find).getAllByTestId(/^models-compare-pick-/);
    await user.click(screen.getByTestId(`models-compare-pick-${QWEN.id}`));
    expect(screen.getByTestId('models-compare-open')).toBeDisabled();
    await user.click(screen.getByTestId(`models-compare-pick-${LIGHT.id}`));
    const third = cards.find(
      (x) =>
        !x.getAttribute('data-testid')!.endsWith(QWEN.id) &&
        !x.getAttribute('data-testid')!.endsWith(LIGHT.id),
    )!;
    await user.click(third);
    // Full: every other box waits.
    expect(cards.filter((x) => (x as HTMLInputElement).disabled)).toHaveLength(cards.length - 3);
    await user.click(screen.getByTestId('models-compare-open'));

    const panel = await screen.findByTestId('models-compare');
    expect(within(panel).getAllByRole('listitem')).toHaveLength(3);
    expect(within(panel).getAllByText(m.compare.trial.notInstalled)).toHaveLength(2);
    await user.click(screen.getByTestId('models-trial-ask'));
    const answer = await screen.findByTestId(`models-compare-answer-builtin:${QWEN.id}`);
    expect(answer).toHaveTextContent('Kartons, Ummeldung');
    expect(answer).toHaveTextContent(m.compare.trial.took('').trim());

    await user.click(screen.getByTestId('models-compare-back'));
    expect(await screen.findByTestId('models-compare-bar')).toBeInTheDocument();
  });
});

describe('ModelsHub: own GGUF files', () => {
  const OWN = 'own-Mein-Modell.gguf';

  it('adds a file, asks for the template where the name says nothing, and offers no "use" on /models', async () => {
    const user = userEvent.setup();
    writeLocalPrefs({ own: undefined });
    install({ pick: { name: 'Mein Modell.gguf', bytes: 2 * GIB } });
    renderHub();
    await user.click(await screen.findByRole('button', { name: m.tabs.installed(0) }));
    await user.click(await screen.findByTestId('models-own-add'));
    const card = await screen.findByTestId(`models-own-${OWN}`);
    expect(within(card).getByText(m.own.templateNeeded)).toBeInTheDocument();
    expect(within(card).queryByTestId(/^models-compare-pick-/)).toBeNull();
    await user.selectOptions(within(card).getByTestId(`models-own-template-${OWN}`), 'chatml');
    expect(getLocalPrefs().own?.[OWN]?.template).toBe('chatml');
    expect(within(card).queryByText(m.own.templateNeeded)).toBeNull();
    expect(within(card).getByTestId(`models-compare-pick-${OWN}`)).toBeInTheDocument();
    expect(within(card).queryByTestId(`models-use-${OWN}`)).toBeNull();
    expect(getLocalPrefs().file).toBe('');
  });

  it('for one chat "use" hands the own file over, the device default stays', async () => {
    const user = userEvent.setup();
    const onUse = vi.fn();
    writeLocalPrefs({ own: { [OWN]: { label: 'Mein Modell', template: 'llama3' } } });
    install({ models: [{ file: OWN, bytes: 2 * GIB }] });
    renderHub({ onUse, ownUse: true });
    await user.click(await screen.findByTestId(`models-use-${OWN}`));
    expect(onUse).toHaveBeenCalledWith({
      kind: 'own',
      model: expect.objectContaining({ id: OWN, file: OWN, template: 'llama3' }),
    });
    expect(getLocalPrefs().file).toBe('');
  });

  it('says why a picked file was refused', async () => {
    const user = userEvent.setup();
    writeLocalPrefs({ own: undefined });
    install({ pick: { error: 'not-gguf' } });
    renderHub();
    await user.click(await screen.findByRole('button', { name: m.tabs.installed(0) }));
    await user.click(await screen.findByTestId('models-own-add'));
    expect(await screen.findByTestId('models-own-error')).toHaveTextContent(
      m.own.errors['not-gguf']!,
    );
  });

  it('a browser has no add button', async () => {
    setPlatform({ ...createWebPlatform(), kind: 'web' });
    renderHub();
    await screen.findByTestId('models-unavailable');
    expect(screen.queryByTestId('models-own-add')).toBeNull();
  });
});
