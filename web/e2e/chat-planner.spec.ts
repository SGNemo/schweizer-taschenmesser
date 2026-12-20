import { expect, test, type Page, type Route } from '@playwright/test';
import { addAiPreset, dismissNotices, ready, showPreview } from './helpers';

/**
 * „Mit KI planen …“: a chat opened from the planner sees it. Cloud (fake Anthropic: the model looks the planner up,
 * the round is previewed inline before it is sent), the local model (fake shell, desktop only: no preview, a lookup
 * card under the question) and the phone. Deterministic "today": Monday 2026-11-09, 10:00.
 */
const TODAY = '2026-11-09';
const TOMORROW = '2026-11-10';
const THING = 'Steuerordner sortieren';
const BLOCKER = 'Zahnarzt Dr. Fuchsbauer';
const NOTE = 'Nachmittags Werkstatt aufräumen';

const API = 'https://api.anthropic.com/v1/messages';
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
};

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T10:00:00`));
  await showPreview(page);
  await dismissNotices(page);
});

/** One raw record into a table (the envelope as `createRepo` writes it). */
async function put(page: Page, table: string, rec: Record<string, unknown>) {
  await page.evaluate(
    ({ name, rec }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(name, 'readwrite');
          tx.objectStore(name).put({
            createdAt: 1,
            updatedAt: 1,
            deviceId: 'e2e',
            deletedAt: null,
            _f: {},
            ...rec,
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { name: table, rec },
  );
}

/** Planner, ToDos and chat on; one open ToDo; today carries a blocker and a day note (they must stay local). */
async function arrange(page: Page, settings: Record<string, unknown> = {}) {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  for (const id of ['todos', 'planner', 'chat'])
    await put(page, '_modules', { id, enabled: true, dataPolicy: null });
  await put(page, 'todos_list', { id: 'inbox', name: 'Eingang', order: 0 });
  await put(page, 'todos_task', {
    id: 'e2e-thing',
    listId: 'inbox',
    title: THING,
    done: false,
    priority: 0,
    order: 0,
    estimateMin: 30,
  });
  await put(page, 'planner_day', {
    id: TODAY,
    date: TODAY,
    blockers: [{ id: 'b1', label: BLOCKER, min: 60 }],
    note: NOTE,
  });
  if (Object.keys(settings).length)
    await put(page, '_settings', { id: 'module.chat', ...settings });
}

async function addAnthropic(page: Page) {
  await page.goto('/settings/ai');
  const section = page.locator('section[aria-labelledby="ai"]');
  await addAiPreset(section, 'Claude (Anthropic)');
  const provider = section.getByTestId('provider-anthropic');
  await provider.getByLabel('API-Schlüssel').fill('sk-ant-e2e-key'); // gitleaks:allow (fixture)
  await provider.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(provider.getByText('Gespeichert.')).toBeVisible();
}

const ev = (type: string, data: Record<string, unknown>) =>
  `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;

/** The model's first turn: it looks the planner up (`module_context`). */
function claudeLookupSse(): string {
  return [
    ev('message_start', {
      message: {
        id: 'msg_e2e_tool',
        type: 'message',
        role: 'assistant',
        model: 'claude-sonnet-5-5',
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 40, output_tokens: 1 },
      },
    }),
    ev('content_block_start', {
      index: 0,
      content_block: { type: 'tool_use', id: 'tu_e2e', name: 'module_context', input: {} },
    }),
    ev('content_block_delta', {
      index: 0,
      delta: { type: 'input_json_delta', partial_json: '{"module":"planner"}' },
    }),
    ev('content_block_stop', { index: 0 }),
    ev('message_delta', {
      delta: { stop_reason: 'tool_use', stop_sequence: null },
      usage: { output_tokens: 12 },
    }),
    ev('message_stop', {}),
  ].join('');
}

function claudeSse(text: string): string {
  return [
    ev('message_start', {
      message: {
        id: 'msg_e2e',
        type: 'message',
        role: 'assistant',
        model: 'claude-sonnet-5-5',
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 40, output_tokens: 1 },
      },
    }),
    ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }),
    ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text } }),
    ev('content_block_stop', { index: 0 }),
    ev('message_delta', {
      delta: { stop_reason: 'end_turn', stop_sequence: null },
      usage: { output_tokens: 30 },
    }),
    ev('message_stop', {}),
  ].join('');
}

/** Every request body to the provider; the first answer looks the planner up, the next ones are the given text. */
async function mockClaude(page: Page, answer: string): Promise<string[]> {
  const bodies: string[] = [];
  await page.route(API, async (route: Route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    bodies.push(req.postData() ?? '');
    return route.fulfill({
      status: 200,
      headers: { ...CORS, 'content-type': 'text/event-stream' },
      body: bodies.length === 1 ? claudeLookupSse() : claudeSse(answer),
    });
  });
  return bodies;
}

/** The planner's page menu: „Mit KI planen …“. */
async function planWithAi(page: Page) {
  await page.getByRole('button', { name: 'Weitere Optionen' }).click();
  await page.getByRole('menuitem', { name: 'Mit KI planen …' }).click();
}

