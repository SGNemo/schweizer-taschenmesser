import { createContext, useContext, useEffect, useLayoutEffect, useRef } from 'react';

/**
 * A tool started straight from the overview (a pinned chip, `home/PinnedTools.tsx`) instead of from the toolbox list.
 * `direct`: the tool starts its work at once (the screenshot begins the region pick, the timer counts down after
 * Enter …); `done()`: the work is finished or given up, the tool closes and the overview is back. In the toolbox
 * (and the detached window) there is no launch: `direct` is false and `done()` does nothing, so the tools behave
 * there as before.
 */
export interface ToolLaunch {
  direct: boolean;
  done(): void;
}

const none: ToolLaunch = { direct: false, done: () => undefined };

export const ToolLaunchContext = createContext<ToolLaunch>(none);

export function useToolLaunch(): ToolLaunch {
  return useContext(ToolLaunchContext);
}

/**
 * Runs `start` once after the tool appeared, only when it was started directly. Once per mounted tool: the second
 * effect pass of React's development double-mount does not start it again.
 */
export function useDirectStart(start: () => void): void {
  const { direct } = useToolLaunch();
  const ran = useRef(false);
  const latest = useRef(start);
  useLayoutEffect(() => {
    latest.current = start;
  });
  useEffect(() => {
    if (!direct || ran.current) return;
    ran.current = true;
    latest.current();
  }, [direct]);
}

/**
 * Whether the page may still open a picker (screen, file) on its own: the click on the chip lends a few seconds of
 * "user activation". Where the browser does not tell, it is assumed (the picker then simply does not open).
 */
export function mayOpenPicker(): boolean {
  const activation = (navigator as Navigator & { userActivation?: { isActive: boolean } })
    .userActivation;
  return activation ? activation.isActive : true;
}
