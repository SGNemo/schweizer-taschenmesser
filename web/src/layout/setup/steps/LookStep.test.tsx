// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { allSetupSteps } from '@/core/setup/registry';
import { continueOutcome, markStepDone, readSetupState, SETUP_STATE_KEY } from '@/core/setup/state';
import { SETUP_VERSION, type SetupStepProps } from '@/core/setup/types';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import LookStep from './LookStep';

/** "Aussehen" (living scenes, package 0): the "Bilder" choice in the setup assistant. */
const props: SetupStepProps = {
  ctx: { modules: {}, platform: 'web', isNative: false },
  registerCommit: () => {},
  setCanContinue: () => {},
};

beforeEach(async () => {
  await db.table('_meta').clear();
  localStorage.clear();
  useUiStore.getState().setPictures('playful');
});
afterEach(cleanup);

describe('setup step "Aussehen"', () => {
  it('sits directly after the basics, is new for an installation that went through version 1', () => {
    const ids = allSetupSteps.map((s) => s.id);
    expect(ids.indexOf('core.look')).toBe(ids.indexOf('core.basics') + 1);
    const step = allSetupSteps.find((s) => s.id === 'core.look')!;
    expect(step.since).toBe(SETUP_VERSION);
    expect(step.since).toBeGreaterThan(1);
    expect(step.title).toBe(t.setup.steps.look.title);
    // "Weiter" settles it: the step counts as done once it was shown.
    expect(continueOutcome(step, false, undefined)).toBe('done');
  });

  it('preselects the current value, applies a choice at once, three cards with a preview each', async () => {
    const user = userEvent.setup();
    render(<LookStep {...props} />);
    const group = screen.getByRole('group', { name: t.settings.pictures.title });
    const radios = within(group).getAllByRole('radio');
    expect(radios).toHaveLength(3);
    expect(screen.getByRole('radio', { name: t.settings.pictures.playful })).toBeChecked();
    expect(group.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(3);
    await user.click(screen.getByRole('radio', { name: t.settings.pictures.tidy }));
    expect(useUiStore.getState().pictures).toBe('tidy');
    expect(localStorage.getItem('tm-pictures')).toBe('tidy');
    expect(document.documentElement.dataset.pictures).toBe('tidy');
  });

  it('progress keeps the step id only, never the chosen value', async () => {
    const user = userEvent.setup();
    render(<LookStep {...props} />);
    await user.click(screen.getByRole('radio', { name: t.settings.pictures.tidy }));
    await markStepDone('core.look');
    const state = await readSetupState();
    expect(state?.doneSteps).toEqual(['core.look']);
    const row = await db.table('_meta').get(SETUP_STATE_KEY);
    expect(JSON.stringify(row.value)).not.toMatch(/tidy|playful|subtle|pictures/);
  });
});
