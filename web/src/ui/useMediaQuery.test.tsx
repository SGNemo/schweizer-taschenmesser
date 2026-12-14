// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMediaQuery } from './useMediaQuery';

function Probe() {
  return <div data-testid="q">{String(useMediaQuery('(min-width: 1200px)'))}</div>;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useMediaQuery', () => {
  it('follows a size change of the root before the query reports its change event', () => {
    let matches = false;
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        get matches() {
          return matches;
        },
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      })),
    );
    let fire: () => void = () => undefined;
    const observed: Element[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: () => void) {
          fire = cb;
        }
        observe(el: Element) {
          observed.push(el);
        }
        disconnect() {}
      },
    );
    render(<Probe />);
    expect(screen.getByTestId('q')).toHaveTextContent('false');
    expect(observed).toEqual([document.documentElement]);
    // the window jumped to fullscreen: the root's observer runs in that frame, the `change` event has not come yet
    matches = true;
    act(() => fire());
    expect(screen.getByTestId('q')).toHaveTextContent('true');
  });
});
