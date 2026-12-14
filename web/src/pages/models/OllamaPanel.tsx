import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProviderEntry } from '@/core/ai/config';
import { detectOllama, type OllamaDetection } from '@/core/ai/detectOllama';
import { OLLAMA_DOWNLOAD_URL, addOllamaEntry, ollamaHelp } from '@/core/ai/ollamaSetup';
import { DEFAULT_OLLAMA_URL } from '@/core/ai/providers/ollama';
import { getPlatform } from '@/core/platform';
import { tAi } from '@/strings.ai';
import { Badge, Button, Card, Checkbox, Icon } from '@/ui';
import styles from './ModelsHub.module.css';

export type OllamaState =
  | { phase: 'idle' }
  | { phase: 'searching' }
  | { phase: 'found'; models: string[] }
  /** `blocked`: Ollama answered but refused this app's origin. */
  | { phase: 'down'; blocked?: boolean };

/** How often an unreachable Ollama is asked again while the page is visible. */
export const OLLAMA_RECHECK_MS = 4000;

const toState = (r: OllamaDetection): OllamaState =>
  r.found ? { phase: 'found', models: r.models } : { phase: 'down', blocked: r.blocked === true };

/**
 * The reach of a local Ollama: with an enabled provider entry its address is probed at once; without
 * one nothing is sent until the user asks (`search`), and a found server gets an entry as in Settings.
 */
