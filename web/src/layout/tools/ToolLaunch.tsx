import { useEffect, useMemo, useRef } from 'react';
import { useFocusSettings } from '@/core/settings/focus';
import { ToolLaunchContext, type ToolLaunch as Launch } from '@/core/tools/launch';
import { recordToolUse } from '@/core/tools/recent';
import type { ToolManifest } from '@/core/tools/types';
import { Dialog, useMediaQuery } from '@/ui';
import { ToolStage } from './ToolStage';
import styles from './ToolLaunch.module.css';

/** Same breakpoint as the toolbox: below it the tool fills the screen. */
const PHONE = '(max-width: 899px)';
/** The tool body loads lazily (and may wait for the network once): look for its field for up to ~2 s. */
const MAX_FRAMES = 120;

const TEXT_FIELD =
  'textarea:not(:disabled), input:not(:disabled):not([type=radio]):not([type=checkbox]):not([type=hidden]):not([type=range]):not([type=file]):not([type=color]):not([type=button]):not([type=submit]):not([type=reset])';

/**
 * Where focus lands when a tool starts from the overview, in this order: what the tool marks for a direct start
 * (`data-launch-focus`), its own field (`data-autofocus`), the first field to type in, the first file picker, its
 * main button. `null` while the body has not rendered yet.
 */
export function launchFocusTarget(body: ParentNode): HTMLElement | null {
  return (
    body.querySelector<HTMLElement>('[data-launch-focus]:not(:disabled)') ??
    body.querySelector<HTMLElement>('[data-autofocus]:not(:disabled)') ??
    body.querySelector<HTMLElement>(TEXT_FIELD) ??
    body.querySelector<HTMLElement>('input[type=file]:not(:disabled)') ??
    body.querySelector<HTMLElement>('button[data-variant="primary"]:not(:disabled)')
  );
}

/**
 * One pinned tool started from the overview: the tool alone (no list, no search) in its own colours, already at
 * work. Esc, the close button, Android's Back or the tool's own "done" end it, and the overview is back with focus
 * on the chip (`PinnedTools` puts it back). On every platform the first field takes the focus, also on a phone:
 * a tool started for typing opens its keyboard.
 */
export function ToolLaunch({ tool, onClose }: { tool: ToolManifest; onClose: () => void }) {
  const phone = useMediaQuery(PHONE);
  const [focus] = useFocusSettings();
  const stageRef = useRef<HTMLDivElement>(null);
  // A late `done()` (a save or picker that resolves after the dialog was closed) must not end a later launch.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const launch = useMemo<Launch>(
    () => ({
      direct: true,
      done: () => {
        if (alive.current) onClose();
      },
    }),
    [onClose],
  );

  // Starting a tool counts as using it (device-local, off with "Verlauf in der Suche"), as a pick in the toolbox.
  useEffect(() => {
    if (focus.searchHistory) recordToolUse(tool.id);
  }, [tool.id, focus.searchHistory]);

  // Focus follows into the tool once its body is there. It never takes focus back from where the user (or the
  // tool itself) has put it meanwhile: only from nowhere, the dialog or its close button.
  useEffect(() => {
    let frames = 0;
    let raf = 0;
    const step = () => {
      const stage = stageRef.current;
      if (!stage) return;
      const dialog = stage.closest('dialog');
      const active = document.activeElement;
      const free =
        !active ||
        active === document.body ||
        active === dialog ||
        (dialog !== null && dialog.contains(active) && !stage.contains(active));
      if (!free) return;
      const target = launchFocusTarget(stage);
      if (target) {
        target.focus();
        return;
      }
      if (frames++ < MAX_FRAMES) raf = requestAnimationFrame(step);
      else stage.querySelector<HTMLElement>('section')?.focus({ preventScroll: true });
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [tool.id]);

  return (
    <Dialog
      open
      onClose={onClose}
      title={tool.name}
      size="wide"
      variant={phone ? 'full' : 'center'}
      identity={null}
    >
      <div ref={stageRef} className={styles.stage} data-testid="tool-launch" data-tool={tool.id}>
        <ToolLaunchContext.Provider value={launch}>
          <ToolStage tool={tool} />
        </ToolLaunchContext.Provider>
      </div>
    </Dialog>
  );
}
