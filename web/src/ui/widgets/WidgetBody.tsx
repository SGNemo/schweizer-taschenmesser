import { t } from '@/strings';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { EmptyState, Skeleton } from '../Misc';
import miscStyles from '../Misc.module.css';
import styles from './Widgets.module.css';
import { useReportEmpty } from './emptyReport';

export interface WidgetEmpty {
  /** Text of the empty state; without it an empty widget renders its (empty) children. */
  empty?: string;
  /** Next step offered by the empty state, e.g. "Termin eintragen" → `/calendar?new=1`. */
  emptyAction?: { label: string; to: string };
}

/**
 * Shared loading and empty state of all widget types. The empty state sits in a `data-empty` box (`display: contents`,
 * no box of its own), so a container (the overview grid) can find an empty widget body without importing the empty
 * state's class (U39). While it shows, the empty state is reported to the container (`useReportEmpty`: the overview's
 * compact card).
 */
export function WidgetBody({
  loading,
  isEmpty,
  empty,
  emptyAction,
  children,
}: WidgetEmpty & { loading: boolean; isEmpty: boolean; children: ReactNode }) {
  useReportEmpty(!loading && isEmpty && !!empty);
  if (loading)
    return (
      // Not a live region (one per card would speak once per card); the text is there to read.
      <div className={styles.skeleton} aria-busy="true">
        <span className="sr-only">{t.ui.loading}</span>
        <Skeleton width="60%" height="1.25rem" />
        <Skeleton width="85%" />
        <Skeleton width="70%" />
      </div>
    );
  if (isEmpty && empty)
    return (
      <div className={styles.emptyBody} data-empty="">
        <EmptyState compact title={empty}>
          {emptyAction ? (
            <Link className={miscStyles.emptyAction} to={emptyAction.to}>
              {emptyAction.label}
            </Link>
          ) : null}
        </EmptyState>
      </div>
    );
  return <>{children}</>;
}