export function useOllama(entry: ProviderEntry | undefined) {
  const baseUrl = entry?.baseUrl;
  const hasEntry = entry !== undefined;
  // What a probe found, for the address it asked (a new entry or address starts over).
  const key = hasEntry ? `entry|${baseUrl ?? ''}` : 'none';
  const [probed, setProbed] = useState<{ key: string; state: OllamaState }>();
  const state: OllamaState =
    probed?.key === key ? probed.state : hasEntry ? { phase: 'searching' } : { phase: 'idle' };

  useEffect(() => {
    if (!hasEntry) return;
    let live = true;
    void detectOllama(undefined, 1500, baseUrl || undefined).then(
      (r) => live && setProbed({ key: `entry|${baseUrl ?? ''}`, state: toState(r) }),
    );
    return () => {
      live = false;
    };
  }, [hasEntry, baseUrl]);

  /** Probes the entry's address (or the default one) and creates the entry when Ollama answers. */
  const probing = useRef(false);
  const searching = state.phase === 'searching';
  const search = useCallback(async () => {
    // A probe is running (a click or the first look): further clicks wait for its answer.
    if (probing.current || searching) return;
    probing.current = true;
    try {
      setProbed({ key, state: { phase: 'searching' } });
      const r = await detectOllama(undefined, 1500, baseUrl || undefined);
      setProbed({ key, state: toState(r) });
      if (r.found && !hasEntry) await addOllamaEntry(r.models[0]);
    } finally {
      probing.current = false;
    }
  }, [key, baseUrl, hasEntry, searching]);

  // Unreachable: ask again quietly, so a just-started Ollama shows up without a click. Only the
  // address that was already probed is asked, and only while the page is in view.
  const down = state.phase === 'down';
  useEffect(() => {
    if (!down) return;
    let live = true;
    const timer = setInterval(() => {
      if (probing.current || document.visibilityState !== 'visible') return;
      probing.current = true;
      void detectOllama(undefined, 1500, baseUrl || undefined)
        .then(async (r) => {
          if (!live) return;
          const next = toState(r);
          setProbed((p) =>
            p?.key === key &&
            p.state.phase === 'down' &&
            next.phase === 'down' &&
            p.state.blocked === next.blocked
              ? p
              : { key, state: next },
          );
          if (r.found && !hasEntry) await addOllamaEntry(r.models[0]);
        })
        .finally(() => {
          probing.current = false;
        });
    }, OLLAMA_RECHECK_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [down, key, baseUrl, hasEntry]);

  return { state, search, count: state.phase === 'found' ? state.models.length : 0 };
}

/** "Ollama" under "Installiert": the models of a local Ollama, or the next step to get it running. */
export function OllamaPanel({
  entry,
  state,
  onSearch,
  activeModel,
  useLabel,
  onUse,
  compare,
}: {
  entry: ProviderEntry | undefined;
  state: OllamaState;
  onSearch: () => void;
  /** The model shown as "Aktiv". */
  activeModel?: string;
  useLabel: string;
  onUse: (entryId: string, model: string) => void;
  /** "Vergleichen" per model (only with an entry: the trial question goes through it). */
  compare?: (model: string) => {
    checked: boolean;
    disabled: boolean;
    onChange: (on: boolean) => void;
  };
}) {
  const o = tAi.models.ollama;
  const m = tAi.models;
  const web = !getPlatform().isNative;
  let body;
  if (state.phase === 'searching') {
    body = (
      <p role="status" className={styles.muted}>
        {o.searching}
      </p>
    );
  } else if (state.phase === 'found') {
    body =
      state.models.length === 0 ? (
        <div className={styles.notice} data-testid="models-ollama-empty">
          <strong>{o.empty.title}</strong>
          <p className={styles.muted}>{o.empty.body('ollama pull qwen3:4b')}</p>
        </div>
      ) : (
        <ul className={styles.rows} data-testid="models-ollama-list">
          {state.models.map((name) => (
            <li key={name} className={styles.row}>
              <span className={styles.rowName}>
                <span className={styles.mono}>{name}</span>
                {name === activeModel ? (
                  <Badge tone="info">
                    <span className={styles.badge}>
                      <Icon name="check" size={14} />
                      {m.card.active}
                    </span>
                  </Badge>
                ) : null}
              </span>
              <span className={styles.rowActions}>
                {entry && compare ? (
                  <Checkbox
                    tone="neutral"
                    label={m.compare.pick}
                    checked={compare(name).checked}
                    disabled={compare(name).disabled}
                    onChange={(e) => compare(name).onChange(e.currentTarget.checked)}
                  />
                ) : null}
                {name === activeModel || !entry ? null : (
                  <Button size="sm" onClick={() => onUse(entry.id, name)}>
                    {useLabel}
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      );
  } else if (state.phase === 'down') {
    body = (
      <div className={styles.notice} data-testid="models-ollama-down">
        {state.blocked ? (
          <>
            <strong>{o.blocked.title}</strong>
            <p className={styles.muted}>{o.blocked.body(window.location.origin)}</p>
          </>
        ) : (
          <>
            <strong>{o.down.title}</strong>
            <ol className={styles.steps}>
              <li>{o.down.step1}</li>
              <li>{o.down.step2}</li>
              <li>{o.down.step3}</li>
            </ol>
          </>
        )}
        {web && !state.blocked ? (
          <p className={styles.muted}>{ollamaHelp({ kind: 'ollama' }, 'unavailable', false)}</p>
        ) : null}
        <div className={styles.actions}>
          {state.blocked ? null : (
            <Button onClick={() => void getPlatform().app.openUrl(OLLAMA_DOWNLOAD_URL)}>
              {o.down.get}
            </Button>
          )}
          <Button onClick={onSearch}>{m.actions.retry}</Button>
        </div>
      </div>
    );
  } else {
    body = (
      <div className={styles.notice}>
        <p className={styles.muted}>{o.intro}</p>
        <Button onClick={onSearch} data-testid="models-ollama-search">
          {o.search}
        </Button>
      </div>
    );
  }
  return (
    <Card className={styles.section} data-testid="models-ollama">
      <h2>{o.title}</h2>
      {entry ? (
        <p className={styles.muted}>{o.address(entry.baseUrl || DEFAULT_OLLAMA_URL)}</p>
      ) : null}
      {body}
    </Card>
  );
}
