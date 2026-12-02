import { Component, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { availableManifests } from '@/core/modules/available';
import type { ModuleManifest, WidgetDef, WidgetPicture } from '@/core/modules/types';

/** A widget with a picture: its module, its definition and the picture contract. */
export interface PictureWidget {
  key: string;
  manifest: ModuleManifest;
  /** Absent for a module's panorama-only picture (`ModuleManifest.scene`, key `<moduleId>:scene`). */
  widget?: WidgetDef;
  picture: WidgetPicture;
}

/** The widget id of a module's panorama-only picture (`<moduleId>:scene`). */
export const SCENE_ID = 'scene';

/** A module's panorama-only picture as the panorama reads it: step 2 at its spot, no sign, never a card. */
const scenePicture = (manifest: ModuleManifest): PictureWidget | undefined =>
  manifest.scene && manifest.id !== 'accounts'
    ? {
        key: `${manifest.id}:${SCENE_ID}`,
        manifest,
        picture: { step: 2, spot: manifest.scene.spot, vars: manifest.scene.vars },
      }
    : undefined;

/** The widget behind `<moduleId>:<widgetId>` when it has a picture. */
export function pictureWidget(
  widgetKey: string,
  manifests: readonly ModuleManifest[] = availableManifests(),
): PictureWidget | undefined {
  const [moduleId, widgetId] = widgetKey.split(':');
  // the vault never shows a picture, whatever a manifest says (root rule; exclusion.test.ts)
  if (moduleId === 'accounts') return undefined;
  const manifest = manifests.find((m) => m.id === moduleId);
  const widget = manifest?.widgets.find((w) => w.id === widgetId);
  if (manifest && !widget && widgetId === SCENE_ID) return scenePicture(manifest);
  if (!manifest || !widget?.picture) return undefined;
  return { key: widgetKey, manifest, widget, picture: widget.picture };
}

/**
 * Every step-2 picture of these modules that draws in the landscape (not the weather's own scene): the widgets' and the
 * modules' panorama-only ones (`ModuleManifest.scene`, after the module's widgets).
 */
export function scenePictures(manifests: readonly ModuleManifest[]): PictureWidget[] {
  return manifests.flatMap((manifest) => {
    if (manifest.id === 'accounts') return [];
    const own = scenePicture(manifest);
    return [
      ...manifest.widgets
        .filter((w) => w.picture?.step === 2 && !w.picture.own && w.picture.spot)
        .map((widget) => ({
          key: `${manifest.id}:${widget.id}`,
          manifest,
          widget,
          picture: widget.picture!,
        })),
      ...(own ? [own] : []),
    ];
  });
}

/**
 * Every step-2 sky scene of these modules that hands the panorama a colour (music's aurora, package 7b): a step-2
 * picture without a spot, with a vars hook (`{ aurora: [r, g, b] }` while it shows, else `null`).
 */
export function skyPictures(manifests: readonly ModuleManifest[]): PictureWidget[] {
  return manifests.flatMap((manifest) =>
    manifest.id === 'accounts'
      ? []
      : manifest.widgets
          .filter(
            (w) => w.picture?.step === 2 && !w.picture.own && !w.picture.spot && w.picture.vars,
          )
          .map((widget) => ({
            key: `${manifest.id}:${widget.id}`,
            manifest,
            widget,
            picture: widget.picture!,
          })),
  );
}

/** True when a value holds a string anywhere (a title, a name, an amount as text): such vars never reach a picture. */
export function holdsText(v: unknown, depth = 0): boolean {
  if (typeof v === 'string' || typeof v === 'function' || typeof v === 'symbol') return true;
  if (v === null || typeof v !== 'object') return false;
  // fails closed: too deep, or anything but a plain object or array (a Map, a Set, a Date …), counts as text
  if (depth > 4) return true;
  const proto = Object.getPrototypeOf(v) as unknown;
  if (!Array.isArray(v) && proto !== Object.prototype && proto !== null) return true;
  return Object.values(v as Record<string, unknown>).some((x) => holdsText(x, depth + 1));
}

/** Equal vars (plain numbers, flags and lists by value; `undefined` = loading only equals itself). */
function sameVars(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a === undefined || b === undefined || a === null || b === null) return false;
  return JSON.stringify(a) === JSON.stringify(b);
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

function Probe({ id, hook, onVars }: { id: string; hook: VarsHook; onVars: (v: unknown) => void }) {
  const raw = hook();
  // "no string in a picture" is enforced, not only typed: vars with text show nothing (logged once)
  const text = holdsText(raw);
  const v = text ? null : raw;
  // before the paint: the picture is drawn with its vars in the same frame
  useLayoutEffect(() => {
    if (text) fail(id, new Error('the vars hold text'));
    // `undefined` is the module still loading (the slot stays), `null` is nothing to show
    onVars(v);
  }, [text, id, v, onVars]);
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
  const [held, setHeld] = useState<{ key: string; hook: VarsHook } | undefined>(() => {
    const h = loaded.get(widgetKey);
    return h ? { key: widgetKey, hook: h } : undefined;
  });
  // a hook loaded for another widget (the key changed on the same instance) is not this one's
  const hook = held?.key === widgetKey ? held.hook : loaded.get(widgetKey);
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
        if (live) setHeld({ key: widgetKey, hook: m.default });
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
  // the same vars keep the same object: a hook that builds a new object on every call (no memo) would otherwise set
  // the state on every render, and the probe would run again – an endless render (package 1b)
  const [onVars] = useState(
    () => (vars: unknown) => setState((s) => (sameVars(s.vars, vars) ? s : { ...s, vars })),
  );
  const broken = failed.has(widgetKey);
  const vars = !pw || broken ? null : state.key === widgetKey ? state.vars : undefined;
  const probe =
    hook && active && !broken ? (
      <Guard
        key={widgetKey}
        id={widgetKey}
        onError={() => setState({ key: widgetKey, vars: null })}
      >
        <Probe id={widgetKey} hook={hook} onVars={onVars} />
      </Guard>
    ) : null;
  return { vars, probe };
}
