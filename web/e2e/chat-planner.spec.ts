import { expect, test, type Page, type Route } from '@playwright/test';
import { addAiPreset, dismissNotices, ready, showPreview } from './helpers';

/**
 * „Mit KI planen …“: the planner attached to a chat. Cloud (fake Anthropic), the local model (fake shell, desktop only)
 * and the phone. Deterministic "today": Monday 2026-11-09, 10:00.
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

function claudeSse(text: string): string {
  const ev = (type: string, data: Record<string, unknown>) =>
    `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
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

/** Every request body to the provider; the answer is the given text. */
async function mockClaude(page: Page, answer: string): Promise<string[]> {
  const bodies: string[] = [];
  await page.route(API, async (route: Route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    bodies.push(req.postData() ?? '');
    return route.fulfill({
      status: 200,
      headers: { ...CORS, 'content-type': 'text/event-stream' },
      body: claudeSse(answer),
    });
  });
  return bodies;
}

/** The planner's page menu: „Mit KI planen …“. */
async function planWithAi(page: Page) {
  await page.getByRole('button', { name: 'Weitere Optionen' }).click();
  await page.getByRole('menuitem', { name: 'Mit KI planen …' }).click();
}

/** Sends the prefilled question and returns the „Das wird mitgeschickt“ dialog. */
async function sendPrefilled(page: Page) {
  await expect(page.getByPlaceholder('Nachricht schreiben …')).toHaveValue(
    'Hilf mir, meine nächsten Tage einzuteilen.',
  );
  await page.getByRole('button', { name: 'Senden' }).click();
  const dialog = page.getByRole('dialog', { name: 'Das wird mitgeschickt' });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe('Mit KI planen (cloud)', () => {
  test('text and estimate are shown first, only the plan goes out, the answer lands in the planner after the preview', async ({
    page,
  }) => {
    const bodies = await mockClaude(page, `Gern, mein Vorschlag:\n\nMorgen:\n- ${THING} (30 Min)`);
    await arrange(page);
    await addAnthropic(page);
    await ready(page, '/planner');
    await planWithAi(page);

    const dialog = await sendPrefilled(page);
    await expect(dialog.getByTestId('chat-context-preview')).toContainText(
      'Heute: Montag 2026-11-09.',
    );
    await expect(dialog.getByTestId('chat-context-preview')).toContainText(THING);
    await expect(dialog.getByTestId('chat-context-estimate')).toContainText(/Etwa .* Token/);
    await expect(dialog).toContainText('geht zusammen mit deiner Frage an deinen Anbieter');
    // Nothing has left the device while the dialog is open.
    expect(bodies).toHaveLength(0);
    await dialog.getByRole('button', { name: 'Mit Daten senden' }).click();
    // The attach switch stays on: the next question previews fresh data again.
    await expect(page.getByRole('checkbox', { name: 'Daten anhängen' })).toBeChecked();

    const card = page.getByTestId('chat-proposal');
    await expect(card).toBeVisible();
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toContain('Heute: Montag 2026-11-09.');
    expect(bodies[0]).toContain(THING);
    // The blocker's words and the day note are off by default: they never left the device.
    expect(bodies[0]).not.toContain(BLOCKER);
    expect(bodies[0]).not.toContain(NOTE);
    expect(bodies[0]).not.toContain('Fuchsbauer');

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
    const dialog = await sendPrefilled(page);
    await dialog.getByRole('button', { name: 'Mit Daten senden' }).click();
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
      const dialog = await sendPrefilled(page);
      await dialog.getByRole('button', { name: 'Mit Daten senden' }).click();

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
      const dialog = await sendPrefilled(page);
      await dialog.getByRole('button', { name: 'Mit Daten senden' }).click();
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
    'desktop: nothing goes to the provider, the dialog says the text stays on the device',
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

      const dialog = await sendPrefilled(page);
      await expect(dialog).toContainText('Dieser Text bleibt auf diesem Gerät.');
      await expect(dialog.getByTestId('chat-context-preview')).toContainText(THING);
      await expect(dialog.getByTestId('chat-context-estimate')).toContainText('kostet nichts');
      await dialog.getByRole('button', { name: 'Mit Daten senden' }).click();
      // The shell's fake model answers with a fixed JSON, no plan: an answer, but no proposal card.
      await expect(page.getByTestId('msg-assistant')).toBeVisible();
      await expect(page.getByTestId('chat-proposal')).toHaveCount(0);
      expect(cloudCalls).toBe(0);
    },
  );
});
