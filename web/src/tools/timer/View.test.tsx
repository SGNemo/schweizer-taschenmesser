// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToolLaunchContext } from '@/core/tools/launch';
import { t } from '@/strings';
import { useTimer } from './engine';
import { isRunning } from './logic';
import TimerTool from './View';

const s = t.tools.timer;

beforeEach(() => {
  useTimer.getState().reset();
  useTimer.getState().setMode('timer');
});
afterEach(() => {
  useTimer.getState().pause();
  useTimer.getState().reset();
  cleanup();
});

describe('timer tool, started from the overview', () => {
  it('Enter in the minutes field starts the countdown and ends the launch', () => {
    const done = vi.fn();
    render(
      <ToolLaunchContext.Provider value={{ direct: true, done }}>
        <TimerTool />
      </ToolLaunchContext.Provider>,
    );
    fireEvent.keyDown(screen.getByLabelText(s.minutes), { key: 'Enter' });
    expect(done).toHaveBeenCalledTimes(1);
    expect(isRunning(useTimer.getState().timer)).toBe(true);
  });

  it('in the toolbox Enter does nothing special', () => {
    render(<TimerTool />);
    fireEvent.keyDown(screen.getByLabelText(s.minutes), { key: 'Enter' });
    expect(isRunning(useTimer.getState().timer)).toBe(false);
  });

  it('the stopwatch stays open after starting', () => {
    const done = vi.fn();
    useTimer.getState().setMode('stopwatch');
    render(
      <ToolLaunchContext.Provider value={{ direct: true, done }}>
        <TimerTool />
      </ToolLaunchContext.Provider>,
    );
    fireEvent.click(screen.getByRole('button', { name: s.start }));
    expect(done).not.toHaveBeenCalled();
  });
});