/** Sends the prefilled question (the chat sees the planner). */
async function sendPrefilled(page: Page) {
  await expect(page.getByPlaceholder('Nachricht schreiben …')).toHaveValue(
    'Hilf mir, meine nächsten Tage einzuteilen.',
  );
  // Opened from the planner, the chat sees the planner only; its board reads nothing outside the visible set, so
  // the open ToDo comes along once ToDos are ticked too.
  const button = page.getByTestId('chat-modules-button');
  await expect(button).toHaveText('Planer');
  await button.click();
  const dialog = page.getByRole('dialog', { name: 'Was die KI in diesem Chat sieht' });
  await dialog.getByRole('checkbox', { name: 'ToDos' }).check();
  await dialog.getByRole('button', { name: 'Fertig' }).click();
  await expect(button).toHaveText(/Planer/);
  await expect(button).toHaveText(/ToDos/);
  await page.getByRole('button', { name: 'Senden', exact: true }).click();
}

/** Sends the prefilled question and returns the inline preview of the looked-up round. */
async function sendAndPreview(page: Page) {
  await sendPrefilled(page);
  const card = page.getByTestId('chat-lookup-preview');
  await expect(card).toBeVisible();
  return card;
}

test.describe('Mit KI planen (cloud)', () => {
  test('the looked-up plan is shown first, only the plan goes out, the answer lands in the planner after the preview', async ({
    page,
  }) => {
    const bodies = await mockClaude(page, `Gern, mein Vorschlag:\n\nMorgen:\n- ${THING} (30 Min)`);
    await arrange(page);
    await addAnthropic(page);
    await ready(page, '/planner');
    await planWithAi(page);

    const round = await sendAndPreview(page);
    await expect(round).toContainText('Nachgeschlagen, noch nicht gesendet');
    await expect(round).toContainText('Heute: Montag 2026-11-09.');
    await expect(round).toContainText(THING);
    await expect(round).toContainText('Erst mit „Senden“ geht es an');
    // Only the question went out so far: the model asked for the plan, nothing of it has left the device.
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).not.toContain(THING);
    await round.getByRole('button', { name: 'Senden', exact: true }).click();
    await expect(round).toHaveCount(0);

    const card = page.getByTestId('chat-proposal');
    await expect(card).toBeVisible();
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toContain('Heute: Montag 2026-11-09.');
    expect(bodies[1]).toContain(THING);
    // The blocker's words and the day note are off by default: they never left the device.
    for (const body of bodies) {
      expect(body).not.toContain(BLOCKER);
      expect(body).not.toContain(NOTE);
      expect(body).not.toContain('Fuchsbauer');
    }
    // The answer carries its lookup card: folded, it says where the data went.
    const lookups = page.getByTestId('msg-assistant').getByTestId('chat-lookup-card');
    await expect(lookups).toContainText(/Nachgeschlagen: .*Planer/);
    await expect(lookups).toContainText('gesendet.');

    // The card changes nothing by itself; its preview does, after the confirm button.
    await card.getByRole('button', { name: 'Vorschau ansehen' }).click();
    const preview = page.getByRole('dialog', { name: 'Vorschlag ansehen' });
    await expect(preview).toBeVisible();
    await expect(preview).toContainText('Was fest ist, bleibt an seinem Tag');
    await preview.getByRole('button', { name: 'In den Planer übernehmen' }).click();
    await expect(card).toContainText('In den Planer übernommen');

    await card.getByRole('button', { name: /Planer öffnen/ }).click();
    // The planner opens in today's room: one step up to the week, then the day.
    const toWeek = page.getByTestId('to-week');
    await expect(page.locator('main h1')).toHaveText('Planer');
    await expect(toWeek.or(page.getByTestId(`week-${TOMORROW}`))).toBeVisible();
    if ((await toWeek.isVisible()) && (await toWeek.getAttribute('aria-pressed')) !== 'true')
      await toWeek.click();
    await expect(page.getByTestId(`week-${TOMORROW}`)).toBeVisible();
    await page.getByTestId(`week-${TOMORROW}`).click();
    await expect(page.getByTestId(`day-${TOMORROW}`)).toContainText(THING);
  });

  test('a plain-prose answer gets no proposal card', async ({ page }) => {
    await mockClaude(page, 'Das lässt sich so nicht beantworten.');
    await arrange(page);
    await addAnthropic(page);
    await ready(page, '/planner');
    await planWithAi(page);
    const preview = await sendAndPreview(page);
    await preview.getByRole('button', { name: 'Senden', exact: true }).click();
    await expect(page.getByTestId('msg-assistant')).toContainText(
      'Das lässt sich so nicht beantworten.',
    );
    await expect(page.getByTestId('chat-proposal')).toHaveCount(0);
  });

  // @desktop: one viewport is enough for the shrink case
  test(
    'desktop: a shorter time for a known thing shows old and new in words and lands in the planner',
    { tag: '@desktop' },
    async ({ page }) => {
      await mockClaude(page, `Gern, kürzer:\n\nMorgen:\n- ${THING} (20 Min)`);
      await arrange(page);
      // The thing already lies on tomorrow with 60 minutes.
      await put(page, 'todos_task', {
        id: 'e2e-thing',
        listId: 'inbox',
        title: THING,
        done: false,
        priority: 0,
        order: 0,
        estimateMin: 60,
      });
      await put(page, 'planner_assignment', {
        id: 'todos:e2e-thing#0',
        itemKey: 'todos:e2e-thing',
        k: 0,
        of: 1,
        date: TOMORROW,
        minutes: 60,
        order: 0,
        reason: 'new',
      });
      await addAnthropic(page);
      await ready(page, '/planner');
      await planWithAi(page);
      const lookup = await sendAndPreview(page);
      await lookup.getByRole('button', { name: 'Senden', exact: true }).click();

      const card = page.getByTestId('chat-proposal');
      await card.getByRole('button', { name: 'Vorschau ansehen' }).click();
      const preview = page.getByRole('dialog', { name: 'Vorschlag ansehen' });
      await expect(preview).toContainText('von 1 h auf 20 Min');
      await preview.getByRole('button', { name: 'In den Planer übernehmen' }).click();
      await expect(card).toContainText('In den Planer übernommen');

      await card.getByRole('button', { name: /Planer öffnen/ }).click();
      const toWeek = page.getByTestId('to-week');
      await expect(page.locator('main h1')).toHaveText('Planer');
      await expect(toWeek.or(page.getByTestId(`week-${TOMORROW}`))).toBeVisible();
      if ((await toWeek.isVisible()) && (await toWeek.getAttribute('aria-pressed')) !== 'true')
        await toWeek.click();
      await page.getByTestId(`week-${TOMORROW}`).click();
      await expect(page.getByTestId(`day-${TOMORROW}`)).toContainText(THING);
      await expect(page.getByTestId(`day-${TOMORROW}`)).toContainText('20 Min');
      await expect(page.getByTestId(`day-${TOMORROW}`)).not.toContainText('60 Min');
    },
  );

  // @phone: the phone viewport only
  test(
    'phone: the card button is a touch target of at least 44 px',
    { tag: '@phone' },
    async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('__tmPlatformKind', 'android'));
      await mockClaude(page, `Vorschlag:\n\nMorgen:\n- ${THING} (30 Min)`);
      await arrange(page);
      await addAnthropic(page);
      await ready(page, '/planner');
      await planWithAi(page);
      const preview = await sendAndPreview(page);
      // The preview's own buttons are touch targets too.
      for (const name of ['Senden', 'Nicht senden']) {
        const box = (await preview.getByRole('button', { name, exact: true }).boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
      await preview.getByRole('button', { name: 'Senden', exact: true }).click();
      const open = page
        .getByTestId('chat-proposal')
        .getByRole('button', { name: 'Vorschau ansehen' });
      await expect(open).toBeVisible();
      const box = (await open.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
    },
  );
});

