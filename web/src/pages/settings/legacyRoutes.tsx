/**
 * Permanent redirects of the old German settings addresses (QA round 7, S5): `/settings/benachrichtigungen`
 * → `/settings/notifications`, `/settings/module/<id>` → `/settings/modules/<id>`. Query and hash
 * (section, field) are kept, the history entry is replaced. They are routes of their own beside the
 * settings route, outside the lazy settings layout: the redirect follows at once, without waiting for
 * that code and without one frame of the layout with an unknown category ("not found" header). Static
 * paths outrank `settings/:category`. Never remove: bookmarks, shared links and old notifications
 * still carry them.
 */
import { Navigate, type RouteObject, useLocation, useParams } from 'react-router';
import {
  CATEGORY_SLUGS,
  legacySlugCategory,
  MODULE_PAGE_SEGMENT,
} from '@/core/settings/registry/paths';
import { SETTINGS_CATEGORY_IDS } from '@/core/settings/registry/types';

/** Replaces the entry with `to`, keeping query and hash. */
function KeepQueryRedirect({ to }: { to: string }) {
  const { search, hash } = useLocation();
  return <Navigate to={`${to}${search}${hash}`} replace />;
}

/** `/settings/module/:moduleId` (old) → `/settings/modules/:moduleId`. */
function LegacyModulePageRedirect() {
  const { moduleId = '' } = useParams();
  return (
    <KeepQueryRedirect to={`/settings/${MODULE_PAGE_SEGMENT}/${encodeURIComponent(moduleId)}`} />
  );
}

/**
 * The redirect routes, relative to the app root (siblings of `settings`): one static route per
 * category whose address changed, plus the old module page.
 */
export function legacySettingsRoutes(): RouteObject[] {
  const changed = SETTINGS_CATEGORY_IDS.filter((id) => legacySlugCategory(id));
  return [
    ...changed.map((id): RouteObject => ({
      path: `settings/${id}`,
      element: <KeepQueryRedirect to={`/settings/${CATEGORY_SLUGS[id]}`} />,
    })),
    { path: 'settings/module/:moduleId', element: <LegacyModulePageRedirect /> },
  ];
}
