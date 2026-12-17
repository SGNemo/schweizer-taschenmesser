// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { db } from '@/core/db/db';
import { loadModuleStates, useModuleStates } from '@/core/modules/activation';
import { useUiStore } from '@/stores/ui';
import { backDepth, resetBackStack } from '@/core/shell/backStack';
import { readSetupState, SETUP_STATE_KEY, markStepDone } from '@/core/setup/state';
import type { SetupStepDef, SetupStepProps } from '@/core/setup/types';
import { t } from '@/strings';
import { SetupWizard } from './SetupWizard';
import { WelcomeCard } from './WelcomeCard';

const s = t.setup;
const commits: Record<string, Mock<() => Promise<void>>> = {};

function makeStep(id: string, order: number, commit?: () => Promise<void>): SetupStepDef {
  commits[id] = vi.fn<() => Promise<void>>(commit ?? (async () => {}));
  function Body({ registerCommit }: SetupStepProps) {
    useEffect(() => {
      registerCommit(commits[id]!);
      return () => registerCommit(null);
    }, [registerCommit]);
    return <p>{`Inhalt ${id}`}</p>;
  }
  return {
    id,
    title: `Schritt ${id}`,
    description: `Beschreibung ${id}`,
    order,
    since: 1,
    component: async () => ({ default: Body }),
  };
}

let steps: SetupStepDef[];
beforeEach(async () => {
  await db.table('_meta').delete(SETUP_STATE_KEY);
  steps = [makeStep('a', 1), makeStep('b', 2), makeStep('c', 3)];
});

async function open(props: Partial<React.ComponentProps<typeof SetupWizard>> = {}) {
  const onClose = vi.fn();
  render(<SetupWizard steps={steps} onClose={onClose} {...props} />);
  return { onClose, user: userEvent.setup() };
}

