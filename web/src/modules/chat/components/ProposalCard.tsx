import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useAiWriteSettings } from '@/core/ai/write/settings';
import { useModuleStates } from '@/core/modules/activation';
import {
  ChatProposalHost,
  chatContextManifests,
  loadChatContext,
} from '@/core/modules/chatContext';
import { activeManifests } from '@/core/modules/contributions';
import { settingsPath } from '@/core/settings/registry/paths';
import type { ChatContextSource, ModuleManifest } from '@/core/modules/types';
import { tChat } from '@/strings.chat';
import { Button, Icon } from '@/ui';
import styles from '../chat.module.css';

/** A module attached to the chat that can take over an answer (its `chatContext.proposal`). */
export interface ProposalSource {
  manifest: ModuleManifest;
  source: ChatContextSource;
}

/**
 * The attached modules of a chat that can take over an answer: active, attached to this chat, with a `proposal`
 * (never the vault – `chatContextManifests` refuses it). Empty while loading.
 */
export function useProposalSources(attached: readonly string[]): ProposalSource[] {
  const states = useModuleStates();
  const key = attached.join(',');
  const [found, setFound] = useState<{ key: string; list: ProposalSource[] }>();
  const ids = chatContextManifests(activeManifests(states))
    .filter((m) => attached.includes(m.id))
    .map((m) => m.id)
    .join(',');
  useEffect(() => {
    let live = true;
    const manifests = chatContextManifests(activeManifests(states)).filter((m) =>
      ids.split(',').includes(m.id),
    );
    void Promise.all(
      manifests.map(async (manifest) => ({ manifest, source: await loadChatContext(manifest) })),
    ).then((list) => {
      if (!live) return;
      setFound({
        key: `${key}|${ids}`,
        list: list.flatMap((x) => (x.source?.proposal ? [x as ProposalSource] : [])),
      });
    });
    return () => {
      live = false;
    };
    // `states` changes identity on every read; the ids say all that matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ids]);
  return found?.key === `${key}|${ids}` ? found.list : [];
}

/**
 * Under a chat answer that a module can take over: a calm card. Nothing changes before the module's own preview and
 * its confirm button. With AI writing switched off (Settings → KI) – or its setting still loading – there is no
 * button; when off, a line says so with a way to the setting.
 */
export function ProposalCard({ manifest, source, text }: ProposalSource & { text: string }) {
  const [write] = useAiWriteSettings();
  const navigate = useNavigate();
  const [state, setState] = useState<'idle' | 'open' | 'done'>('idle');
  const go = useRef<HTMLButtonElement>(null);
  const labels = source.proposal?.labels;
  const title = labels ? labels.title() : tChat.context.proposalTitle(manifest.name);
  const loading = write === undefined;
  const off = !loading && !write.enabled;
  const route = manifest.routes[0]?.path;
  // After applying, the focus goes to the way into the module (the dialog that had it is gone).
  useEffect(() => {
    if (state === 'done') go.current?.focus();
  }, [state]);
  return (
    <section className={styles.proposal} aria-label={title} data-testid="chat-proposal">
      {/* The live region is there from the start, so the change to „Übernommen“ is announced. */}
      <p className={styles.proposalTitle} role="status">
        <Icon name={state === 'done' ? 'check' : 'sparkles'} size={16} />
        {state === 'done'
          ? labels
            ? labels.done()
            : tChat.context.proposalDone(manifest.name)
          : title}
      </p>
      {state === 'done' ? (
        route ? (
          <div>
            <Button ref={go} variant="ghost" onClick={() => void navigate(route)}>
              {tChat.context.proposalGo(manifest.name)}
            </Button>
          </div>
        ) : null
      ) : loading ? null : off ? (
        <>
          <p className={styles.usage}>{tChat.context.writeOff}</p>
          <div>
            <Button variant="ghost" onClick={() => void navigate(settingsPath('ki', 'ai-write'))}>
              {tChat.errorCard.openAiSettings}
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className={styles.usage}>{tChat.context.proposalBody}</p>
          <div>
            <Button onClick={() => setState('open')}>{tChat.context.proposalOpen}</Button>
          </div>
        </>
      )}
      {state === 'open' && !loading && !off ? (
        <ChatProposalHost
          manifest={manifest}
          text={text}
          onClose={(applied) => setState(applied ? 'done' : 'idle')}
        />
      ) : null}
    </section>
  );
}
