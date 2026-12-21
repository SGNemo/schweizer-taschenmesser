/**
 * `open`: a link to a page or setting that the person may tap. Only a `nemo://` address that `parseAppLink` accepts,
 * or the route (or id) of a visible module; anything else is no link. Nothing navigates here.
 */
import { parseAppLink } from '@/core/deeplink';
import type { VisibleSet } from './visible';

/** The in-app path of a module's main route (`/todos/*` → `/todos`). */
const routePath = (path: string) => path.replace(/\/\*$/, '') || '/';

/** The in-app path for `target`, or undefined when it is no known page of this visible set. */
export function openPath(target: string, set: VisibleSet): string | undefined {
  const t = target.trim();
  if (t.startsWith('nemo://')) return parseAppLink(t);
  for (const m of set.manifests) {
    if (t === m.id) return routePath(m.routes[0]?.path ?? `/${m.id}`);
    const hit = m.routes.find((r) => !r.path.includes(':') && routePath(r.path) === t);
    if (hit) return routePath(hit.path);
  }
  return undefined;
}
