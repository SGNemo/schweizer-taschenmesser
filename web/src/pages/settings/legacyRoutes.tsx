/**
 * Permanent redirects of the old German settings addresses (QA round 7, S5): `/settings/benachrichtigungen`
 * → `/settings/notifications`, `/settings/module/<id>` → `/settings/modules/<id>`. Query and hash
 * (section, field) are kept, the history entry is replaced. They sit under the settings layout, so
 * that code loads first and the redirect follows on the first render. Never remove: bookmarks, shared links and old notifications still carry them.
 */
import type { ReactNode } from 'react';
import { Navigate, useLocation, useParams } from 'react-router';
import {
  CATEGORY_SLUGS,
  legacySlugCategory,
  MODULE_PAGE_SEGMENT,
} from '@/core/settings/registry/paths';

/** `/settings/:category`: an old German slug redirects, everything else renders `children`. */
export function CategorySlugRoute({ children }: { children: ReactNode }) {
  const { category } = useParams();
  const { search, hash } = useLocation();
  const legacy = legacySlugCategory(category);
  if (legacy)
    return <Navigate to={`/settings/${CATEGORY_SLUGS[legacy]}${search}${hash}`} replace />;
  return children;
}

/** `/settings/module/:moduleId` (old) → `/settings/modules/:moduleId`. */
export function LegacyModulePageRedirect() {
  const { moduleId = '' } = useParams();
  const { search, hash } = useLocation();
  return (
    <Navigate
      to={`/settings/${MODULE_PAGE_SEGMENT}/${encodeURIComponent(moduleId)}${search}${hash}`}
      replace
    />
  );
}
