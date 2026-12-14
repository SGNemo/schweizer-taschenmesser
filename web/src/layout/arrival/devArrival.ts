/**
 * Dev-Preview only: how a page arrives, switchable to compare variants by hand (Einstellungen → Entwickler →
 * "Seitenwechsel"; docs/perf/README.md package D). Device-local (localStorage), applies live. Every reader is gated with
 * `import.meta.env.VITE_RELEASE_CHANNEL === 'dev'`, so stable builds keep today's arrival and bundle none of this.
 *
 * - `fade`: the page crossfade (`PageContainer.module.css` reads `--page-arrive-dur` / `--page-arrive-ease` and falls
 *   back to `--dur-fast` linear). `linear120` sets nothing (today's values); `out60` is half of `--dur-fast` with
 *   `--ease-out`, so under reduced motion (`--dur-fast` = 0 ms) it is no fade either; `none` is 0 ms.
 * - `hold`: false = the first-read hold of weather and music (`layout/firstReadHold`) behaves as if its bound had
 *   already run out: nothing held, the late layout from the first frame.
 */
export const ARRIVAL_FADES = ['linear120', 'out60', 'none'] as const;
export type ArrivalFade = (typeof ARRIVAL_FADES)[number];
export interface DevArrival {
  fade: ArrivalFade;
  hold: boolean;
}

export const DEV_ARRIVAL_KEY = 'nemo-dev-arrival';
const DEFAULT: DevArrival = { fade: 'linear120', hold: true };

function read(): DevArrival {
  try {
    const raw = JSON.parse(localStorage.getItem(DEV_ARRIVAL_KEY) ?? 'null') as Partial<DevArrival>;
    return {
      fade: ARRIVAL_FADES.includes(raw?.fade as ArrivalFade)
        ? (raw.fade as ArrivalFade)
        : DEFAULT.fade,
      hold: typeof raw?.hold === 'boolean' ? raw.hold : DEFAULT.hold,
    };
  } catch {
    return DEFAULT;
  }
}

const store: { value?: DevArrival; listeners: Set<() => void> } = { listeners: new Set() };

export function getSnapshot(): DevArrival {
  return (store.value ??= read());
}

export function subscribe(listener: () => void): () => void {
  store.listeners.add(listener);
  return () => store.listeners.delete(listener);
}

/** The custom properties of a fade variant on the document root; `linear120` removes them (CSS fallback = today). */
export function applyFade(fade: ArrivalFade) {
  const style = document.documentElement.style;
  if (fade === 'linear120') {
    style.removeProperty('--page-arrive-dur');
    style.removeProperty('--page-arrive-ease');
  } else if (fade === 'out60') {
    style.setProperty('--page-arrive-dur', 'calc(var(--dur-fast) / 2)');
    style.setProperty('--page-arrive-ease', 'var(--ease-out)');
  } else {
    style.setProperty('--page-arrive-dur', '0ms');
    style.removeProperty('--page-arrive-ease');
  }
}

/** At boot: the stored fade on the root. */
export function applyStoredArrival() {
  applyFade(getSnapshot().fade);
}

export function setDevArrival(patch: Partial<DevArrival>) {
  const next = { ...getSnapshot(), ...patch };
  store.value = next;
  try {
    localStorage.setItem(DEV_ARRIVAL_KEY, JSON.stringify(next));
  } catch {
    // no storage: applies to this window only
  }
  applyFade(next.fade);
  for (const l of store.listeners) l();
}

/** The first-read hold is switched off (read when the hold's key changes). */
export function devHoldOff(): boolean {
  return !getSnapshot().hold;
}
