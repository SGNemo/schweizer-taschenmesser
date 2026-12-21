import { expect, test, type Page, type Route } from '@playwright/test';
import { addAiPreset, dismissNotices, moduleSwitch, showPreview } from './helpers';

// Preview modules, tools, connectors and sections are listed only with "In Arbeit anzeigen" (maturity).
test.beforeEach(({ page }) => showPreview(page));

test.beforeEach(({ page }) => dismissNotices(page));

// The clock is not fixed here: messages are ordered by their creation time.

const API = 'https://api.anthropic.com/v1/messages';
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
};

interface Sent {
  body: {
    model?: string;
    stream?: boolean;
    system?: string;
    tools?: unknown;
    messages: { role: string; content: unknown }[];
    output_config?: { effort?: string };
  };
}

interface Answer {
  text: string;
  thinking?: string;
  stopReason?: string;
  /** Tokens written to the prompt cache (shown as its own row). */
  cacheWrite?: number;
}

/** The chat streams: one Messages API answer as server-sent events, text in two pieces. */
function claudeSse(answer: Answer, model: string): string {
  const ev = (type: string, data: Record<string, unknown>) =>
    `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  const blocks: string[] = [];
  let index = 0;
  if (answer.thinking) {
    blocks.push(
      ev('content_block_start', {
        index,
        content_block: { type: 'thinking', thinking: '', signature: '' },
      }),
      ev('content_block_delta', {
        index,
        delta: { type: 'thinking_delta', thinking: answer.thinking },
      }),
      ev('content_block_stop', { index }),
    );
    index += 1;
  }
  const half = Math.ceil(answer.text.length / 2);
  blocks.push(
    ev('content_block_start', { index, content_block: { type: 'text', text: '' } }),
    ev('content_block_delta', {
      index,
      delta: { type: 'text_delta', text: answer.text.slice(0, half) },
    }),
    ev('content_block_delta', {
      index,
      delta: { type: 'text_delta', text: answer.text.slice(half) },
    }),
    ev('content_block_stop', { index }),
  );
  return [
    ev('message_start', {
      message: {
        id: 'msg_e2e',
        type: 'message',
        role: 'assistant',
        model,
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: {
          input_tokens: 40,
          output_tokens: 1,
          cache_read_input_tokens: 80,
          ...(answer.cacheWrite ? { cache_creation_input_tokens: answer.cacheWrite } : {}),
        },
      },
    }),
    ...blocks,
    ev('message_delta', {
      delta: { stop_reason: answer.stopReason ?? 'end_turn', stop_sequence: null },
      usage: { output_tokens: 30 },
    }),
    ev('message_stop', {}),
  ].join('');
}

async function mockClaude(page: Page, answers: (string | Answer)[], delayMs = 0): Promise<Sent[]> {
  const sent: Sent[] = [];
  await page.route(API, async (route: Route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    sent.push({ body: req.postDataJSON() as Sent['body'] });
    const next = answers[Math.min(sent.length - 1, answers.length - 1)]!;
    const answer = typeof next === 'string' ? { text: next } : next;
    const model = sent[sent.length - 1]!.body.model ?? 'claude-sonnet-5-5';
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
    return route.fulfill({
      status: 200,
      headers: { ...CORS, 'content-type': 'text/event-stream' },
      body: claudeSse(answer, model),
    });
  });
  return sent;
}

/** The provider answers every request with an HTTP error (Anthropic error body). */
async function mockClaudeError(page: Page, status: number, type: string, message: string) {
  let calls = 0;
  await page.route(API, async (route: Route) => {
    if (route.request().method() === 'OPTIONS')
      return route.fulfill({ status: 204, headers: CORS });
    calls += 1;
    return route.fulfill({
      status,
      headers: { ...CORS, 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'error', error: { type, message } }),
    });
  });
  return () => calls;
}

async function send(page: Page, text: string) {
  await page.goto('/chat?new=1');
  const input = page.getByPlaceholder('Nachricht schreiben …');
  await input.fill(text);
  await page.getByRole('button', { name: 'Senden' }).click();
}

async function setUp(page: Page) {
  await page.goto('/library');
  const card = page.getByTestId('module-chat');
  await moduleSwitch(card).click();
  await expect(card.getByRole('switch', { checked: true })).toBeVisible();
  await page.goto('/settings/ai');
  const section = page.locator('section[aria-labelledby="ai"]');
  await addAiPreset(section, 'Claude (Anthropic)');
  const provider = section.getByTestId('provider-anthropic');
  await provider.getByLabel('API-Schlüssel').fill('sk-ant-e2e-key'); // gitleaks:allow (fixture)
  await provider.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(provider.getByText('Gespeichert.')).toBeVisible();
}

test.describe('Chat', () => {
  test('talks to a provider with history, renders Markdown safely and keeps data out', async ({
    page,
  }) => {
    const sent = await mockClaude(page, [
      'Hier ein **Plan**:\n\n- erster Punkt\n- zweiter Punkt\n\n[gut](https://example.org) [böse](javascript:alert(1))\n\n<img src=x onerror=alert(1)>',
      'Zweite Antwort',
    ]);
    await setUp(page);
    await page.goto('/chat');
    // Once on either device (Identity 4.0): the head's button on the desktop, the plus of the bottom bar on the phone.
    await page
      .getByRole('button', { name: /Neuer Chat|Chat eintragen/ })
      .first()
      .click();

    const input = page.getByPlaceholder('Nachricht schreiben …');
    await input.fill('Plane meine Woche');
    await page.getByRole('button', { name: 'Senden' }).click();

    const answer = page.getByTestId('msg-assistant').first();
    await expect(answer.getByText('Plan', { exact: true })).toBeVisible();
    await expect(answer.getByRole('link', { name: 'gut' })).toHaveAttribute(
      'rel',
      'noopener noreferrer',
    );
    await expect(answer.getByRole('link', { name: 'böse' })).toHaveCount(0);
    await expect(answer.locator('img')).toHaveCount(0);
    // The quiet badge above the answer: model and its cost class; the provider stays readable.
    await expect(answer.getByTestId('msg-badge')).toContainText('claude-sonnet-5-5');
    await expect(answer.getByTestId('msg-badge')).toContainText('Cloud');

    await input.fill('Und danach?');
    await page.getByRole('button', { name: 'Senden' }).click();
    await expect(page.getByTestId('msg-assistant').nth(1)).toContainText('Zweite Antwort');

    // Privacy: only the chat text leaves the device; a chat that sees no module gets no data tools (help and links
    // only), history alternates.
    expect(sent).toHaveLength(2);
    expect((sent[0]!.body.tools as { name: string }[]).map((t) => t.name).sort()).toEqual([
      'app_help',
      'open',
    ]);
    expect(sent[0]!.body.stream).toBe(true);
    expect(sent[1]!.body.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
    expect(JSON.stringify(sent[1]!.body)).not.toMatch(/Stadtwerke|Girokonto|Passwort/);

    // Automatic title from the first question; statistics count the cloud answers.
    await page.getByRole('button', { name: 'Zur Chat-Liste' }).click();
    await expect(page.getByRole('button', { name: /Plane meine Woche/ })).toBeVisible();
  });

  test('the modules button names what the AI sees: „Alle“ shows a count, „Keine“ no data', async ({
    page,
  }) => {
    await setUp(page);
    await page.goto('/chat?new=1');
    const button = page.getByTestId('chat-modules-button');
    await expect(button).toHaveText('KI sieht: keine Daten');
    // The visible label is the accessible name.
    await expect(button).toHaveAccessibleName('KI sieht: keine Daten');
    await button.click();
    const dialog = page.getByRole('dialog', { name: 'Was die KI in diesem Chat sieht' });
    await expect(dialog.getByTestId('chat-modules-dialog')).toBeVisible();
    await expect(dialog).toContainText('Die KI schlägt nur in angehakten Modulen nach.');
    await dialog.getByRole('button', { name: 'Alle', exact: true }).click();
    await expect(dialog.getByRole('status')).toContainText('Sichtbar: ');
    await dialog.getByRole('button', { name: 'Fertig' }).click();
    await expect(button).toHaveText(/^KI sieht: \d+ Module$/);

    await button.click();
    await dialog.getByRole('button', { name: 'Keine', exact: true }).click();
    await expect(dialog.getByRole('status')).toHaveText('Sichtbar: keine Daten');
    await dialog.getByRole('button', { name: 'Fertig' }).click();
    await expect(button).toHaveText('KI sieht: keine Daten');
    // Touch target on every screen.
    const box = (await button.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
  });

  test('a new chat goes to the provider with a key, not to a keyless Ollama listed first', async ({
    page,
  }) => {
    // Ollama is not running: every request to it fails.
    let ollamaCalls = 0;
    await page.route('http://localhost:11434/**', (route) => {
      ollamaCalls += 1;
      return route.abort();
    });
    const sent = await mockClaude(page, ['Antwort von Claude']);
    await page.goto('/settings/ai');
    const section = page.locator('section[aria-labelledby="ai"]');
    await addAiPreset(section, 'Ollama (auf diesem Rechner)');
    await expect(section.getByTestId('provider-ollama')).toBeVisible();
    await setUp(page); // adds Claude with a key; Ollama stays first in the list

    ollamaCalls = 0; // the settings page itself may probe Ollama; only the chat counts
    await send(page, 'Hallo');
    await expect(page.getByTestId('msg-assistant').first()).toContainText('Antwort von Claude');
    expect(sent).toHaveLength(1);
    expect(ollamaCalls).toBe(0);
  });

  test('an answer can be kept as a note with one click, and the notes module must be on', async ({
    page,
  }) => {
    await mockClaude(page, ['Rezept für Linsensuppe:\n\n- Linsen\n- Karotten']);
    await setUp(page);
    await page.goto('/chat?new=1');
    await page.getByPlaceholder('Nachricht schreiben …').fill('Wie koche ich Linsensuppe?');
    await page.getByRole('button', { name: 'Senden' }).click();
    const answer = page.getByTestId('msg-assistant').first();
    await expect(answer).toContainText('Linsen');

    // Notes are off by default: the click explains instead of failing silently.
    await answer.getByRole('button', { name: 'Als Notiz speichern' }).click();
    await expect(page.getByText('Das Notizen-Modul ist aus.')).toBeVisible();

    await page.goto('/library');
    const card = page.getByTestId('module-notes');
    await moduleSwitch(card).click();
    await expect(card.getByRole('switch', { checked: true })).toBeVisible();
    await page.goto('/chat');
    await page
      .getByRole('button', { name: /Linsensuppe/ })
      .first()
      .click();
    await page
      .getByTestId('msg-assistant')
      .first()
      .getByRole('button', { name: 'Als Notiz speichern' })
      .click();
    await expect(page.getByText(/Gespeichert in/)).toBeVisible();
    await page.goto('/notes');
    await expect(page.getByText('Rezept für Linsensuppe:').first()).toBeVisible();
  });

  test('a streamed answer shows its facts and thinking, and regenerates with another model of the same provider', async ({
    page,
  }) => {
    const sent = await mockClaude(page, [
      { text: 'Erste Fassung', thinking: 'Ich überlege kurz.' },
      { text: 'Zweite Fassung' },
    ]);
    await setUp(page);
    await page.goto('/chat?new=1');
    await page.getByPlaceholder('Nachricht schreiben …').fill('Erklär mir Zinseszins');
    await page.getByRole('button', { name: 'Senden' }).click();

    const answer = page.getByTestId('msg-assistant').first();
    await expect(answer).toContainText('Erste Fassung');
    // The provider's sums under the answer (folded): tokens and estimated cost; open, the cache share.
    const meta = answer.getByTestId('msg-meta');
    await expect(meta).toContainText('120 → 30 Token');
    await expect(meta).toContainText('ca.');
    const figures = answer.getByTestId('msg-figures');
    await meta.click();
    await expect(figures.getByText('davon aus dem Cache gelesen')).toBeVisible();
    await expect(figures.locator('dd', { hasText: /^80$/ })).toBeVisible();
    await expect(figures.getByText('Woraus die Eingabe besteht (geschätzt)')).toBeVisible();
    // The chat's balance in the composer's foot: the same real sums.
    await expect(page.getByTestId('chat-balance')).toContainText('120 → 30 Token');
    // Thinking is folded until opened.
    const thinking = answer.getByTestId('msg-thinking');
    await expect(thinking.getByText('Ich überlege kurz.')).toBeHidden();
    await thinking.getByText('Nachdenken').click();
    await expect(thinking.getByText('Ich überlege kurz.')).toBeVisible();

    // On the last cloud answer the badge itself opens "Mit anderem Modell neu erzeugen".
    await expect(answer.getByTestId('msg-badge')).toContainText('claude-sonnet-5-5');
    await answer.getByRole('button', { name: /Mit anderem Modell neu erzeugen/ }).click();
    await page.getByRole('combobox', { name: 'Modell', exact: true }).fill('claude-haiku-5-5');
    await page.getByTestId('chat-regenerate-confirm').click();
    await expect(page.getByTestId('msg-assistant')).toHaveCount(1);
    await expect(page.getByTestId('msg-assistant').first()).toContainText('Zweite Fassung');
    await expect(page.getByTestId('msg-badge').first()).toContainText('claude-haiku-5-5');
    expect(sent).toHaveLength(2);
    expect(sent[1]!.body.model).toBe('claude-haiku-5-5');
  });

  test('comfort: live Markdown, keys, usage in the list and per month', async ({ page }) => {
    const sent = await mockClaude(page, ['Eine **fette** Antwort', 'Neu gefragt']);
    await setUp(page);
    await page.goto('/chat');
    // Ctrl+N starts a chat (Alt+N is the browser-safe twin).
    await page.getByRole('heading', { name: 'KI-Chat' }).first().click();
    await page.keyboard.press('Alt+N');
    const input = page.getByPlaceholder('Nachricht schreiben …');
    await expect(input).toBeVisible();
    await input.fill('Erste Frage');
    await input.press('Enter');
    const answer = page.getByTestId('msg-assistant').first();
    await expect(answer.locator('strong', { hasText: 'fette' })).toBeVisible();

    // ↑ in the empty composer edits the last question.
    await input.focus();
    await input.press('ArrowUp');
    const editor = page.getByRole('textbox', { name: 'Bearbeiten' });
    await expect(editor).toBeFocused();
    await editor.fill('Geänderte Frage');
    await page.getByRole('button', { name: 'Speichern und neu fragen' }).click();
    await expect(page.getByTestId('msg-assistant').first()).toContainText('Neu gefragt');
    expect(JSON.stringify(sent[1]!.body.messages)).toContain('Geänderte Frage');

    // The list shows tokens and cost of the chat.
    await page.getByRole('button', { name: 'Zur Chat-Liste' }).click();
    await expect(page.getByText(/Token · ca\. .* \$/).first()).toBeVisible();

    // The settings show the month.
    await page.goto('/settings/modules/chat');
    const months = page.getByTestId('chat-usage-months');
    await expect(months.getByRole('row')).toHaveCount(2);
  });

  test('Esc stops a live answer', async ({ page }) => {
    await setUp(page);
    // An answer that never ends: only the first piece arrives.
    await page.route(API, async (route) => {
      if (route.request().method() === 'OPTIONS')
        return route.fulfill({ status: 204, headers: CORS });
      await new Promise((r) => setTimeout(r, 30_000));
      return route.abort();
    });
    await page.goto('/chat?new=1');
    const input = page.getByPlaceholder('Nachricht schreiben …');
    await input.fill('Lange Antwort bitte');
    await input.press('Enter');
    await expect(page.getByRole('button', { name: 'Stoppen' })).toBeVisible();
    // A first-run notice may open meanwhile: clicking the field lets the notice handler run first.
    await input.click();
    await input.press('Escape');
    await expect(page.getByRole('button', { name: 'Senden' })).toBeVisible();
  });

  test('deleting asks first and removes the chat', async ({ page }) => {
    await mockClaude(page, ['ok']);
    await setUp(page);
    await page.goto('/chat?new=1');
    await expect(page.getByPlaceholder('Nachricht schreiben …')).toBeVisible();
    await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
    await page.getByRole('menuitem', { name: 'Chat löschen' }).click();
    await page.getByTestId('chat-delete-confirm').click();
    await expect(page.getByText('Noch kein Chat.', { exact: false })).toBeVisible();
  });

  test('a rejected key (401) shows the error card with the way to the AI settings', async ({
    page,
  }) => {
    const calls = await mockClaudeError(page, 401, 'authentication_error', 'invalid x-api-key');
    await setUp(page);
    await send(page, 'Hallo');

    const card = page.getByTestId('chat-error');
    await expect(card).toHaveAttribute('data-code', 'auth');
    await expect(card).toContainText('Der Schlüssel wurde abgelehnt.');
    await expect(card.getByTestId('chat-error-ai-settings')).toBeVisible();
    // Sending the same request again cannot help with a rejected key: no retry on this card.
    await expect(card.getByTestId('chat-error-retry')).toHaveCount(0);
    await card.getByText('Technische Details').click();
    const details = card.getByTestId('chat-error-details');
    await expect(details.getByText('HTTP-Status')).toBeVisible();
    await expect(details.locator('dd', { hasText: /^401$/ })).toBeVisible();
    await expect(page.getByTestId('msg-assistant')).toHaveCount(0);
    expect(calls()).toBe(1);

    await card.getByTestId('chat-error-ai-settings').click();
    await expect(page).toHaveURL(/\/settings\/ai/);
  });

  test('an unknown model (404) names the model and opens the chat settings', async ({ page }) => {
    await mockClaudeError(page, 404, 'not_found_error', 'model: claude-nope');
    await setUp(page);
    await page.goto('/chat?new=1');
    await page.getByRole('button', { name: 'Eigene Anweisung für diesen Chat' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Modell', { exact: true }).fill('claude-nope');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    const input = page.getByPlaceholder('Nachricht schreiben …');
    await input.fill('Hallo');
    await page.getByRole('button', { name: 'Senden' }).click();

    const card = page.getByTestId('chat-error');
    await expect(card).toHaveAttribute('data-code', 'model-not-found');
    await expect(card).toContainText('Das Modell „claude-nope“ gibt es bei diesem Anbieter nicht.');
    await expect(page.getByTestId('msg-assistant')).toHaveCount(0);
    await expect(card.getByTestId('chat-error-retry')).toHaveCount(0);
    await card.getByTestId('chat-error-chat-settings').click();
    await expect(page.getByRole('dialog').getByLabel('Modell', { exact: true })).toHaveValue(
      'claude-nope',
    );
  });

  test('a cut-off answer keeps its text with a hint; without any text it is an error', async ({
    page,
  }) => {
    await mockClaude(page, [
      { text: 'Ein halber Satz, der', stopReason: 'max_tokens' },
      { text: '', stopReason: 'max_tokens' },
    ]);
    await setUp(page);
    await send(page, 'Erzähl viel');

    const answer = page.getByTestId('msg-assistant').first();
    await expect(answer).toContainText('Ein halber Satz, der');
    const hint = answer.getByTestId('msg-truncated');
    await expect(hint).toBeVisible();
    await expect(hint.getByRole('button', { name: 'Länge erhöhen' })).toBeVisible();
    await expect(page.getByTestId('chat-error')).toHaveCount(0);

    const input = page.getByPlaceholder('Nachricht schreiben …');
    await input.fill('Und weiter?');
    await page.getByRole('button', { name: 'Senden' }).click();
    const card = page.getByTestId('chat-error');
    await expect(card).toHaveAttribute('data-code', 'truncated');
    await expect(card).toContainText('Die Antwort passte nicht in die Längengrenze.');
    await expect(card.getByTestId('chat-error-chat-settings')).toBeVisible();
    await expect(page.getByTestId('msg-assistant')).toHaveCount(1);
  });

  test('head badges show model and effort with their cost class and change them for the next request', async ({
    page,
  }) => {
    const sent = await mockClaude(page, ['Antwort']);
    await setUp(page);
    await page.goto('/chat?new=1');

    const model = page.getByTestId('chat-model-badge');
    const effort = page.getByTestId('chat-effort-badge');
    await expect(model).toContainText('claude-sonnet-5-5');
    await expect(model).toContainText('mittel');
    await expect(model).toHaveAttribute('data-tier', 'medium');
    await expect(effort).toContainText('Standard (Hoch)');

    await model.click();
    const choices = page.getByTestId('chat-model-choices');
    await choices.getByRole('button', { name: /claude-opus-5-5/ }).click();
    await expect(choices).toHaveCount(0);
    await expect(model).toContainText('claude-opus-5-5');
    await expect(model).toContainText('teuer');
    await expect(model).toHaveAttribute('data-tier', 'high');
    // Opus 5.5 has its own default effort.
    await expect(effort).toContainText('Standard (Mittel)');

    await effort.click();
    await page
      .getByTestId('chat-effort-choices')
      .getByRole('button', { name: 'Maximal', exact: true })
      .click();
    await expect(effort).toContainText('Aufwand: Maximal');
    await expect(effort).not.toContainText('Standard');

    const input = page.getByPlaceholder('Nachricht schreiben …');
    await input.fill('Wie wird das Wetter?');
    await page.getByRole('button', { name: 'Senden' }).click();
    await expect(page.getByTestId('msg-assistant').first()).toContainText('Antwort');
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body.model).toBe('claude-opus-5-5');
    expect(sent[0]!.body.output_config?.effort).toBe('max');
  });

  test('every answer shows the provider figures with cache rows and a split marked as estimated; the balance sums them', async ({
    page,
  }) => {
    await mockClaude(page, [
      { text: 'Erste Antwort', cacheWrite: 20 },
      { text: 'Zweite Antwort', cacheWrite: 20 },
    ]);
    await setUp(page);
    await send(page, 'Erste Frage');
    const first = page.getByTestId('msg-assistant').first();
    await expect(first).toContainText('Erste Antwort');

    // 40 plain + 80 read + 20 written = 140 input, 30 output.
    const figures = first.getByTestId('msg-figures');
    await expect(figures).toHaveAttribute('data-figures', 'real');
    await expect(figures.getByTestId('msg-meta')).toContainText('140 → 30 Token');
    await expect(figures.getByTestId('msg-meta')).toContainText('ca.');
    await figures.getByTestId('msg-meta').click();
    await expect(figures).toContainText('davon aus dem Cache gelesen');
    await expect(figures).toContainText('80');
    await expect(figures).toContainText('davon in den Cache geschrieben');
    await expect(figures).toContainText('Zahlen vom Anbieter.');
    await expect(figures).toContainText('Woraus die Eingabe besteht (geschätzt)');
    // The first question has no history yet: a part without tokens gets no row; values read "ca. 5 · 4 %".
    await expect(figures).not.toContainText('Verlauf');
    await expect(figures).toContainText('Deine Frage');
    await expect(figures).toContainText(/ca\. \d+ · \d+\s%/);
    await expect(figures).toContainText('geschätzt');

    const balance = page.getByTestId('chat-balance');
    await expect(balance).toHaveAttribute('data-balance', 'real');
    await expect(balance).toContainText('140 → 30 Token');

    const input = page.getByPlaceholder('Nachricht schreiben …');
    await input.fill('Zweite Frage');
    await page.getByRole('button', { name: 'Senden' }).click();
    await expect(page.getByTestId('msg-assistant').nth(1)).toContainText('Zweite Antwort');
    await expect(balance).toContainText('280 → 60 Token');
    await balance.getByText('Bilanz dieses Chats').click();
    await expect(balance).toContainText('Eingabe');
    await expect(balance).toContainText('160'); // cache read, both answers
    await expect(balance).toContainText('40'); // cache write, both answers
  });

  test('a skeleton shows before the first token of a slow answer', async ({ page }) => {
    await mockClaude(page, ['Endlich da'], 2_000);
    await setUp(page);
    await send(page, 'Dauert es lange?');
    await expect(page.getByTestId('chat-waiting')).toBeVisible();
    await expect(page.getByTestId('msg-assistant')).toHaveCount(0);
    await expect(page.getByTestId('msg-assistant').first()).toContainText('Endlich da');
    await expect(page.getByTestId('chat-waiting')).toHaveCount(0);
  });

  test('the "expensive setup for a short question" tip can be hidden, and switched off for good', async ({
    page,
  }) => {
    await mockClaude(page, ['ok']);
    await setUp(page);
    await page.goto('/chat?new=1');
    await page.getByTestId('chat-model-badge').click();
    await page
      .getByTestId('chat-model-choices')
      .getByRole('button', { name: /claude-opus-5-5/ })
      .click();
    await expect(page.getByTestId('chat-model-badge')).toContainText('claude-opus-5-5');
    // Picking a model counts as having seen the tip; a reload of this chat starts a fresh session.
    await expect(page).toHaveURL(/[?&]t=/);
    await page.reload();

    const input = page.getByPlaceholder('Nachricht schreiben …');
    const tip = page.getByTestId('chat-tip');
    await expect(page.getByTestId('chat-model-badge')).toContainText('claude-opus-5-5');
    await expect(tip).toHaveCount(0); // nothing typed yet
    await input.fill('Kurze Frage');
    await expect(tip).toHaveAttribute('data-tip', 'pricey-setup');
    await expect(tip).toContainText('claude-opus-5-5');
    await tip.getByRole('button', { name: 'Ausblenden' }).click();
    await expect(tip).toHaveCount(0);

    // "Ausblenden" lasts for this session only; "Spartipps abschalten" is stored.
    await page.reload();
    await page.getByPlaceholder('Nachricht schreiben …').fill('Wieder kurz');
    await expect(tip).toBeVisible();
    await tip.getByRole('button', { name: 'Spartipps abschalten' }).click();
    await expect(tip).toHaveCount(0);

    await page.reload();
    await expect(page.getByTestId('chat-model-badge')).toContainText('claude-opus-5-5');
    await page.getByPlaceholder('Nachricht schreiben …').fill('Noch einmal kurz');
    await expect(tip).toHaveCount(0);
  });

  // @phone: the overflow shows on the narrow phone viewport
  test(
    'a long code line scrolls inside the answer; the page never gets wider than the phone',
    { tag: '@phone' },
    async ({ page }) => {
      const line = "const week = plan.filter((t) => t.priority === 'high' && t.day === 'monday');";
      await mockClaude(page, [
        `Hier der Filter:\n\n\`\`\`ts\n${line}\n\`\`\`\n\nDanach sortieren.`,
      ]);
      await setUp(page);
      await send(page, 'Wie filtere ich?');
      const answer = page.getByTestId('msg-assistant').first();
      await expect(answer.locator('pre')).toContainText(line);
      await expect(answer).toContainText('Danach sortieren.');

      const widths = await page.evaluate(() => {
        const pre = document.querySelector('[data-testid="msg-assistant"] pre')!;
        return {
          scroll: document.documentElement.scrollWidth,
          client: document.documentElement.clientWidth,
          preScroll: pre.scrollWidth,
          preClient: pre.clientWidth,
        };
      });
      expect(widths.scroll).toBe(widths.client);
      // The code block scrolls by itself instead of widening the page.
      expect(widths.preScroll).toBeGreaterThan(widths.preClient);
    },
  );
});
