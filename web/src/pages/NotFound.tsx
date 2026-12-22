import { Link } from 'react-router';
import { t } from '@/strings';
import { EmptyState } from '@/ui';

/** An address the app does not know: what happened and the one way on. */
export function NotFound() {
  return (
    <EmptyState title={t.errors.notFound}>
      <p>{t.errors.notFoundHint}</p>
      <Link to="/">{t.errors.notFoundHome}</Link>
    </EmptyState>
  );
}
