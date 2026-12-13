// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { tTimetrack } from '@/strings.timetrack';
import { getRunning, jobRepo, sessionRepo, startSession } from '../repo';
import TimerWidget from '../widgets/TimerWidget';

const draw = () =>
  render(
    <MemoryRouter>
      <TimerWidget />
    </MemoryRouter>,
  );

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 3, 14, 0).getTime());
  for (const t of ['client', 'job', 'session']) await db.table(`timetrack_${t}`).clear();
  useUiStore.setState({ toasts: [] } as never);
});
afterEach(() => {
  cleanup();
  setNow();
});

describe('Time tracking widget states', () => {
  it('without a project: the shared empty state with a link to the projects', async () => {
    draw();
    expect(await screen.findByText(tTimetrack.widgetText.none)).toBeVisible();
    expect(screen.getByRole('link', { name: tTimetrack.widgetText.addJob })).toHaveAttribute(
      'href',
      '/timetrack?view=jobs',
    );
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('ignores archived projects: with only an archived one the widget stays empty', async () => {
    await jobRepo.create({ name: 'Alt', tone: 0, billable: false, order: 0, archived: true });
    draw();
    expect(await screen.findByText(tTimetrack.widgetText.none)).toBeVisible();
  });

  it('idle: one button starts the first project and the timer runs', async () => {
    await jobRepo.create({ name: 'Zweites', tone: 1, billable: false, order: 2 });
    await jobRepo.create({ name: 'Website', tone: 0, billable: true, order: 1 });
    draw();
    const start = await screen.findByRole('button', { name: tTimetrack.startFor('Website') });
    await userEvent.click(start);
    await waitFor(async () => expect(await getRunning()).toBeDefined());
    // The widget turns into the running card with the stop button.
    expect(await screen.findByRole('button', { name: tTimetrack.stop })).toBeVisible();
  });

  it("running: names the project and the start time, says today's total, and Stopp ends it", async () => {
    const job = await jobRepo.create({ name: 'Website', tone: 0, billable: true, order: 0 });
    await sessionRepo.create({
      jobId: job.id,
      date: '2026-11-03',
      startTime: '09:00',
      endTime: '10:00',
      breakMin: 0,
    });
    await startSession(job.id);
    draw();
    // The context line keeps its text; its parts are separate boxes.
    const line = await screen.findByText(
      (_, el) =>
        el?.tagName === 'P' && el.textContent === 'Website · seit 14:00 · Heute: 1 Std 0 Min',
    );
    expect(line).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: tTimetrack.stop }));
    await waitFor(async () => expect(await getRunning()).toBeUndefined());
    expect(
      await screen.findByRole('button', { name: tTimetrack.startFor('Website') }),
    ).toBeVisible();
  });
});