test.describe('Mit KI planen (local model)', () => {
  // @desktop: the local model is a desktop feature
  test(
    'desktop: nothing goes to the provider, no preview; the question shows what it took along, on the device',
    { tag: '@desktop' },
    async ({ page }) => {
      let cloudCalls = 0;
      await page.route(API, (route) => {
        cloudCalls += 1;
        return route.abort();
      });
      await page.addInitScript(() => {
        localStorage.setItem('__tmPlatformKind', 'desktop');
        localStorage.setItem('__tmLocalModel', 'ready');
      });
      await arrange(page, { defaultEngine: 'local' });
      // The fake shell keeps its downloaded model in memory: download it, then stay in the app (no reload).
      await ready(page, '/settings/ai#ai-local');
      const section = page.locator('section[aria-labelledby="ai-local"]');
      await section.getByTestId('local-suggestions').getByRole('button').first().click();
      await page.getByTestId('local-consent-confirm').click();
      await expect(section.getByTestId('local-next-test')).toBeVisible();
      await page.evaluate(() => {
        history.pushState({}, '', '/planner');
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
      await expect(page.locator('main h1')).toBeVisible();
      await planWithAi(page);

      await sendPrefilled(page);
      await expect(page.getByTestId('chat-lookup-preview')).toHaveCount(0);
      const lookup = page.getByTestId('msg-user').getByTestId('chat-lookup-card');
      await expect(lookup).toContainText(/Nachgeschlagen: .*Planer/);
      await expect(lookup).toContainText('Auf diesem Gerät geblieben.');
      await lookup.getByText(/Nachgeschlagen: /).click();
      await expect(lookup).toContainText(THING);
      // The shell's fake model answers with a fixed JSON, no plan: an answer, but no proposal card.
      await expect(page.getByTestId('msg-assistant')).toBeVisible();
      await expect(page.getByTestId('chat-proposal')).toHaveCount(0);
      expect(cloudCalls).toBe(0);
    },
  );
});
