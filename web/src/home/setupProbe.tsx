import { useEffect, useState } from 'react';
import type { WidgetSetupLoader, WidgetSetupStep } from '@/core/modules/types';

type SetupHook = () => WidgetSetupStep | null | undefined;
/** Loaded hooks by widget key: a page that mounts again asks at once, without a second import round trip. */
const hooks = new Map<string, SetupHook>();

/**
 * Reads one widget's `WidgetDef.setup` (QA round 7 H1) and reports it to the overview: the step while the widget is
 * not set up, `null` once it is (or when its hook fails to load: then it simply stays a card). Draws nothing.
 */
export function SetupProbe({
  widgetKey,
  load,
  onState,
}: {
  widgetKey: string;
  load: WidgetSetupLoader;
  onState: (key: string, state: WidgetSetupStep | null) => void;
}) {
  const [hook, setHook] = useState<SetupHook | undefined>(() => hooks.get(widgetKey));
  useEffect(() => {
    if (hook) return;
    let live = true;
    load()
      .then((m) => {
        hooks.set(widgetKey, m.default);
        if (live) setHook(() => m.default);
      })
      .catch(() => {
        if (live) onState(widgetKey, null);
      });
    return () => {
      live = false;
    };
  }, [hook, load, onState, widgetKey]);
  return hook ? <Run hook={hook} widgetKey={widgetKey} onState={onState} /> : null;
}

/** One instance per loaded hook: the hook never changes for it, so the rules of hooks hold. */
function Run({
  hook: useSetup,
  widgetKey,
  onState,
}: {
  hook: SetupHook;
  widgetKey: string;
  onState: (key: string, state: WidgetSetupStep | null) => void;
}) {
  const state = useSetup();
  const action = state?.action;
  const to = state?.to;
  const stepId = state?.stepId;
  const known = state !== undefined;
  useEffect(() => {
    if (known)
      onState(
        widgetKey,
        action !== undefined && to !== undefined
          ? { action, to, ...(stepId ? { stepId } : {}) }
          : null,
      );
  }, [known, action, to, stepId, onState, widgetKey]);
  return null;
}
