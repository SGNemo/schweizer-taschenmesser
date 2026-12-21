import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { getPlatform } from '@/core/platform';
import type { ShareService, ShortcutTarget } from '@/core/platform/types';
import { offerSharedBankFile } from '@/core/handoff/bankFile';
import { loadModuleStates, useModuleStates } from '@/core/modules/activation';
import { today } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';

/** The screens only the home-screen widgets open, each with the module whose page it is. */
export type WidgetTarget = 'planner' | 'weather' | 'calendar' | 'mail' | 'chat';
const WIDGET_TARGETS: readonly WidgetTarget[] = ['planner', 'weather', 'calendar', 'mail', 'chat'];

/**
 * The route a home-screen widget's button opens: the planner's day of today, the weather page, the calendar, the
 * inbox or a new chat – or the start page while that module is off (its route does not exist then).
 */
export function widgetRoute(
  target: WidgetTarget,
  states: Record<string, boolean> | undefined,
  day: string,
): string {
  if (states?.[target] !== true) return '/';
  if (target === 'planner') return `/planner?day=${day}`;
  if (target === 'chat') return '/chat?new=1';
  return `/${target}`;
}

const isWidgetTarget = (t: ShortcutTarget): t is WidgetTarget =>
  (WIDGET_TARGETS as readonly string[]).includes(t);

/** What a launcher shortcut, the quick-settings tile or a home-screen widget opens (same as the PWA shortcuts). */
function openShortcut(target: ShortcutTarget, navigate: (to: string) => unknown): void {
  const ui = useUiStore.getState();
  if (target === 'capture') ui.setQuickAddOpen(true);
  else if (target === 'search') ui.setPaletteOpen(true);
  else if (isWidgetTarget(target))
    void loadModuleStates().then(
      (states) => void navigate(widgetRoute(target, states, today())),
      () => void navigate('/'),
    );
  else void navigate('/');
}

/** Where a shared bank file is answered: the finance page's "Buchungen" (finance & saving package 4b). */
export const BANK_FILE_ROUTE = '/finance?tab=transactions';

/** How often and how long a running copy (a large file from a slow provider) is waited for. */
const WAIT_MS = 400;
const WAIT_TRIES = 25;

/**
 * Takes every bank file the plugin holds, oldest first, and offers it to the finance module (core hand-off): its
 * name and size go first, the bytes are read only after finance's checks. `true` when at least one came.
 */
export async function takeSharedFiles(
  share: ShareService,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<boolean> {
  if (!share.takePendingFile) return false;
  let any = false;
  for (let tries = 0; tries < WAIT_TRIES;) {
    const next = await share.takePendingFile();
    if (next === undefined) break;
    if (next === 'waiting') {
      tries++;
      await wait(WAIT_MS);
      continue;
    }
    any = true;
    const path = next.path;
    offerSharedBankFile({
      name: next.name,
      size: next.size,
      read: async () => {
        // No path: refused on the phone before reading; finance's own check refuses it the same way.
        if (!path || !share.readFile) throw new Error('refused');
        const bytes = await share.readFile(path);
        return bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength,
        ) as ArrayBuffer;
      },
      release: () => {
        if (path) void share.releaseFile?.(path).catch(() => undefined);
      },
    });
  }
  return any;
}

/**
 * Android: turns text shared from another app into a visit of `/share`, the same page the PWA
 * share target uses. The plugin hands over the launching share at start and later ones when the app
 * comes back to the foreground (singleTask activity), so both moments are checked. A launcher
 * shortcut or the quick-settings tile arrives the same way and opens capture, search or Heute.
 */
export function useNativeShare(): void {
  const navigate = useNavigate();
  useEffect(() => {
    const share = getPlatform().share;
    if (!share.supported) return;
    let alive = true;
    const check = () => {
      void share.takePending().then(
        (shared) => {
          if (!alive || !shared) return;
          // Files for the device exchange (package 3): the share page offers „An deinen PC senden“.
          if (shared.files || shared.left) {
            const q = new URLSearchParams({
              files: String(shared.files ?? 0),
              left: String(shared.left ?? 0),
            });
            void navigate(`/share?${q.toString()}`);
            return;
          }
          // A shortcut alone carries no text; should a share wait as well, the share wins.
          if (shared.open && !shared.title.trim() && !shared.text.trim()) {
            openShortcut(shared.open, navigate);
            return;
          }
          const q = new URLSearchParams({ title: shared.title, text: shared.text });
          void navigate(`/share?${q.toString()}`);
        },
        () => undefined,
      );
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    check();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [navigate]);

  // A bank file (Teilen / Öffnen mit) opens "Buchungen", where its line waits; no text capture. Only while the finance
  // module is on: otherwise the file stays with the plugin, whose next start deletes the copy.
  const financeOn = useModuleStates()?.finance === true;
  useEffect(() => {
    const share = getPlatform().share;
    if (!share.supported || !financeOn) return;
    let alive = true;
    const check = () =>
      void takeSharedFiles(share).then(
        (came) => {
          if (alive && came) void navigate(BANK_FILE_ROUTE);
        },
        () => undefined,
      );
    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    check();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [navigate, financeOn]);
}
