/**
 * Settings → Updates: the patch notes by calendar week once the toggle is clicked (newest week open, older ones a
 * row each). Nothing loads before: the changelog is hundreds of KB and a thousand entries.
 */
import { useContext, useEffect, useRef, useState } from 'react';
import { UNSAFE_LocationContext } from 'react-router';
import { CHANGELOG_ANCHOR } from '@/core/changelog/anchor';
import { loadChangelog } from '@/core/changelog/load';
import { devBuildNumber, newToken, selectChangelog } from '@/core/changelog/select';
import { noteRunningBuild } from '@/core/changelog/lastBuild';
import {
  SEEN_EVENT,
  isUnread,
  loadHint,
  loadSeen,
  markSeen,
  saveHint,
} from '@/core/changelog/seen';
import { itemsFromEntries } from '@/core/changelog/summary';
import { useNewChangelog } from '@/core/changelog/useNewChangelog';
import type { ChangelogData } from '@/core/changelog/types';
import { datedEntries, groupByWeek } from '@/core/changelog/weeks';
import { useLang } from '@/core/i18n/lang';
import { useModuleStates } from '@/core/modules/activation';
import { getPlatform } from '@/core/platform';
import { today } from '@/core/time/now';
import { SummaryRange, WeekList, WeekSections } from '@/layout/ChangeSummary';
import { t } from '@/strings';
import { tAbout } from '@/strings.about';
import { Badge, Button, Card, SettingRow, Switch } from '@/ui';
import styles from './settings.module.css';

/** Relevant changes per week before "more". */
const TOP = 5;
const CHANGELOG_URL = 'https://github.com/SGNemo/schweizer-taschenmesser/blob/main/CHANGELOG.md';

export function ChangelogHistory({ version }: { version: string }) {
  // Outside a router (tests) there is no address, so nothing opens by itself.
  const location = useContext(UNSAFE_LocationContext)?.location;
  const linked = location?.hash === `#${CHANGELOG_ANCHOR}`;
  const [shown, setShown] = useState(linked);
  // Every arrival by the link opens it again, also when it was closed meanwhile (`key` is new per navigation):
  // adjust during render, not in an effect.
  const [seenKey, setSeenKey] = useState(location?.key);
  if (location?.key !== seenKey) {
    setSeenKey(location?.key);
    if (linked) setShown(true);
  }
  // The quiet "Neu" from the token alone: the changelog itself stays unloaded until the toggle is clicked.
  const fresh = useNewChangelog();
  const [hint, setHint] = useState(true);
  useEffect(() => {
    let alive = true;
    void loadHint().then((h) => alive && setHint(h));
    return () => {
      alive = false;
    };
  }, []);
  const c = t.about.changes;
  return (
    <section id={CHANGELOG_ANCHOR} className={styles.history} aria-label={c.history}>
      <h3 className={styles.historyTitle}>{c.history}</h3>
      <div className={styles.row}>
        <Button
          aria-expanded={shown}
          data-testid="changelog-history-toggle"
          onClick={() => setShown((v) => !v)}
        >
          {shown ? c.hide : c.open}
        </Button>
        {fresh && hint && !shown ? (
          <span data-testid="changelog-history-new">
            <Badge>{c.fresh}</Badge>
          </span>
        ) : null}
      </div>
      {shown ? <HistoryNotes version={version} hint={hint} /> : null}
      <SettingRow id="updates--hint" label={c.hint} description={c.hintDescription}>
        <Switch
          checked={hint}
          onChange={(on: boolean) => {
            setHint(on);
            void saveHint(on);
          }}
          label={c.hint}
          labelHidden
        />
      </SettingRow>
    </section>
  );
}

function HistoryNotes({ version, hint }: { version: string; hint: boolean }) {
  const lang = useLang();
  const [data, setData] = useState<ChangelogData | undefined>();
  const [previous, setPrevious] = useState<number | undefined>();
  // The list waits for the stored previous build, so the "since your last update" card does not jump in later.
  const [previousKnown, setPreviousKnown] = useState(false);
  const moduleStates = useModuleStates();
  const [seen, setSeen] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    const reloadSeen = () => void loadSeen().then((s) => alive && setSeen(s));
    reloadSeen();
    window.addEventListener(SEEN_EVENT, reloadSeen);
    return () => {
      alive = false;
      window.removeEventListener(SEEN_EVENT, reloadSeen);
    };
  }, []);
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
  const unread = hint && isUnread(seen, token);
  // Having had this list on screen counts as having seen the newest notes; the mark stays while you read.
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
  if (weeks.length === 0) return null;

  return (
    <div className={styles.historyBody} data-testid="changelog-history">
      {since.length > 0 ? (
        <Card title={c.sinceUpdate} data-testid="history-summary">
          <SummaryRange from={previous! + 1} to={installed!} after={<Badge>{c.installed}</Badge>} />
          <WeekSections weeks={groupByWeek(since, opts)} limit={TOP} />
        </Card>
      ) : null}
      <WeekList
        weeks={weeks}
        limit={TOP}
        mark={unread ? <span data-testid="changelog-new">· {c.fresh}</span> : undefined}
      />
      <div className={styles.row}>
        <Button onClick={() => void getPlatform().app.openUrl(CHANGELOG_URL)}>
          {tAbout.links.changelog}
        </Button>
      </div>
    </div>
  );
}
