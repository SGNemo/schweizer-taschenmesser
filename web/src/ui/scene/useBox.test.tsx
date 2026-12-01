// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useBox } from './useBox';

function Probe() {
  const ref = useRef<HTMLDivElement>(null);
  const box = useBox(ref);
  return <div ref={ref} data-testid="box">{`${box.w}×${box.h}`}</div>;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('useBox', () => {
  it('takes the size from the ResizeObserver entry and never forces a layout', () => {
    let fire: (entries: unknown[]) => void = () => undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: (entries: unknown[]) => void) {
          fire = cb;
        }
        observe() {}
        disconnect() {}
      },
    );
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
    render(<Probe />);
    expect(screen.getByTestId('box')).toHaveTextContent('0×0');
    const target = screen.getByTestId('box');
    act(() =>
      fire([
        {
          target,
          borderBoxSize: [{ inlineSize: 476.4, blockSize: 250 }],
          contentRect: { width: 1, height: 1 },
        },
      ]),
    );
    expect(screen.getByTestId('box')).toHaveTextContent('476×250');
    // a resize by less than a pixel keeps the box
    act(() => fire([{ target, borderBoxSize: [{ inlineSize: 476.2, blockSize: 250.3 }] }]));
    expect(screen.getByTestId('box')).toHaveTextContent('476×250');
    expect(rect).not.toHaveBeenCalled();
  });

  it('a callback inside observe() (test stubs) sets the box without flushSync and without a warning', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private cb: (entries: unknown[]) => void) {}
        observe(target: Element) {
          this.cb([{ target, borderBoxSize: [{ inlineSize: 184, blockSize: 400 }] }]);
        }
        disconnect() {}
      },
    );
    render(<Probe />);
    expect(screen.getByTestId('box')).toHaveTextContent('184×400');
    expect(errors).not.toHaveBeenCalled();
  });

  it('without ResizeObserver it measures the element once', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 340,
      height: 120,
    } as DOMRect);
    render(<Probe />);
    expect(screen.getByTestId('box')).toHaveTextContent('340×120');
  });
});
