import { Component, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { availableManifests } from '@/core/modules/available';
import type { ModuleManifest, WidgetDef, WidgetPicture } from '@/core/modules/types';

/** A widget with a picture: its module, its definition and the picture contract. */
export interface PictureWidget {
  key: string;
  manifest: ModuleManifest;
  widget: WidgetDef;
  picture: WidgetPicture;
}

/** The widget behind `<moduleId>:<widgetId>` when it has a picture. */
export function pictureWidget(
  widgetKey: string,
  manifests: readonly ModuleManifest[] = availableManifests(),
): PictureWidget | undefined {
  const [moduleId, widgetId] = widgetKey.split(':');
  const manifest = manifests.find((m) => m.id === moduleId);
  const widget = manifest?.widgets.find((w) => w.id === widgetId);
  if (!manifest || !widget?.picture) return undefined;
  return { key: widgetKey, manifest, widget, picture: widget.picture };
}

/** Every step-2 picture of these modules that draws in the landscape (not the weather's own scene). */
export function scenePictures(manifests: readonly ModuleManifest[]): PictureWidget[] {
  return manifests.flatMap((manifest) =>
    manifest.widgets
      .filter((w) => w.picture?.step === 2 && !w.picture.own && w.picture.spot)
      .map((widget) => ({
        key: `${manifest.id}:${widget.id}`,
        manifest,
        widget,
        picture: widget.picture!,
      })),
  );
}

type VarsHook = () => unknown;
/** Hooks loaded once per widget for the whole window. */
const loaded = new Map<string, VarsHook>();
/** Widgets whose hook failed (to load or to run): no picture, logged once. */
const failed = new Set<string>();

function fail(key: string, error: unknown): void {
  if (failed.has(key)) return;
  failed.add(key);
  console.error(`[scene] the picture vars of "${key}" failed`, error);
}

/** For tests: forget the loaded hooks and the failures. */
export function resetPictureVars(): void {
  loaded.clear();
  failed.clear();
}

class Guard extends Component<{ id: string; onError: () => void; children: ReactNode }> {
  override state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  override componentDidCatch(error: unknown) {
    fail(this.props.id, error);
    this.props.onError();
  }
  override render() {
    return this.state.broken ? null : this.props.children;
  }
}

function Probe({ hook, onVars }: { hook: VarsHook; onVars: (v: unknown) => void }) {
  const v = hook();
  // before the paint: the picture is drawn with its vars in the same frame
  useLayoutEffect(() => onVars(v ?? null), [v, onVars]);
  return null;
}

export interface PictureVars {
  /** `undefined` while loading (the slot stays empty), `null` for nothing to show, else the module's vars. */
  vars: unknown;
  /** The element that runs the module's hook; render it anywhere (it draws nothing). */
  probe: ReactNode;
}

/**
 * One source, three places (CONCEPT-KIT §4): loads the widget's `picture.vars` hook when `active` (a picture is
 * about to show) and runs it in a small probe, so the card, its sign and the panorama read the same vars. A hook that
 * fails to load or throws gives no picture and is logged once.
 */
export function usePictureVars(widgetKey: string, active = true): PictureVars {
  const pw = pictureWidget(widgetKey);
  const load = pw?.picture.vars;
  const [hook, setHook] = useState<VarsHook | undefined>(() => loaded.get(widgetKey));
  const [state, setState] = useState<{ key: string; vars: unknown }>({
    key: widgetKey,
    vars: undefined,
  });
  useEffect(() => {
    if (!active || !load || hook || failed.has(widgetKey)) return;
    let live = true;
    load().then(
      (m) => {
        loaded.set(widgetKey, m.default);
        if (live) setHook(() => m.default);
      },
      (e: unknown) => {
        fail(widgetKey, e);
        if (live) setState({ key: widgetKey, vars: null });
      },
    );
    return () => {
      live = false;
    };
  }, [active, load, hook, widgetKey]);
  const [onVars] = useState(() => (vars: unknown) => setState((s) => ({ ...s, vars })));
  const broken = failed.has(widgetKey);
  const vars = !pw || broken ? null : state.key === widgetKey ? state.vars : undefined;
  const probe =
    hook && active && !broken ? (
      <Guard id={widgetKey} onError={() => setState({ key: widgetKey, vars: null })}>
        <Probe hook={hook} onVars={onVars} />
      </Guard>
    ) : null;
  return { vars, probe };
}
