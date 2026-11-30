import { useEffect, useState } from 'react';
import { formatTimestamp } from '@/core/i18n/format';
import { getPlatform } from '@/core/platform';
import type { CareEntry, CareHistory, TweakOption } from '@/core/platform/optimize';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { Button, Card, EmptyState, Skeleton } from '@/ui';
import { formatBytes } from '../format';
import styles from './HistoryTab.module.css';

/** What a history line says (read at render time). */
export function entryText(e: CareEntry): string {
  const h = t.disk.history;
  if (e.kind === 'startup') {
    const name = e.label || e.subject;
    return e.on ? t.disk.startup.historyOn(name) : t.disk.startup.historyOff(name);
  }
  if (e.kind === 'tweak' && e.profile) {
    const name = t.disk.opt.profile[e.profile]?.name ?? e.profile;
    return t.disk.opt.journal.profile(name);
  }
  if (e.kind === 'tweak' && e.subject === 'pointerPrecision' && e.on !== null)
    return t.disk.opt.journal.pointer(e.on);
  if (e.kind === 'tweak') {
    // A setting is named by its catalogue id; a choice (the power plan) has no on/off and says
    // what was chosen (the plan's name), or just "changed" when the entry carries none.
    const name = t.disk.tweaks.title[e.subject] ?? e.subject;
    if (e.on !== null) return h.switched(name, e.on);
    return e.label ? h.chose(name, e.label) : h.changed(name);
  }
  if (e.kind !== 'cleanup') return h.switched(e.label || e.subject, e.on ?? false);
  const what = e.subject === 'scan' ? h.fromScan : (t.disk.tidy.category[e.subject] ?? e.subject);
  const size = formatBytes(e.bytes);
  return e.permanent ? h.deleted(what, size, e.files) : h.trashed(what, size, e.files);
}

/**
 * A profile entry's second line: "Energiesparplan: Energiesparmodus → Höchstleistung", named from
 * the plans this PC lists now (the entry itself holds only the ids and the new plan's name).
 */
export function profileLine(e: CareEntry, plans: readonly TweakOption[]): string | null {
  if (!e.profile || !e.from) return null;
  const from = plans.find((p) => p.id === e.from)?.label;
  const to = plans.find((p) => p.id === e.to)?.label ?? e.label;
  if (!from || !to) return null;
  return `${t.disk.tweaks.title.powerPlan ?? ''}: ${t.disk.opt.preview.fromTo(from, to)}`;
}

/** The second half of a line: how this change is taken back, or that it was. */
function wayBack(e: CareEntry): string {
  const h = t.disk.history;
  if (e.kind === 'cleanup') return e.permanent ? h.noWayBack : h.restoreHint;
  if (e.stale) return h.stale;
  return e.undone ? h.undone : e.canUndo ? h.canUndo : h.undoNewerFirst;
}

/**
 * Tab "Verlauf": what the page changed on this PC, newest first, each with its way back. A
 * clean-up went to the recycle bin, so its way back is the recycle bin itself (opened in
 * Explorer). The list is device-local and holds no file names.
 */
export function HistoryTab() {
  const optimize = getPlatform().disk.optimize;
  const toast = useUiStore((s) => s.toast);
  const [history, setHistory] = useState<CareHistory | null>(null);
  /** The power plans this PC lists, to name a profile entry's plans (read with the history). */
  const [plans, setPlans] = useState<TweakOption[]>([]);
  const [failed, setFailed] = useState(false);
  const h = t.disk.history;
  const p = t.disk.opt.profile;

  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    optimize
      .history()
      .then((r) => alive && setHistory(r))
      .catch(() => alive && setFailed(true));
    if (optimize.windows)
      optimize
        .tweaks()
        .then((list) => alive && setPlans(list.find((x) => x.id === 'powerPlan')?.options ?? []))
        .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [optimize, reload]);

  const undo = (e: CareEntry) => {
    optimize
      .undo(e.id)
      .then(() => toast(e.profile ? `${p.undone} ${p.undoneWindows}` : h.undoDone))
      .catch((err: unknown) => {
        const code = err instanceof Error ? err.message : '';
        // A profile says which refusal it was in its own words.
        if (e.profile && code === 'changed-elsewhere') toast(p.undoStale);
        else if (e.profile && code === 'newer-change') toast(p.undoNewer);
        else toast(code === 'changed-elsewhere' ? h.changedElsewhere : h.undoFailed);
      })
      .finally(() => setReload((n) => n + 1));
  };

  const openBin = () => {
    optimize.openTool('recycleBin').catch(() => toast(t.disk.tidy.windows.openFailed));
  };

  return (
    <div className={styles.tab}>
      <p className={styles.lead}>{h.lead}</p>
      {failed ? (
        <div className={styles.failed}>
          <p role="alert">{h.failed}</p>
          <Button
            onClick={() => {
              setFailed(false);
              setReload((n) => n + 1);
            }}
          >
            {h.reload}
          </Button>
        </div>
      ) : null}
      {!history && !failed ? (
        <div role="status">
          <span className="sr-only">{h.loading}</span>
          <Skeleton width="60%" height="1.25rem" />
        </div>
      ) : null}
      {history?.recovered ? <p className={styles.note}>{h.recovered}</p> : null}
      {history?.unreadable ? <p className={styles.note}>{h.unreadable}</p> : null}
      {history && history.entries.length === 0 ? (
        <EmptyState title={h.empty}>
          <p>{h.emptyHint}</p>
        </EmptyState>
      ) : null}
      {history && history.entries.length > 0 ? (
        <Card as="div">
          <ul className={styles.list} aria-label={h.listLabel}>
            {history.entries.map((e) => (
              <li key={e.id} className={styles.row}>
                <div className={styles.text}>
                  <span>{entryText(e)}</span>
                  {profileLine(e, plans) ? (
                    <span className={styles.meta}>{profileLine(e, plans)}</span>
                  ) : null}
                  <span className={styles.meta}>
                    {formatTimestamp(e.at * 1000)}
                    {' · '}
                    {wayBack(e)}
                  </span>
                </div>
                {e.canUndo ? (
                  <Button
                    aria-label={e.profile ? undefined : h.undoLabel(entryText(e))}
                    onClick={() => undo(e)}
                  >
                    {e.profile ? p.undo : h.undo}
                  </Button>
                ) : null}
                {e.kind === 'cleanup' && !e.permanent && optimize.windows ? (
                  <Button aria-label={h.restoreLabel(entryText(e))} onClick={openBin}>
                    {h.restore}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
