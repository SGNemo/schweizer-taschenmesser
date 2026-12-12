// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { findModel } from '@/core/ai/local/catalogue';
import { writeLocalPrefs } from '@/core/ai/local/prefs';
import { useLocalModel } from '@/core/ai/local/state';
import { clearAll, seed, useFixedClock } from '@/core/ai/testing';
import { listTraining, trainingRepo } from '@/core/ai/training/store';
import { setPlatform } from '@/core/platform';
import { createFakeLocalModel } from '@/core/platform/fakeLocalModel';
import { createWebPlatform } from '@/core/platform/web';
import { setNow } from '@/core/time/now';
import { tAi } from '@/strings.ai';
import { TrainingGround } from './TrainingGround';

const x = tAi.training;
const MODEL = findModel('qwen3.5-4b')!;

async function install(answer: () => string) {
  writeLocalPrefs({ file: MODEL.file, first: true, autoLoad: true, gpu: true });
  setPlatform({
    ...createWebPlatform(),
    kind: 'desktop',
    localModel: createFakeLocalModel({
      models: [{ file: MODEL.file, bytes: MODEL.bytes }],
      answer,
    }),
  });
  await useLocalModel.getState().refresh();
}

beforeEach(async () => {
  localStorage.clear();
  useFixedClock();
  await clearAll();
  await seed();
});
afterAll(() => {
  setNow();
  setPlatform(undefined);
});

const page = () =>
  render(
    <MemoryRouter>
      <TrainingGround />
    </MemoryRouter>,
  );

describe('TrainingGround', () => {
  it('saves a taught sentence with its entry and lists it', async () => {
    await install(() => JSON.stringify({ ops: [], confidence: 0, question: '' }));
    const user = userEvent.setup();
    page();
    const editor = await screen.findByTestId('training-editor');
    await user.type(within(editor).getByTestId('training-input'), 'Katzenfutter nicht vergessen');
    await user.click(within(editor).getByTestId('training-add-op'));
    const op = within(editor).getByTestId('training-op');
    expect(within(op).getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
    await user.click(within(editor).getByTestId('training-save'));
    await waitFor(async () => expect(await listTraining()).toHaveLength(1));
    const [row] = await listTraining();
    expect(row).toMatchObject({
      input: 'Katzenfutter nicht vergessen',
      active: true,
      source: 'manual',
    });
    expect(row!.ops).toHaveLength(1);
    expect(await screen.findByText('Katzenfutter nicht vergessen')).toBeTruthy();
  });

  it('a sentence without entries is a negative example', async () => {
    await install(() => JSON.stringify({ ops: [], confidence: 0, question: '' }));
    const user = userEvent.setup();
    page();
    const editor = await screen.findByTestId('training-editor');
    expect(within(editor).getByText(x.noOps)).toBeTruthy();
    await user.type(within(editor).getByTestId('training-input'), 'Was steht morgen an?');
    await user.click(within(editor).getByTestId('training-save'));
    await waitFor(async () => expect((await listTraining())[0]?.ops).toEqual([]));
  });

  it('the test run asks the model and shows how many came out right', async () => {
    await install(() =>
      JSON.stringify({
        ops: [{ module: 'calendar', action: 'create', data: { title: 'Katzenfutter' } }],
        confidence: 0.9,
        question: '',
      }),
    );
    await trainingRepo().create({
      input: 'Katzenfutter kaufen',
      today: '2026-09-29',
      ops: [{ module: 'calendar', action: 'create', data: { title: 'Katzenfutter' } }],
      active: true,
      source: 'manual',
    });
    const user = userEvent.setup();
    page();
    const run = await screen.findByTestId('training-run');
    await waitFor(() => expect((run as HTMLButtonElement).disabled).toBe(false));
    await user.click(run);
    expect((await screen.findByTestId('training-summary')).textContent).toBe(x.runResult(1, 1));
    expect(screen.getByText(x.outcome.exact!)).toBeTruthy();
  });

  it('without a built-in model it says so and keeps the test run off', async () => {
    setPlatform({ ...createWebPlatform(), kind: 'web' });
    await useLocalModel.getState().refresh();
    page();
    expect(await screen.findByTestId('training-no-model')).toBeTruthy();
    expect((screen.getByTestId('training-run') as HTMLButtonElement).disabled).toBe(true);
  });
});