describe('setup wizard', () => {
  it('holds one Back entry, not one per layer (assistant + dialog)', async () => {
    resetBackStack();
    await open();
    expect(await screen.findByText('Inhalt a')).toBeInTheDocument();
    expect(backDepth()).toBe(1);
  });

  it('saves each step on "Weiter" and shows a summary at the end', async () => {
    const { user, onClose } = await open();
    expect(await screen.findByText('Inhalt a')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: s.next }));
    expect(await screen.findByText('Inhalt b')).toBeInTheDocument();
    expect(commits.a).toHaveBeenCalledTimes(1);
    expect((await readSetupState())?.doneSteps).toEqual(['a']);
    await user.click(screen.getByRole('button', { name: s.skip }));
    await user.click(await screen.findByRole('button', { name: s.finish }));
    expect(await screen.findByTestId('setup-summary')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: s.finish }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(await readSetupState()).toMatchObject({
      status: 'completed',
      doneSteps: ['a', 'c'],
      skippedSteps: ['b'],
    });
    expect(commits.b).not.toHaveBeenCalled();
  });

  it('cancelling drops only the current step: earlier ones stay, this one is not written', async () => {
    const { user, onClose } = await open();
    await screen.findByText('Inhalt a');
    await user.click(screen.getByRole('button', { name: s.next }));
    await screen.findByText('Inhalt b');
    await user.click(screen.getByRole('button', { name: t.actions.close }));
    expect(await screen.findByTestId('setup-confirm')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: s.later }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(commits.b).not.toHaveBeenCalled();
    expect(await readSetupState()).toMatchObject({ status: 'inProgress', doneSteps: ['a'] });
  });

  it('"Einrichtung beenden" dismisses but keeps the progress for the checklist', async () => {
    const { user, onClose } = await open();
    await screen.findByText('Inhalt a');
    await user.click(screen.getByRole('button', { name: s.next }));
    await screen.findByText('Inhalt b');
    await user.click(screen.getByRole('button', { name: t.actions.close }));
    await user.click(await screen.findByRole('button', { name: s.end }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(await readSetupState()).toMatchObject({ status: 'dismissed', doneSteps: ['a'] });
  });

  it('"Weiter einrichten" returns to the step; Esc in the confirmation does the same', async () => {
    const { user, onClose } = await open();
    await screen.findByText('Inhalt a');
    fireEvent(document.querySelector('dialog')!, new Event('cancel', { cancelable: true }));
    expect(await screen.findByTestId('setup-confirm')).toBeInTheDocument();
    fireEvent(document.querySelector('dialog')!, new Event('cancel', { cancelable: true }));
    expect(await screen.findByText('Inhalt a')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t.actions.close }));
    await user.click(await screen.findByRole('button', { name: s.keepGoing }));
    expect(await screen.findByText('Inhalt a')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(await readSetupState()).toBeNull();
  });

  it('the Android back gesture opens the confirmation instead of leaving', async () => {
    await open();
    await screen.findByText('Inhalt a');
    act(() => window.history.back());
    expect(await screen.findByTestId('setup-confirm')).toBeInTheDocument();
  });

  it('a failing step is not marked done and shows a generic message', async () => {
    steps = [makeStep('a', 1, async () => Promise.reject(new Error('token=sk-invented')))];
    const { user } = await open();
    await screen.findByText('Inhalt a');
    await user.click(screen.getByRole('button', { name: s.finish }));
    expect(await screen.findByRole('alert')).toHaveTextContent(s.commitFailed);
    expect(screen.queryByText(/sk-invented/)).toBeNull();
    expect(await readSetupState()).toBeNull();
  });

  it('a progress write that fails keeps "Weiter" working; leaving closes even when the pause cannot be saved', async () => {
    const put = vi.spyOn(db.table('_meta'), 'put').mockRejectedValueOnce(new Error('write failed'));
    const { user, onClose } = await open();
    await screen.findByText('Inhalt a');
    await user.click(screen.getByRole('button', { name: s.next }));
    expect(await screen.findByRole('alert')).toHaveTextContent(s.commitFailed);
    // the second try goes through: no dead button
    await user.click(screen.getByRole('button', { name: s.next }));
    expect(await screen.findByText('Inhalt b')).toBeInTheDocument();
    put.mockRejectedValueOnce(new Error('write failed'));
    await user.click(screen.getByRole('button', { name: t.actions.close }));
    await user.click(await screen.findByRole('button', { name: s.later }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    put.mockRestore();
  });

  it('offers to resume where the user stopped, or to look at everything again', async () => {
    await markStepDone('a');
    const { user } = await open();
    await user.click(await screen.findByRole('button', { name: s.resumeAt('Schritt b') }));
    expect(await screen.findByText('Inhalt b')).toBeInTheDocument();
  });

  it('A01: a pause in the first-run questions resumes at that very question', async () => {
    steps = [makeStep('core.basics', 10), makeStep('core.sync', 20), makeStep('core.profiles', 30)];
    const first = await open();
    await screen.findByText('Inhalt core.basics');
    expect(screen.getByText(s.questionOf(1, 2))).toBeInTheDocument();
    await first.user.click(screen.getByRole('button', { name: s.next }));
    await screen.findByText('Inhalt core.profiles');
    await first.user.click(screen.getByRole('button', { name: t.actions.close }));
    await first.user.click(await screen.findByRole('button', { name: s.later }));
    await waitFor(() => expect(first.onClose).toHaveBeenCalled());
    cleanup();
    const again = await open();
    await again.user.click(
      await screen.findByRole('button', { name: s.resumeAt(s.quick.profiles.title) }),
    );
    expect(await screen.findByText('Inhalt core.profiles')).toBeInTheDocument();
    expect(screen.getByText(s.questionOf(2, 2))).toBeInTheDocument();
    expect(screen.queryByText('Inhalt core.sync')).toBeNull();
  });

  it('council F2: a pause on question 1 before any answer resumes at question 1', async () => {
    steps = [makeStep('core.basics', 10), makeStep('core.sync', 20), makeStep('core.profiles', 30)];
    const first = await open();
    await screen.findByText('Inhalt core.basics');
    await first.user.click(screen.getByRole('button', { name: s.restLater }));
    await waitFor(() => expect(first.onClose).toHaveBeenCalled());
    cleanup();
    const again = await open();
    await again.user.click(
      await screen.findByRole('button', { name: s.resumeAt(s.quick.basics.title) }),
    );
    expect(await screen.findByText('Inhalt core.basics')).toBeInTheDocument();
    expect(screen.getByText(s.questionOf(1, 2))).toBeInTheDocument();
  });

  it('A02: the questions show the whole way up front, and the last button says what it does', async () => {
    steps = [makeStep('core.basics', 10), makeStep('core.sync', 20), makeStep('core.profiles', 30)];
    await open();
    await screen.findByText('Inhalt core.basics');
    const overview = screen.getByTestId('setup-overview');
    expect(overview).toHaveAttribute('open');
    expect(overview).toHaveTextContent(s.overviewQuestions(2));
    expect(overview).toHaveTextContent(s.overviewAfter);
    await userEvent.setup().click(screen.getByRole('button', { name: s.next }));
    expect(await screen.findByRole('button', { name: s.finishQuestions })).toBeInTheDocument();
    // Open on the first question only; later it is one folded line, so the question stays on top.
    expect(screen.getByTestId('setup-overview')).not.toHaveAttribute('open');
  });

  it('"Von vorn" shows all steps again and changes no progress', async () => {
    await markStepDone('a');
    const { user } = await open();
    await user.click(await screen.findByRole('button', { name: s.fromStart }));
    expect(await screen.findByText('Inhalt a')).toBeInTheDocument();
    expect((await readSetupState())?.doneSteps).toEqual(['a']);
  });

  it('opens directly at a step from the checklist', async () => {
    await markStepDone('a');
    await open({ stepId: 'c' });
    expect(await screen.findByText('Inhalt c')).toBeInTheDocument();
  });

  it('skips steps whose condition is false', async () => {
    steps = [makeStep('a', 1), { ...makeStep('b', 2), when: () => false }, makeStep('c', 3)];
    const { user } = await open();
    await screen.findByText('Inhalt a');
    await user.click(screen.getByRole('button', { name: s.next }));
    expect(await screen.findByText('Inhalt c')).toBeInTheDocument();
  });
});

/** The card navigates („Tage einteilen“): it lives inside the router, like on the overview. */
const inRouter = () => (
  <MemoryRouter initialEntries={['/']}>
    <Routes>
      <Route path="/" element={<WelcomeCard />} />
      <Route path="/planner" element={<p data-testid="planner-route">Planer</p>} />
    </Routes>
  </MemoryRouter>
);

describe('welcome card', () => {
  it('"Später" dismisses for good and the card does not come back', async () => {
    await db.table('_meta').put({
      key: SETUP_STATE_KEY,
      value: {
        status: 'notStarted',
        doneSteps: [],
        skippedSteps: [],
        version: 1,
        checklistHidden: false,
      },
    });
    const user = userEvent.setup();
    const { unmount } = render(inRouter());
    await user.click(await screen.findByRole('button', { name: s.welcomeLater }));
    await waitFor(() => expect(screen.queryByTestId('setup-welcome')).toBeNull());
    expect((await readSetupState())?.status).toBe('dismissed');
    unmount();
    render(inRouter());
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId('setup-welcome')).toBeNull();
  });

  it('is not offered on an existing installation (dismissed)', async () => {
    await db.table('_meta').put({
      key: SETUP_STATE_KEY,
      value: {
        status: 'dismissed',
        doneSteps: [],
        skippedSteps: [],
        version: 1,
        checklistHidden: false,
      },
    });
    render(inRouter());
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId('setup-welcome')).toBeNull();
  });

  it('round 5: the welcome card asks one thing only (the reading aid lives in "Fokus-Hilfen")', async () => {
    await db.table('_meta').put({
      key: SETUP_STATE_KEY,
      value: {
        status: 'notStarted',
        doneSteps: [],
        skippedSteps: [],
        version: 1,
        checklistHidden: false,
      },
    });
    render(inRouter());
    const card = await screen.findByTestId('setup-welcome');
    expect(screen.queryByTestId('read-hint')).toBeNull();
    // „Einrichtung starten“ (the one primary), „Tage einteilen“, „Später“.
    expect(card.querySelectorAll('button')).toHaveLength(3);
    expect(card.querySelectorAll('[data-variant="primary"]')).toHaveLength(1);
  });

  it('„Tage einteilen“ switches on the planner and the ToDos, ends the offer and opens the planner sheet', async () => {
    await db.table('_meta').put({
      key: SETUP_STATE_KEY,
      value: {
        status: 'notStarted',
        doneSteps: [],
        skippedSteps: [],
        version: 1,
        checklistHidden: false,
      },
    });
    await db.table('_modules').clear();
    const user = userEvent.setup();
    render(inRouter());
    await user.click(await screen.findByRole('button', { name: s.welcomePlanDays }));
    await screen.findByTestId('planner-route');
    expect((await readSetupState())?.status).toBe('dismissed');
    const states = await loadModuleStates();
    expect(states.planner).toBe(true);
    expect(states.todos).toBe(true);
    // Only what the planner needs: the ToDos are on by default, so only the planner's row was written.
    expect((await db.table('_modules').toArray()).map((r) => r.id)).toEqual(['planner']);
    expect(useUiStore.getState().openAreas).toContain('plan');
  });

  it('„Tage einteilen“ opens the planner only once its route exists (never the „module is off“ route)', async () => {
    await db.table('_meta').put({
      key: SETUP_STATE_KEY,
      value: {
        status: 'notStarted',
        doneSteps: [],
        skippedSteps: [],
        version: 1,
        checklistHidden: false,
      },
    });
    await db.table('_modules').clear();
    // Like the app's router: the planner's page exists only while the live module states say it is on;
    // before that the path is the „module is off“ route (which leads to the library).
    let sawOff = false;
    function PlannerRoute() {
      const on = !!useModuleStates()?.planner;
      useEffect(() => {
        if (!on) sawOff = true;
      }, [on]);
      return on ? <p data-testid="planner-route">Planer</p> : null;
    }
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<WelcomeCard />} />
          <Route path="/planner" element={<PlannerRoute />} />
        </Routes>
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole('button', { name: s.welcomePlanDays }));
    await screen.findByTestId('planner-route');
    expect(sawOff).toBe(false);
  });
});
