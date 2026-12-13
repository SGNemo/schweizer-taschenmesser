/**
 * Training ground (`/models/training`): the user teaches the AI entry stage what their sentences mean.
 * Examples are rows of `_aiTraining` (synced, never shared, never sent to a cloud model); the built-in
 * model gets the most similar ones with each sentence (`core/ai/local/stage.ts`). The test run asks every
 * active example without its own answer and shows how many come out right.
 */

import { useLoadedAiSchemas } from '@/core/ai/loadSchemas';
import { aiSchemasPending } from '@/core/ai/scope';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { localStageReady, useLocalModel } from '@/core/ai/local/state';
import { writableModules } from '@/core/ai/prompt';
import { hitRate, runTraining, type TrainingResult } from '@/core/ai/training/run';
import { suggestOps } from '@/core/ai/training/suggest';
import { listTraining, trainingRepo, type StoredTraining } from '@/core/ai/training/store';
import { useAiWriteSettings } from '@/core/ai/write/settings';
import { db } from '@/core/db/db';
import { useModuleStates } from '@/core/modules/activation';
import { activeManifests } from '@/core/modules/contributions';
import { today } from '@/core/time/dates';
import { useUiStore } from '@/stores/ui';
import { tAi } from '@/strings.ai';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Icon,
  IconButton,
  ItemList,
  ItemRow,
  PageHeader,
  Switch,
} from '@/ui';
import { ExampleEditor, type ExampleDraft } from './ExampleEditor';
import { summarize } from './fields';
import styles from './TrainingGround.module.css';

const blank = (): ExampleDraft => ({ input: '', today: today(), ops: [] });

