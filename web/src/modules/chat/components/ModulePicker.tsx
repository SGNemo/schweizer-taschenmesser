import { useState } from 'react';
import { useLoadedAiSchemas } from '@/core/ai/loadSchemas';
import type { Stored } from '@/core/db/types';
import { useModuleStates } from '@/core/modules/activation';
import { CHAT_CONTEXT_NEVER, useChatContext } from '@/core/modules/chatContext';
import { activeManifests } from '@/core/modules/contributions';
import type { ModuleManifest } from '@/core/modules/types';
import { tChat } from '@/strings.chat';
import { Button, Checkbox } from '@/ui';
import styles from '../chat.module.css';
import { contextModules } from '../context';
import { ALL_LEAVES_OUT } from '../lookupView';
import { threadRepo } from '../repo';
import type { Thread } from '../schema';

/** The chat's visible modules now: ticked, active and never the vault (registry order). */
export function useVisibleModules(
  thread: Pick<Thread, 'contextModules'> | undefined,
): ModuleManifest[] {
  const states = useModuleStates();
  if (!thread) return [];
  return activeManifests(states).filter(
    (m) => thread.contextModules.includes(m.id) && !CHAT_CONTEXT_NEVER.includes(m.id),
  );
}

/**
 * The modules a chat may look things up in: one box per module that offers data (`contextModules` of the active
 * ones, registry order), „Alle“ / „Keine“ above. A tick applies at once. „Alle“ leaves out `ALL_LEAVES_OUT`; such a
 * module shows why while it is unticked. A ticked module with `chatContext.options` shows its switches below.
 * `line`: the engine's sentence on top (the modules dialog; the chat settings have their own texts).
 */
export function ModulePicker({ thread, line }: { thread: Stored<Thread>; line?: string }) {
  useLoadedAiSchemas(true); // lazy assistant schemas (core/ai/scope.ts): load now, re-render once they arrived
  const states = useModuleStates();
  const listed = states ? contextModules(activeManifests(states)) : [];
  /** The ticks just made, shown at once until the stored chat has them (a tick applies without waiting). */
  const [pending, setPending] = useState<string[]>();
  const stored = thread.contextModules;
  if (pending && pending.join(',') === stored.join(',')) setPending(undefined);
  const on = pending ?? stored;
  /** What the live region says after a change (nothing at first, so opening is not announced). */
  const [announce, setAnnounce] = useState('');

  function apply(next: string[]) {
    setPending(next);
    void threadRepo.update(thread.id, { contextModules: next });
    const names = listed.filter((m) => next.includes(m.id)).map((m) => m.name);
    setAnnounce(names.length ? tChat.access.visible(names.join(', ')) : tChat.access.visibleNone);
  }

  function all() {
    // A snapshot of what is offered now: a module enabled later is not added by itself.
    const ids = listed.map((m) => m.id).filter((id) => !ALL_LEAVES_OUT.includes(id));
    apply([...on, ...ids.filter((id) => !on.includes(id))]);
  }

  return (
    <div className={styles.modulePicker} data-testid="chat-module-picker">
      {line ? <p className={styles.pickerLine}>{line}</p> : null}
      {listed.length === 0 ? (
        <p className={styles.usage}>{tChat.access.empty}</p>
      ) : (
        <>
          <div className={styles.pickerAll}>
            <Button onClick={all}>{tChat.access.all}</Button>
            <Button onClick={() => apply([])}>{tChat.access.none}</Button>
          </div>
          <div className={styles.modules}>
            {listed.map((m) => {
              const ticked = on.includes(m.id);
              return (
                <div key={m.id}>
                  <Checkbox
                    label={m.name}
                    description={
                      !ticked && ALL_LEAVES_OUT.includes(m.id) ? tChat.access.leftOut : undefined
                    }
                    checked={ticked}
                    onChange={(e) =>
                      apply(
                        e.target.checked
                          ? [...on.filter((id) => id !== m.id), m.id]
                          : on.filter((id) => id !== m.id),
                      )
                    }
                  />
                  {ticked && m.contributions?.chatContext ? (
                    <ContextOptions thread={thread} manifest={m} />
                  ) : null}
                </div>
              );
            })}
          </div>
        </>
      )}
      <p className="sr-only" role="status">
        {announce}
      </p>
    </div>
  );
}

/** The switches of a visible module's chat context under its box: all off by default, each with what „off“ keeps. */
function ContextOptions({
  thread,
  manifest,
}: {
  thread: Stored<Thread>;
  manifest: ModuleManifest;
}) {
  const source = useChatContext(manifest);
  const on = thread.contextOptions?.[manifest.id] ?? [];
  if (!source?.options?.length) return null;
  return (
    <div className={styles.contextOptions}>
      {source.options.map((o) => (
        <Checkbox
          key={o.id}
          label={o.label()}
          description={o.hint()}
          checked={on.includes(o.id)}
          onChange={(e) =>
            void threadRepo.update(thread.id, {
              contextOptions: {
                ...thread.contextOptions,
                [manifest.id]: e.target.checked
                  ? [...on.filter((id) => id !== o.id), o.id]
                  : on.filter((id) => id !== o.id),
              },
            })
          }
        />
      ))}
    </div>
  );
}
