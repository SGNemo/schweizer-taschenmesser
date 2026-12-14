/**
 * Settings → Updates: the patch notes by calendar week once the toggle is clicked (newest week open, older ones a
 * row each). Nothing loads before: the changelog is hundreds of KB and a thousand entries.
 */
import { useEffect, useRef, useState } from 'react';
import { loadChangelog } from '@/core/changelog/load';
import { devBuildNumber, newToken, selectChangelog } from '@/core/changelog/select';
import { noteRunningBuild } from '@/core/changelog/lastBuild';
import { markSeen } from '@/core/changelog/seen';
import { itemsFromEntries, summarize } from '@/core/changelog/summary';
import type { ChangelogData } from '@/core/changelog/types';
import { datedEntries, groupByWeek } from '@/core/changelog/weeks';
import { useLang } from '@/core/i18n/lang';
import { useModuleStates } from '@/core/modules/activation';
import { getPlatform } from '@/core/platform';
import { today } from '@/core/time/now';
import { SummaryRange, WeekList, WeekSections } from '@/layout/ChangeSummary';
import { t } from '@/strings';
import { tAbout } from '@/strings.about';
import { Badge, Button, Card } from '@/ui';
import styles from './settings.module.css';

/** Relevant changes per week before "more". */
const TOP = 5;
const CHANGELOG_URL = 'https://github.com/SGNemo/schweizer-taschenmesser/blob/main/CHANGELOG.md';

export function ChangelogHistory({ version }: { version: string }) {
  const [shown, setShown] = useState(false);
  const c = t.about.changes;
  return (
    <section className={styles.history} aria-label={c.history}>
      <h3 className={styles.historyTitle}>{c.history}</h3>
      <div className={styles.row}>
        <Button
          aria-expanded={shown}
          data-testid="changelog-history-toggle"
          onClick={() => setShown((v) => !v)}
        >
          {c.open}
        </Button>
      </div>
      {shown ? <HistoryNotes version={version} /> : null}
    </section>
  );
}

function HistoryNotes({ version }: { version: string }) {
  const lang = useLang();
  const [data, setData] = useState<ChangelogData | undefined>();
  const [previous, setPrevious] = useState<number | undefined>();
  // The list waits for the stored previous build, so the "since your last update" card does not jump in later.
  const [previousKnown, setPreviousKnown] = useState(false);
  const moduleStates = useModuleStates();
  const installedBuild = devBuildNumber(version);
  useEffect(() => {
    let alive = true;
    void loadChangelog().then((d) => alive && setData(d));
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (installedBuild === undefined) return;
    let alive = true;
    void noteRunningBuild(installedBuild)
      .then((p) => {
        if (!alive) return;
        setPrevious(p);
        setPreviousKnown(true);
      })
      .catch(() => alive && setPreviousKnown(true));
    return () => {
      alive = false;
    };
  }, [installedBuild]);
  const view = data && version ? selectChangelog(data, version) : undefined;
  const token = view ? newToken(view) : undefined;
  // Having had this list on screen counts as having seen the newest notes (like the list in "Über Nemo").
  const tokenRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    tokenRef.current = token;
  }, [token]);
  useEffect(
    () => () => {
      if (tokenRef.current) void markSeen(tokenRef.current);
    },
    [],
  );
  if (!data || !view || (installedBuild !== undefined && !previousKnown)) return null;

  const c = t.about.changes;
  const opts = { ...(moduleStates ? { moduleStates } : {}), lang, fallbackDate: today() };
  const items = itemsFromEntries(
    datedEntries([view.unreleased, view.current, ...view.older]),
    data.areas,
    lang,
  );
  const weeks = groupByWeek(items, opts);
  // A preview: what came since the build that ran here before (up to the installed one), on top.
  const installed = installedBuild;
  const since =
    installed !== undefined && previous !== undefined && previous < installed
      ? items.filter((i) => i.build !== undefined && i.build > previous && i.build <= installed)
      : [];
  const range = summarize(since, {
    builds: installed !== undefined && previous !== undefined ? [previous + 1, installed] : [],
    lang,
  });
  if (weeks.length === 0) return null;

  return (
    <div className={styles.historyBody} data-testid="changelog-history">
      {since.length > 0 ? (
        <Card title={c.sinceUpdate} data-testid="history-summary">
          <SummaryRange summary={range} after={<Badge>{c.installed}</Badge>} />
          <WeekSections weeks={groupByWeek(since, opts)} limit={TOP} />
        </Card>
      ) : null}
      <WeekList weeks={weeks} limit={TOP} />
      <div className={styles.row}>
        <Button onClick={() => void getPlatform().app.openUrl(CHANGELOG_URL)}>
          {tAbout.links.changelog}
        </Button>
      </div>
    </div>
  );
}
