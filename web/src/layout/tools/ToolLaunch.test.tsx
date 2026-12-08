// @vitest-environment jsdom
import { StrictMode } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToolLaunchContext, useDirectStart, useToolLaunch } from '@/core/tools/launch';
import { allTools } from '@/core/tools/registry';
import { ToolLaunch, launchFocusTarget } from './ToolLaunch';

vi.mock('./lazyTools', () => ({
  ToolBody: () => {
    const { done, direct } = useToolLaunch();
    return (
      <section>
        <input aria-label="field" />
        <button onClick={done}>{direct ? 'finish' : 'finish-toolbox'}</button>
      </section>
    );
  },
}));

const tool = allTools.find((x) => x.id === 'calc')!;
afterEach(cleanup);

const html = (inner: string) => {
  const el = document.createElement('div');
  el.innerHTML = inner;
  return el;
};

describe('launchFocusTarget', () => {
  it('prefers data-launch-focus, then data-autofocus, then a text field, a file input, the primary button', () => {
    const all = html(
      '<button data-variant="primary" id="p"></button><input type="file" id="f"><input id="i"><input data-autofocus id="a"><button data-launch-focus id="l"></button>',
    );
    expect(launchFocusTarget(all)!.id).toBe('l');
    all.querySelector('#l')!.remove();
    expect(launchFocusTarget(all)!.id).toBe('a');
    all.querySelector('#a')!.remove();
    expect(launchFocusTarget(all)!.id).toBe('i');
    all.querySelector('#i')!.remove();
    expect(launchFocusTarget(all)!.id).toBe('f');
    all.querySelector('#f')!.remove();
    expect(launchFocusTarget(all)!.id).toBe('p');
    all.querySelector('#p')!.remove();
    expect(launchFocusTarget(all)).toBeNull();
  });

  it('skips disabled elements and non-text inputs', () => {
    const all = html(
      '<button data-launch-focus disabled id="l"></button><input data-autofocus disabled id="a"><input type="checkbox" id="c"><input type="range" id="r"><input disabled id="d"><input type="search" id="s">',
    );
    expect(launchFocusTarget(all)!.id).toBe('s');
    all.querySelector('#s')!.remove();
    expect(launchFocusTarget(all)).toBeNull();
  });
});

function Probe({ onStart }: { onStart: () => void }) {
  useDirectStart(onStart);
  return null;
}

describe('useDirectStart', () => {
  it('runs once when started directly', () => {
    const start = vi.fn();
    const ctx = { direct: true, done: vi.fn() };
    const { rerender } = render(
      <ToolLaunchContext.Provider value={ctx}>
        <Probe onStart={start} />
      </ToolLaunchContext.Provider>,
    );
    rerender(
      <ToolLaunchContext.Provider value={ctx}>
        <Probe onStart={start} />
      </ToolLaunchContext.Provider>,
    );
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('runs once under StrictMode (double mount)', () => {
    const start = vi.fn();
    render(
      <StrictMode>
        <ToolLaunchContext.Provider value={{ direct: true, done: vi.fn() }}>
          <Probe onStart={start} />
        </ToolLaunchContext.Provider>
      </StrictMode>,
    );
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('never runs with the default context (toolbox)', () => {
    const start = vi.fn();
    render(<Probe onStart={start} />);
    expect(start).not.toHaveBeenCalled();
  });
});

describe('ToolLaunch', () => {
  it('shows the tool alone in a dialog titled after it, and done() closes it', () => {
    const onClose = vi.fn();
    render(<ToolLaunch tool={tool} onClose={onClose} />);
    const stage = screen.getByTestId('tool-launch');
    expect(stage.dataset.tool).toBe('calc');
    expect(screen.queryByRole('searchbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'finish' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
