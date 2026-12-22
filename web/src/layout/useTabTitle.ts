import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { availableManifests } from '@/core/modules/available';
import { t } from '@/strings';

const APP = 'Nemo';

/**
 * The name of the place at `pathname`: the module's own name, the library or the settings; none on the overview.
 * Never a title from the person's data (a note, a person, a document): browser tabs and the history show it.
 */
export function placeName(pathname: string): string | undefined {
  const under = (to: string) => pathname === to || pathname.startsWith(`${to}/`);
  if (under('/library')) return t.nav.library;
  if (under('/settings')) return t.nav.settings;
  return availableManifests().find((m) => under(`/${m.id}`))?.name;
}

/** Names the browser tab after the open place („ToDos · Nemo“), so tabs, history and screen readers can tell them apart. */
export function useTabTitle(): void {
  const { pathname } = useLocation();
  const name = placeName(pathname);
  useEffect(() => {
    document.title = name ? `${name} · ${APP}` : APP;
    return () => {
      document.title = APP;
    };
  }, [name]);
}
