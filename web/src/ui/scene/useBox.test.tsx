// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { useLayoutEffect, useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useBox, watchRead } from './useBox';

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

  describe('one shared observer', () => {
    interface Fake {
      cb: (entries: unknown[]) => void;
      observed: Element[];
      unobserved: Element[];
      disconnected: boolean;
    }
    function stub() {
      const instances: Fake[] = [];
      vi.stubGlobal(
        'ResizeObserver',
        class {
          self: Fake;
          constructor(cb: (entries: unknown[]) => void) {
            this.self = { cb, observed: [], unobserved: [], disconnected: false };
            instances.push(this.self);
          }
          observe(el: Element) {
            this.self.observed.push(el);
          }
          unobserve(el: Element) {
            this.self.unobserved.push(el);
          }
          disconnect() {
            this.self.disconnected = true;
          }
        },
      );
      return instances;
    }
    const only = (instances: Fake[]): Fake => {
      expect(instances).toHaveLength(1);
      return instances[0] as Fake;
    };
    const entry = (target: Element, w: number, h: number) => ({
      target,
      borderBoxSize: [{ inlineSize: w, blockSize: h }],
    });

    let renders: string[] = [];
    function Named({ id }: { id: string }) {
      const ref = useRef<HTMLDivElement>(null);
      const box = useBox(ref);
      renders.push(id);
      return <div ref={ref} data-testid={id}>{`${box.w}×${box.h}`}</div>;
    }
    function Two({ a = true, b = true }: { a?: boolean; b?: boolean }) {
      return (
        <>
          {a ? <Named id="a" /> : null}
          {b ? <Named id="b" /> : null}
        </>
      );
    }

    it('two hook users construct exactly one ResizeObserver', () => {
      const instances = stub();
      render(<Two />);
      expect(instances).toHaveLength(1);
      expect(only(instances).observed).toEqual([screen.getByTestId('a'), screen.getByTestId('b')]);
    });

    it('one notification updates both boxes in one commit, readable at once (no act)', () => {
      const instances = stub();
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      render(<Two />);
      const [a, b] = [screen.getByTestId('a'), screen.getByTestId('b')];
      renders = [];
      only(instances).cb([entry(a, 300, 100), entry(b, 120.4, 60)]);
      expect(a).toHaveTextContent('300×100');
      expect(b).toHaveTextContent('120×60');
      // one commit: each component rendered once
      expect(renders.sort()).toEqual(['a', 'b']);
    });

    it('a later notification (not the first) is synchronous too', () => {
      const instances = stub();
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      render(<Two />);
      const [a, b] = [screen.getByTestId('a'), screen.getByTestId('b')];
      only(instances).cb([entry(a, 300, 100), entry(b, 120, 60)]);
      only(instances).cb([entry(a, 310, 100)]);
      expect(a).toHaveTextContent('310×100');
      expect(b).toHaveTextContent('120×60');
      only(instances).cb([entry(b, 99, 61)]);
      expect(b).toHaveTextContent('99×61');
    });

    it('a notification that rounds to the current pixels renders nothing', () => {
      const instances = stub();
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      render(<Two />);
      const [a, b] = [screen.getByTestId('a'), screen.getByTestId('b')];
      only(instances).cb([entry(a, 300, 100), entry(b, 120, 60)]);
      renders = [];
      only(instances).cb([entry(a, 300.3, 99.8), entry(b, 119.6, 60.4)]);
      expect(renders).toEqual([]);
      expect(a).toHaveTextContent('300×100');
    });

    it('a reader reads before any box is drawn, and its update comes in the same commit', () => {
      const instances = stub();
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const log: string[] = [];
      function Reading() {
        const ref = useRef<HTMLDivElement>(null);
        const text = useRef<HTMLSpanElement>(null);
        const box = useBox(ref);
        const [read, setRead] = useState(0);
        useLayoutEffect(() => {
          let n = 0;
          return watchRead([text.current!], () => {
            // the boxes are not written yet when the reader runs
            log.push(`read at ${ref.current!.dataset.w}`);
            const v = ++n;
            return () => setRead(v);
          });
        }, []);
        log.push(`render ${box.w} ${read}`);
        return (
          <div ref={ref} data-testid="r" data-w={box.w}>
            <span ref={text} data-testid="t" />
          </div>
        );
      }
      render(<Reading />);
      const ro = only(instances);
      expect(ro.observed).toEqual([screen.getByTestId('r'), screen.getByTestId('t')]);
      log.length = 0;
      ro.cb([entry(screen.getByTestId('r'), 300, 100), entry(screen.getByTestId('t'), 80, 20)]);
      expect(log).toEqual(['read at 0', 'render 300 1']);
    });

    it('a reader alone keeps the observer; its stop unobserves its element', () => {
      const instances = stub();
      const el = document.createElement('div');
      const stop = watchRead([el], () => undefined);
      const ro = only(instances);
      expect(ro.observed).toEqual([el]);
      stop();
      expect(ro.unobserved).toEqual([el]);
      expect(ro.disconnected).toBe(true);
    });

    it('unmounting a user unobserves its element, the last one disconnects the observer', () => {
      const instances = stub();
      const { rerender } = render(<Two />);
      const [a, b] = [screen.getByTestId('a'), screen.getByTestId('b')];
      rerender(<Two a={false} />);
      expect(only(instances).unobserved).toEqual([a]);
      expect(only(instances).disconnected).toBe(false);
      rerender(<Two a={false} b={false} />);
      expect(only(instances).unobserved).toEqual([a, b]);
      expect(only(instances).disconnected).toBe(true);
    });
  });
});

describe('useBox on a window jump', () => {
  it('draws after the first paint when the window jumped, at once on a small step', async () => {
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
    render(<Probe />);
    const target = screen.getByTestId('box');
    const size = (w: number) => [{ target, borderBoxSize: [{ inlineSize: w, blockSize: 100 }] }];
    vi.stubGlobal('innerWidth', 1100);
    act(() => fire(size(400)));
    expect(target).toHaveTextContent('400×100');
    // a drag step: drawn in the same frame
    vi.stubGlobal('innerWidth', 1130);
    act(() => fire(size(420)));
    expect(target).toHaveTextContent('420×100');
    // fullscreen: the old drawing stays for this frame, the new one follows in the next task
    vi.stubGlobal('innerWidth', 2000);
    act(() => fire(size(900)));
    expect(target).toHaveTextContent('420×100');
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(target).toHaveTextContent('900×100');
  });
});