export function TrainingGround() {
  const schemas = useLoadedAiSchemas(true); // lazy assistant schemas (core/ai/scope.ts): load now, re-render once loaded
  const x = tAi.training;
  const toast = useUiStore((s) => s.toast);
  const states = useModuleStates();
  const [writeSettings] = useAiWriteSettings();
  const status = useLocalModel((s) => s.status);
  const writable = useMemo(
    () => (states ? writableModules(activeManifests(states), writeSettings?.modulesOff ?? []) : []),
    // `schemas` changes when the lazy schemas arrive: writableModules sees only loaded ones.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [states, writeSettings?.modulesOff, schemas],
  );
  const rows = useLiveQuery(() => listTraining(), []);
  const [editing, setEditing] = useState<ExampleDraft>(blank);
  const [editorKey, setEditorKey] = useState(0);
  const [results, setResults] = useState<Map<string, TrainingResult>>(new Map());
  const [progress, setProgress] = useState<{ done: number; total: number } | undefined>();
  const [summary, setSummary] = useState<{ ok: number; total: number } | undefined>();
  const run = useRef<AbortController | undefined>(undefined);

  useEffect(() => {
    void useLocalModel.getState().refresh();
    return () => run.current?.abort();
  }, []);
  // `status` is read so the page re-renders when the model becomes ready.
  const ready = status !== undefined && localStageReady();

  function startNew() {
    setEditing(blank());
    setEditorKey((k) => k + 1);
  }

  async function save(draft: ExampleDraft) {
    const data = { input: draft.input, today: draft.today, ops: draft.ops };
    if (draft.id) await trainingRepo().update(draft.id, data);
    else await trainingRepo().create({ ...data, active: true, source: 'manual' });
    toast(x.saved, undefined, 'check');
    startNew();
  }

  async function remove(row: StoredTraining) {
    await trainingRepo().remove(row.id);
    toast(x.removed, { label: x.undo, run: () => void trainingRepo().restore(row.id) });
    if (editing.id === row.id) startNew();
  }

  async function startRun() {
    if (!rows) return;
    run.current?.abort();
    const ctl = new AbortController();
    run.current = ctl;
    setResults(new Map());
    setSummary(undefined);
    const found = new Map<string, TrainingResult>();
    const all = await runTraining(rows, {
      manifests: writable,
      database: db,
      signal: ctl.signal,
      onResult: (r, done, total) => {
        found.set(r.id, r);
        setResults(new Map(found));
        setProgress({ done, total });
      },
    });
    setProgress(undefined);
    if (!ctl.signal.aborted && all.length > 0) {
      setSummary({ ok: Math.round(hitRate(all) * all.length), total: all.length });
    }
  }

  const activeCount = rows?.filter((r) => r.active).length ?? 0;

  return (
    <div className={styles.page} data-testid="training-ground">
      <Link to="/models" className={styles.back}>
        <Icon name="chevronLeft" size={18} />
        {x.back}
      </Link>
      <PageHeader title={x.title} />
      <p className={styles.muted}>{x.intro}</p>
      <p className={styles.muted}>{x.privacy}</p>
      {!ready ? (
        <Card className={styles.notice} data-testid="training-no-model">
          <p className={styles.noticeText}>{x.noModel}</p>
        </Card>
      ) : null}
      {states && writable.length === 0 && !aiSchemasPending(activeManifests(states)) ? (
        <p className={styles.muted}>{x.noModules}</p>
      ) : null}

      {writable.length > 0 ? (
        <ExampleEditor
          key={editorKey}
          initial={editing}
          writable={writable}
          canSuggest
          onSuggest={(input, day) =>
            suggestOps(input, {
              manifests: writable,
              today: day,
              database: db,
              exclude: editing.id,
            })
          }
          onSave={save}
          onCancel={editing.id ? startNew : undefined}
        />
      ) : null}

      <section className={styles.section} aria-labelledby="training-list">
        <div className={styles.sectionHead}>
          <h2 id="training-list" className={styles.heading}>
            {x.list(rows?.length ?? 0)}
          </h2>
          {progress ? (
            <Button variant="secondary" onClick={() => run.current?.abort()}>
              {x.runStop}
            </Button>
          ) : (
            <Button
              variant="secondary"
              disabled={!ready || activeCount === 0}
              onClick={() => void startRun()}
              data-testid="training-run"
            >
              <Icon name="play" size={18} />
              {x.run}
            </Button>
          )}
        </div>
        <p className={styles.muted}>{x.runHint}</p>
        {progress ? (
          <p className={styles.status} role="status">
            {x.running(progress.done, progress.total)}
          </p>
        ) : null}
        {summary ? (
          <p className={styles.status} role="status" data-testid="training-summary">
            {x.runResult(summary.ok, summary.total)}
          </p>
        ) : null}
        {rows && rows.length === 0 ? <EmptyState title={x.empty} /> : null}
        {rows && rows.length > 0 ? (
          <ItemList label={x.list(rows.length)}>
            {rows.map((row) => {
              const result = results.get(row.id);
              const good = result?.outcome === 'exact' || result?.outcome === 'negative-ok';
              return (
                <ItemRow
                  key={row.id}
                  rowKey={row.id}
                  title={row.input}
                  meta={summarize(row.ops, writable)}
                  onOpen={() => {
                    setEditing({ id: row.id, input: row.input, today: row.today, ops: row.ops });
                    setEditorKey((k) => k + 1);
                  }}
                  end={
                    <span className={styles.rowEnd}>
                      {result ? (
                        <Badge tone={good ? 'success' : 'warning'}>
                          <Icon name={good ? 'check' : 'alert'} size={14} />
                          {x.outcome[result.outcome]}
                        </Badge>
                      ) : null}
                      <Switch
                        label={x.active}
                        labelHidden
                        checked={row.active}
                        onChange={(active) => void trainingRepo().update(row.id, { active })}
                      />
                    </span>
                  }
                  actions={
                    <IconButton label={x.remove} onClick={() => void remove(row)}>
                      <Icon name="trash" size={18} />
                    </IconButton>
                  }
                />
              );
            })}
          </ItemList>
        ) : null}
      </section>
    </div>
  );
}

export default TrainingGround;
