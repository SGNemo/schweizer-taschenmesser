import { formatTimestamp, DATE_TIME_NUMERIC } from '@/core/i18n/format';
import type { RestorePlan } from '@/core/backup/restore';
import type { VerifyReport } from '@/core/backup/verify';
import { isRetiredModule, type DroppedModule } from '@/core/backup/dropped';
import { allManifests } from '@/core/modules/registry';
import styles from './settings.module.css';
import { tBackup } from '@/strings.backup';

const moduleLabel = (id: string): string =>
  id === 'core' ? tBackup.core : (allManifests.find((m) => m.id === id)?.name ?? id);

/** A dropped module: a module that still exists in an older shape, its old name, or the raw id. */
function droppedLabel(id: string): string {
  if (id === 'core' || allManifests.some((m) => m.id === id))
    return tBackup.droppedOlder(moduleLabel(id));
  if (isRetiredModule(id)) return tBackup.retiredModules[id];
  return tBackup.droppedUnknown(id);
}

function DroppedList({ title, dropped }: { title: string; dropped: DroppedModule[] }) {
  if (dropped.length === 0) return null;
  return (
    <div className={styles.muted} data-testid="backup-dropped">
      <p>{title}</p>
      <ul>
        {dropped.map((d) => (
          <li key={d.module}>{tBackup.droppedRow(droppedLabel(d.module), d.rows)}</li>
        ))}
      </ul>
    </div>
  );
}

/** A file from a newer app version: restore stays possible (`core/backup/origin.ts`). */
function NewerAppNote() {
  return (
    <p role="status" className={styles.muted} data-testid="backup-newer-app">
      {tBackup.newerApp}
    </p>
  );
}

export function VerifyReportView({ report }: { report: VerifyReport }) {
  return (
    <div data-testid="backup-verify">
      <p role={report.ok ? 'status' : 'alert'} className={report.ok ? undefined : styles.error}>
        {report.ok
          ? tBackup.verifyOk
          : `${tBackup.verifyFailed} ${tBackup.errors[report.failure ?? 'invalid'] ?? ''}`}
      </p>
      {report.ok && report.newerApp ? <NewerAppNote /> : null}
      {report.ok && report.unprotected ? (
        <p role="status" className={styles.muted} data-testid="backup-unprotected">
          {tBackup.noChecksum}
        </p>
      ) : null}
      <ul className={styles.muted}>
        {report.steps.map((s) => (
          <li key={s.id}>
            {tBackup.steps[s.id]}: {tBackup.stepStatus[s.status]}
          </li>
        ))}
      </ul>
      {report.ok ? (
        <>
          <p className={styles.muted}>
            {tBackup.verifyTotals(report.totals.records, report.totals.tombstones)}
            {report.exportedAt
              ? ` · ${tBackup.verifyExported(formatTimestamp(new Date(report.exportedAt).getTime(), DATE_TIME_NUMERIC))}`
              : ''}
          </p>
          <ul className={styles.muted}>
            {report.modules.map((m) => (
              <li key={m.module}>
                {moduleLabel(m.module)}: {m.records}
                {m.tombstones > 0 ? tBackup.deletedCount(m.tombstones) : ''}
              </li>
            ))}
          </ul>
          <DroppedList title={tBackup.droppedInCheck} dropped={report.dropped} />
        </>
      ) : null}
    </div>
  );
}

export function PlanView({ plan }: { plan: RestorePlan }) {
  const { added, replaced, removed } = plan.totals;
  const changed = plan.modules.filter((m) => m.added + m.replaced + m.removed > 0);
  return (
    <div data-testid="backup-plan">
      <p className={styles.legend}>{tBackup.previewTitle}</p>
      {plan.newerApp ? <NewerAppNote /> : null}
      {changed.length === 0 ? (
        <p className={styles.muted}>{tBackup.previewNothing}</p>
      ) : (
        <>
          <ul className={styles.muted}>
            {changed.map((m) => (
              <li key={m.module}>
                {tBackup.previewRow(moduleLabel(m.module), m.added, m.replaced, m.removed)}
              </li>
            ))}
          </ul>
          <p>{tBackup.previewTotals(added, replaced, removed)}</p>
        </>
      )}
      <DroppedList title={tBackup.droppedOnRestore} dropped={plan.dropped} />
      <p className={styles.muted}>{tBackup.safetyNote}</p>
    </div>
  );
}
