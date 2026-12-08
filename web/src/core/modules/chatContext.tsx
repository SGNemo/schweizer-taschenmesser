/**
 * Modules as chat context (`contributions.chatContext`): which ones a chat may offer and the one place that mounts a
 * module's proposal dialog under a chat answer. The vault (`accounts`) never takes part – refused by id here, whatever
 * its manifest says (hard rule „AI privacy“). The host writes nothing itself: only the module's own dialog does, after
 * its own confirm button.
 */
import {
  Component,
  createElement,
  Suspense,
  useEffect,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import { recordEntry } from '@/core/diagnostics/errorLog';
import { now } from '@/core/time/now';
import { lazyComponent } from './lazy';
import type { ChatContextSource, ChatProposalProps, ModuleManifest } from './types';

/** Never chat context, whatever a manifest says. */
export const CHAT_CONTEXT_NEVER: readonly string[] = ['accounts'];

/** The manifests that offer chat context (never the vault). */
export function chatContextManifests(manifests: readonly ModuleManifest[]): ModuleManifest[] {
  return manifests.filter(
    (m) => !CHAT_CONTEXT_NEVER.includes(m.id) && !!m.contributions?.chatContext,
  );
}

const loaded = new Map<string, Promise<ChatContextSource | undefined>>();

/** The module's chat context source (loaded once per module); undefined for none or the vault. */
export function loadChatContext(manifest: ModuleManifest): Promise<ChatContextSource | undefined> {
  const load = manifest.contributions?.chatContext;
  if (!load || CHAT_CONTEXT_NEVER.includes(manifest.id)) return Promise.resolve(undefined);
  let had = loaded.get(manifest.id);
  if (!had) {
    had = load().then(
      (m) => m.default,
      () => {
        loaded.delete(manifest.id); // a failed load may be tried again (offline, a stale page)
        return undefined;
      },
    );
    loaded.set(manifest.id, had);
  }
  return had;
}

/** The source of a module, read in a component (undefined while loading or for none). */
export function useChatContext(
  manifest: ModuleManifest | undefined,
): ChatContextSource | undefined {
  const [state, setState] = useState<{ id: string; source?: ChatContextSource }>();
  useEffect(() => {
    if (!manifest) return;
    let live = true;
    void loadChatContext(manifest).then((source) => {
      if (live) setState({ id: manifest.id, ...(source ? { source } : {}) });
    });
    return () => {
      live = false;
    };
  }, [manifest]);
  return manifest && state?.id === manifest.id ? state.source : undefined;
}

class ProposalBoundary extends Component<
  { moduleId: string; onFail: () => void; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    // The module id and the error's name only: a message may carry the answer's content.
    const name = error instanceof Error ? error.name : 'Error';
    recordEntry({ at: now(), source: `chat-proposal-${this.props.moduleId}`, message: name });
    this.props.onFail();
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * Mounts a module's proposal dialog (lazy, error boundary) for one chat answer. Never for the vault. `onClose(applied)`
 * comes from the dialog: `true` once its own confirm button wrote the change.
 */
export function ChatProposalHost({
  manifest,
  text,
  onClose,
}: {
  manifest: ModuleManifest;
  text: string;
  onClose: (applied: boolean) => void;
}) {
  const source = useChatContext(manifest);
  const dialog = source?.proposal?.dialog;
  if (CHAT_CONTEXT_NEVER.includes(manifest.id) || !dialog) return null;
  // The loader is stable (one per source), so the lazy component is too.
  const Dialog = lazyComponent(
    dialog as () => Promise<{ default: ComponentType }>,
  ) as unknown as ComponentType<ChatProposalProps>;
  return (
    <ProposalBoundary moduleId={manifest.id} onFail={() => onClose(false)}>
      <Suspense fallback={null}>{createElement(Dialog, { text, onClose })}</Suspense>
    </ProposalBoundary>
  );
}
