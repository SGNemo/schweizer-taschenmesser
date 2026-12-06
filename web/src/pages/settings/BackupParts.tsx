import { formatTimestamp, DATE_TIME_NUMERIC } from '@/core/i18n/format';
import type { RestorePlan } from '@/core/backup/restore';
import type { VerifyReport } from '@/core/backup/verify';
import { allManifests } from '@/core/modules/registry';
import styles from './settings.module.css';
import { tBackup } from '@/strings.backup';

const moduleLabel = (id: string): string =>
  id === 'core' ? tBackup.core : (allManifests.find((m) => m.id === id)?.name ?? id);

export function VerifyReportView({ report }: { report: VerifyReport }) {
  return (
    <div data-testid="backup-verify">
      <p role={report.ok ? 'status' : 'alert'} className={report.ok ? undefined : styles.error}>
        {report.ok
          ? tBackup.verifyOk
          : `${tBackup.verifyFailed} ${tBackup.errors[report.failure ?? 'invalid'] ?? ''}`}
      </p>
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
          {report.skippedTables > 0 ? (
            <p className={styles.muted}>{tBackup.verifySkipped(report.skippedTables)}</p>
          ) : null}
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
      {plan.skippedTables > 0 ? (
        <p className={styles.muted} data-testid="backup-skipped">
          {tBackup.skippedOnRestore(plan.skippedTables)}
        </p>
      ) : null}
      <p className={styles.muted}>{tBackup.safetyNote}</p>
    </div>
  );
}
