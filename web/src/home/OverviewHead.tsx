import { Suspense, useContext, type ComponentType, type ReactNode } from 'react';
import { lazyComponent } from '@/core/modules/lazy';
import { now, today } from '@/core/time/now';
import { formatDay } from '@/core/time/dates';
import { dayPart, tOverview } from '@/strings.overview';
import { t } from '@/strings';
import { useMediaQuery } from '@/ui';
import { PHONE_QUERY } from '@/ui/Patterns';
import styles from './OverviewHead.module.css';
import { OverviewShownContext } from './shown';

/** Loaded only with the weather module on: its texts and the forecast hook stay off the start path. */
const WeatherGlance = lazyComponent(() => import('./WeatherGlance'));
/**
 * Only with "Ausführlich" under "Bilder: Verspielt": the scene kit (~30 KB gzip) stays off the start path. Only the
 * picture layer is lazy: the head's box, text and tools render at once and stay the same nodes when it arrives.
 */
const Panorama = lazyComponent(() =>
  import('@/ui/scene/Panorama').then((m) => ({ default: m.Panorama as ComponentType })),
);

/**
 * Head of the overview (identity 4.0): a greeting by the time of day, the date with the weather, and the calm tools on the right.
 * The h1 keeps the page's name for screen readers ("Übersicht: Guten Morgen"); the greeting carries no name and no exclamation.
 *
 * With `panorama` (living scenes, CONCEPT-HOME §3: "Ausführlich" under "Bilder: Verspielt") the head stands on the
 * picture "Mein Tag": on a wide window greeting and date lie on its quiet third in the sky's ink and the tools on
 * their own chips at its top right; on the phone nothing lies on it – greeting and date above, the tools under it.
 */
export function OverviewHead({
  weather = false,
  tools,
  compactTools = false,
  panorama = false,
  cockpit = false,
  lines,
}: {
  /** The weather module is on: show the short weather line. */
  weather?: boolean;
  tools?: ReactNode;
  /** The tools are the three of the plain view (Cockpit, view switch, pencil): one row on a phone. */
  compactTools?: boolean;
  /** Show the panorama "Mein Tag" (the caller decides: home view "Ausführlich", "Bilder: Verspielt"). */
  panorama?: boolean;
  /**
   * The cockpit's strip (maintainer 2026-12-02: "Wetter soll im Cockpit oben eine Leiste sein, so wie in der
   * Übersicht"): the same head and panorama, lower to fit the cockpit's density, without the greeting (the cockpit has
   * none) and with the place in the weather line; without the picture it is the same plain line.
   */
  cockpit?: boolean;
  /** The morning lines of „Kurz“ under the date and weather (QA 8 T2, `HeadLines.tsx`); the caller decides. */
  lines?: ReactNode;
}) {
  const to = tOverview.use();
  const phone = useMediaQuery(PHONE_QUERY);
  const day = today();
  // The page heading only while the overview is shown (`shown.ts`): hidden behind a module, the module's is the one.
  const Greeting = useContext(OverviewShownContext) ? 'h1' : 'p';
  const lead = (
    <div className={styles.lead}>
      {cockpit ? null : (
        <Greeting className={styles.greeting}>
          <span className="sr-only">{t.home.title}:</span>{' '}
          {to.greeting[dayPart(new Date(now()).getHours())]}
        </Greeting>
      )}
      <div className={styles.meta}>
        <time dateTime={day} className={styles.date}>
          {formatDay(day, 'EEEE, d. MMMM')}
        </time>
        {weather ? (
          <Suspense fallback={null}>
            <WeatherGlance place={cockpit} />
          </Suspense>
        ) : null}
      </div>
      {lines}
    </div>
  );
  const toolRow = tools ? (
    <div
      className={styles.tools}
      data-compact={compactTools ? '' : undefined}
      data-on-picture={panorama && !phone ? '' : undefined}
    >
      {tools}
    </div>
  ) : null;
  const mark = cockpit
    ? { 'data-testid': 'cockpit-head', 'data-cockpit': '' }
    : { 'data-testid': 'overview-head' };
  const wide = panorama && !phone;
  // One tree for every form (plain, wide picture, phone picture): `lead` and `toolRow` keep their place, so a change of
  // view ("Kurz" ↔ "Ausführlich") or the picture's code arriving never replaces the head's controls – a click or the
  // keyboard focus on them is never lost. Off the wide picture the two wrappers are `display: contents`.
  return (
    <header
      className={styles.head}
      {...mark}
      data-panorama={panorama ? (phone ? 'phone' : 'wide') : undefined}
    >
      {/* the picture's box stands from the first paint (no shift of the head); only its picture layer is lazy */}
      <div className={wide ? styles.panorama : styles.flat}>
        {wide ? (
          <Suspense fallback={null}>
            <Panorama className={styles.pictureLayer} />
          </Suspense>
        ) : null}
        <div className={wide ? styles.onPicture : styles.flat}>
          {lead}
          {panorama && phone ? (
            // its box stands while the picture's code loads: the tools below never move for it
            <Suspense fallback={<div className={styles.panoramaPhone} aria-hidden="true" />}>
              <Panorama phone className={styles.panoramaPhone} />
            </Suspense>
          ) : null}
          {toolRow}
        </div>
      </div>
    </header>
  );
}
