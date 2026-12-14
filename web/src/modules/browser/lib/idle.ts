export type Cancel = () => void;

/** Runs `fn` when the browser is idle (after first paint), else on a timer; returns a cancel. */
export function whenIdle(fn: () => void, delayMs: number): Cancel {
  let idle: number | null = null;
  const timer = setTimeout(() => {
    const ric = (globalThis as { requestIdleCallback?: (cb: () => void) => number })
      .requestIdleCallback;
    if (ric) idle = ric(fn);
    else fn();
  }, delayMs);
  return () => {
    clearTimeout(timer);
    const cic = (globalThis as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
    if (idle !== null && cic) cic(idle);
  };
}
