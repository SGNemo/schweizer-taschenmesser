import { useEffect, useState } from 'react';
import { useInRouterContext, useNavigate } from 'react-router';
import { installUpdate, postponeUpdate, useUpdateStore } from '@/core/update/controller';
import { parseReleaseNotes } from '@/core/changelog/notes';
import { CHANGELOG_ANCHOR } from '@/core/changelog/anchor';
import { loadChangelog } from '@/core/changelog/load';
import { itemsFromSections } from '@/core/changelog/summary';
import type { ChangelogData } from '@/core/changelog/types';
import { groupByWeek } from '@/core/changelog/weeks';
import { useInstalledBuild } from '@/core/changelog/useInstalledBuild';
import { useModuleStates } from '@/core/modules/activation';
import { useLang } from '@/core/i18n/lang';
import { settingsPath } from '@/core/settings/registry/paths';
import { today } from '@/core/time/now';
import { t } from '@/strings';
import { Badge, Button, Icon, Progress } from '@/ui';
import { WeekSections } from './ChangeSummary';
import styles from './UpdateBanner.module.css';

/** Without a known installed build (not a preview install) only the newest builds count. */
const UNKNOWN_BASE_BUILDS = 10;
/** Relevant changes per week before "more". */
const TOP = 3;

/** "See all changes": Settings → Updates (only inside the app's router). */
function SeeAll() {
  return useInRouterContext() ? <SeeAllButton /> : null;
}
function SeeAllButton() {
  const navigate = useNavigate();
  return (
    <Button
      variant="secondary"
      onClick={() => void navigate(settingsPath('updates', CHANGELOG_ANCHOR))}
      data-testid="update-see-all"
    >
      {t.about.changes.seeAll}
    </Button>
  );
}

/** Unobtrusive offer of a new version. Never forces anything; "Später" hides it for that version. */
export function UpdateBanner() {
  const lang = useLang();
  const installed = useInstalledBuild();
  const moduleStates = useModuleStates();
  // Area ids behind the labels of the release text (so active modules can come first); the text alone also works.
  const [areas, setAreas] = useState<ChangelogData['areas']>({});
  const state = useUpdateStore((s) => s.state);
  const offered = 'info' in state && !!state.info;
  // Only while an update is offered: the embedded changelog is its own chunk and should not load at every start.
  useEffect(() => {
    if (!offered) return;
    let alive = true;
    void loadChangelog()
      .then((d) => alive && setAreas(d.areas))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [offered]);
  // Only these phases belong to an offered update; everything else shows nothing here.
  const info =
    state.phase === 'available' ||
    state.phase === 'installing' ||
    state.phase === 'needs-permission' ||
    state.phase === 'error'
      ? state.info
      : undefined;
  if (!info) return null;
  const busy = state.phase === 'installing';
  const notes = parseReleaseNotes(info.notes, lang);
  // What the update brings: the builds after the installed one (without a known one, the newest few) by calendar
  // week; the installed build itself is already here. Build notes carry no date: they count for the release day.
  const fresh = notes.sections.filter((sec) => !(sec.build && installed && sec.build <= installed));
  const since = installed === undefined ? fresh.slice(0, UNKNOWN_BASE_BUILDS) : fresh;
  const day = /^\d{4}-\d{2}-\d{2}/.test(info.publishedAt ?? '')
    ? info.publishedAt!.slice(0, 10)
    : today();
  const weeks = groupByWeek(itemsFromSections(since, areas), {
    ...(moduleStates ? { moduleStates } : {}),
    lang,
    fallbackDate: day,
  });
  const progress = state.phase === 'installing' ? state.progress : undefined;
  const pct =
    progress && progress.total > 0
      ? Math.round((progress.downloaded / progress.total) * 100)
      : undefined;

  return (
    <section className={styles.banner} aria-label={t.update.title} data-testid="update-banner">
      <div className={styles.head}>
        <span className={styles.plate} aria-hidden="true">
          <Icon name="sparkles" size={18} />
        </span>
        <span className={styles.title}>
          {t.update.available(info.version)}{' '}
          {info.prerelease ? <Badge>{t.update.beta}</Badge> : null}
        </span>
        <div className={styles.actions}>
          <Button variant="primary" disabled={busy} onClick={() => void installUpdate(info)}>
            {state.phase === 'error' ? t.update.retry : t.update.updateNow}
          </Button>
          <Button variant="ghost" disabled={busy} onClick={() => void postponeUpdate(info)}>
            {t.update.later}
          </Button>
        </div>
      </div>

      {state.phase === 'installing' ? (
        <p role="status" className={styles.status}>
          {state.step === 'backup'
            ? t.update.backingUp
            : state.step === 'handover'
              ? t.update.handover
              : pct !== undefined
                ? t.update.downloadingPercent(pct)
                : t.update.downloading}
        </p>
      ) : null}
      {progress && pct !== undefined ? (
        <Progress value={progress.downloaded} max={progress.total} label={t.update.downloading} />
      ) : null}
      {state.phase === 'needs-permission' ? (
        <p role="alert" className={styles.status}>
          {t.update.needsPermission}
        </p>
      ) : null}
      {state.phase === 'error' ? (
        <p role="alert" className={styles.error}>
          {t.update.errors[state.code]}
        </p>
      ) : null}

      {notes.blocks.length > 0 ? (
        <details className={styles.notes} open>
          <summary>{t.update.whatsNew}</summary>
          <div className={styles.scroll}>
            <WeekSections weeks={weeks} limit={TOP} />
          </div>
          {/* Outside the scroll area: always in sight, not at the end of a long list. */}
          <div className={styles.notesActions}>
            <SeeAll />
          </div>
        </details>
      ) : null}
    </section>
  );
}
